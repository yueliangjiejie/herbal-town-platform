import { v } from 'convex/values';
import { action, internalMutation, internalQuery } from './_generated/server';
import { internal } from './_generated/api';
import { MODEL_PRESETS, findModelPreset, type PresetProvider } from './modelPresets';
import { getLLMConfig, setLLMRuntimeOverride } from './util/llm';

const ACTIVE_KEY = 'active';

/** 某供应商所需的密钥是否已配置到 Convex 环境变量。 */
function providerKeyConfigured(provider: PresetProvider): boolean {
  switch (provider) {
    case 'deepseek':
      return !!process.env.DEEPSEEK_API_KEY;
    case 'zhipu':
      return !!process.env.ZHIPU_API_KEY;
    case 'custom':
      // OpenCode Zen：部署脚本把密钥写入 LLM_API_KEY、网关地址写入 LLM_API_URL。
      return !!(process.env.LLM_API_KEY && process.env.LLM_API_URL);
    case 'tokendance':
      return !!process.env.TOKENDANCE_API_KEY;
  }
}

async function readActiveDoc(ctx: { db: any }) {
  return await ctx.db
    .query('llmSettings')
    .withIndex('key', (q: any) => q.eq('key', ACTIVE_KEY))
    .first();
}

type LlmSettingsDoc = {
  _id: string;
  key: string;
  presetId: string;
  provider: string;
  chatModel: string;
  updatedAt: number;
  updatedByRole?: string;
  updatedBySub?: string;
};

/**
 * 在 LLM action 入口调用：读取数据库中的激活预设并应用到本模块实例。
 * 用法：await loadLLMOverride(ctx); 之后的 chatCompletion / fetchEmbedding
 * 即按切换后的模型执行。未设置过或密钥缺失时保持环境变量默认配置。
 */
export async function loadLLMOverride(ctx: { runQuery: Function }) {
  const doc = (await ctx.runQuery(internal.llmSettings.currentDoc, {})) as LlmSettingsDoc | null;
  setLLMRuntimeOverride(
    doc ? { provider: doc.provider as PresetProvider, chatModel: doc.chatModel } : null,
  );
}

export const currentDoc = internalQuery({
  args: {},
  handler: async (ctx): Promise<LlmSettingsDoc | null> => {
    return (await readActiveDoc(ctx)) as LlmSettingsDoc | null;
  },
});

export const adminState = internalQuery({
  args: {},
  handler: async (ctx) => {
    const doc = (await readActiveDoc(ctx)) as LlmSettingsDoc | null;
    const audits = await ctx.db
      .query('llmSettingAudits')
      .withIndex('createdAt')
      .order('desc')
      .take(20);
    return { doc, audits };
  },
});

// ── 管理员鉴权（与经方医馆 FastAPI 后端同一套 JWT）──
// 后端 clinic/backend/app/core/security.py 用 HS256 签发 {sub, role, exp}，
// 这里用同一 jwt_secret（Convex 环境变量 JWT_SECRET，经 GitHub secret 同步）本地验签，
// 无需 Convex 容器回连 FastAPI（宿主机 127.0.0.1:8000 对容器不可达）。

const ALLOWED_SWITCH_ROLES = ['admin'];
const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function isBase64Url(input: string): boolean {
  return input.length > 0 && /^[A-Za-z0-9_-]+$/.test(input);
}

function base64UrlToBytes(input: string): Uint8Array {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  for (const ch of input) {
    const idx = BASE64URL_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    acc = (acc << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyAdminToken(token: string): Promise<{ role: string; sub: string }> {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('服务端未同步 JWT_SECRET，暂时无法校验管理员身份');
  }
  const parts = token.split('.');
  if (parts.length !== 3 || !parts.every(isBase64Url)) {
    throw new Error('无效的登录凭证，请先用经方医馆管理员账号登录');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string };
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(headerB64)));
  } catch {
    throw new Error('无效的登录凭证，请重新登录');
  }
  if (header.alg !== 'HS256') {
    throw new Error('不支持的登录凭证算法');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`),
  );
  if (!timingSafeEqual(new Uint8Array(signature), base64UrlToBytes(signatureB64))) {
    throw new Error('登录凭证校验失败，请重新登录');
  }
  let payload: { sub?: string; role?: string; exp?: number };
  try {
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64)));
  } catch {
    throw new Error('无效的登录凭证，请重新登录');
  }
  if (typeof payload.exp !== 'number') {
    throw new Error('登录凭证缺少有效期，请重新登录');
  }
  if (payload.exp * 1000 < Date.now()) {
    throw new Error('登录已过期，请重新登录');
  }
  if (!payload.sub) {
    throw new Error('登录凭证缺少用户身份，请重新登录');
  }
  if (!payload.role || !ALLOWED_SWITCH_ROLES.includes(payload.role)) {
    throw new Error('切换模型需要管理员角色');
  }
  return { role: payload.role, sub: payload.sub };
}

/** 只供经方医馆管理后台使用，不向公开地图暴露密钥状态。 */
export const adminCurrent = action({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await verifyAdminToken(args.token);
    const state = (await ctx.runQuery(internal.llmSettings.adminState, {})) as {
      doc: LlmSettingsDoc | null;
      audits: Array<{
        presetId: string;
        provider: string;
        chatModel: string;
        actorRole: string;
        actorSub: string;
        createdAt: number;
      }>;
    };
    const override = state.doc
      ? {
          presetId: state.doc.presetId,
          provider: state.doc.provider,
          chatModel: state.doc.chatModel,
        }
      : null;
    setLLMRuntimeOverride(
      override
        ? { provider: override.provider as PresetProvider, chatModel: override.chatModel }
        : null,
    );
    const effective = getLLMConfig();
    setLLMRuntimeOverride(null);
    return {
      override,
      effective: { provider: effective.provider, model: effective.chatModel },
      presets: MODEL_PRESETS,
      keyStatus: {
        deepseek: providerKeyConfigured('deepseek'),
        zhipu: providerKeyConfigured('zhipu'),
        zen: providerKeyConfigured('custom'),
        tokendance: providerKeyConfigured('tokendance'),
      },
      audits: state.audits,
    };
  },
});

/** 管理员切换模型：验签经方医馆 JWT（admin），通过后写入激活预设。 */
export const requestSwitch = action({
  args: { presetId: v.string(), token: v.string(), reason: v.string() },
  // 显式返回类型：断开 "requestSwitch → internal.llmSettings → typeof llmSettings → requestSwitch"
  // 的循环类型推断（不标注会让整个 api/internal 类型表退化为 any）。
  handler: async (
    ctx,
    args,
  ): Promise<{
    ok: boolean;
    provider: string;
    chatModel: string;
    label: string;
    switchedByRole: string;
  }> => {
    const identity = await verifyAdminToken(args.token);
    if (!args.reason.trim() || args.reason.length > 80) throw new Error('请填写 1 至 80 字的切换原因');
    const result = await ctx.runMutation(internal.llmSettings.setActiveInternal, {
      presetId: args.presetId,
      actorRole: identity.role,
      actorSub: identity.sub,
      reason: args.reason.trim(),
    });
    return { ...result, switchedByRole: identity.role };
  },
});

export const setActiveInternal = internalMutation({
  args: { presetId: v.string(), actorRole: v.string(), actorSub: v.string(), reason: v.string() },
  handler: async (ctx, args) => {
    const preset = findModelPreset(args.presetId);
    if (!preset) {
      throw new Error(`未知模型预设：${args.presetId}`);
    }
    if (!providerKeyConfigured(preset.provider)) {
      throw new Error(`「${preset.vendor}」的密钥尚未配置，无法切换到该模型`);
    }
    const existing = await readActiveDoc(ctx);
    const fields = {
      key: ACTIVE_KEY,
      presetId: preset.presetId,
      provider: preset.provider,
      chatModel: preset.model,
      updatedAt: Date.now(),
      updatedByRole: args.actorRole,
      updatedBySub: args.actorSub,
    };
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert('llmSettings', fields);
    }
    await ctx.db.insert('llmSettingAudits', {
      presetId: preset.presetId,
      provider: preset.provider,
      chatModel: preset.model,
      actorRole: args.actorRole,
      actorSub: args.actorSub,
      createdAt: fields.updatedAt,
      previousProvider: existing?.provider ?? getLLMConfig().provider,
      previousModel: existing?.chatModel ?? getLLMConfig().chatModel,
      reason: args.reason,
    });
    return { ok: true, provider: preset.provider, chatModel: preset.model, label: preset.label };
  },
});

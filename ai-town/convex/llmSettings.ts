import { v } from 'convex/values';
import { internalQuery, mutation, query } from './_generated/server';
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

/** 前端查询：当前生效模型 + 全部预设 + 各供应商密钥可用性。 */
export const current = query({
  args: {},
  handler: async (ctx) => {
    const doc = (await readActiveDoc(ctx)) as LlmSettingsDoc | null;
    const override = doc
      ? { presetId: doc.presetId, provider: doc.provider, chatModel: doc.chatModel }
      : null;
    // 生效配置（含覆盖）；本查询内临时应用后立即还原，不影响其他调用。
    setLLMRuntimeOverride(
      override ? { provider: override.provider as PresetProvider, chatModel: override.chatModel } : null,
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
      },
    };
  },
});

/** 前端写入：切换激活模型（全局生效，影响所有 NPC 与访客对话）。 */
export const setActive = mutation({
  args: { presetId: v.string() },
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
    };
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert('llmSettings', fields);
    }
    return { ok: true, provider: preset.provider, chatModel: preset.model, label: preset.label };
  },
});

// 模型预设清单：供运行时一键切换使用。
// 纯数据模块（不引入 convex/server），可安全地被前端组件与 Convex 函数共同导入。
// 免费档随时可能下架/限速（OpenCode Zen 免费池 rotates），清单需定期核对线上目录：
// https://opencode.ai/zen/v1/models

export type PresetProvider = 'deepseek' | 'zhipu' | 'custom' | 'tokendance';

export type PresetTier = 'free' | 'cheap';

export interface ModelPreset {
  presetId: string;
  provider: PresetProvider;
  /** 调用 chat/completions 时使用的 model id */
  model: string;
  /** 按钮里展示的短名 */
  label: string;
  vendor: string;
  tier: PresetTier;
  note?: string;
}

export const MODEL_PRESETS: ModelPreset[] = [
  // ── OpenCode Zen 免费档（provider: custom，OpenAI 兼容网关）──
  {
    presetId: 'zen-deepseek-v4-flash-free',
    provider: 'custom',
    model: 'deepseek-v4-flash-free',
    label: 'DeepSeek V4 Flash',
    vendor: 'OpenCode Zen',
    tier: 'free',
    note: '免费档中文质量最好，推荐默认',
  },
  {
    presetId: 'zen-mimo-v2.5-free',
    provider: 'custom',
    model: 'mimo-v2.5-free',
    label: 'MiMo v2.5',
    vendor: 'OpenCode Zen',
    tier: 'free',
    note: '小米 MiMo 系列，轻量快速',
  },
  {
    presetId: 'zen-nemotron-3-ultra-free',
    provider: 'custom',
    model: 'nemotron-3-ultra-free',
    label: 'Nemotron 3 Ultra',
    vendor: 'OpenCode Zen',
    tier: 'free',
    note: 'NVIDIA 大杯，英文强中文一般',
  },
  {
    presetId: 'zen-nemotron-3.5-lightning-free',
    provider: 'custom',
    model: 'nemotron-3.5-lightning-free',
    label: 'Nemotron 3.5 Lightning',
    vendor: 'OpenCode Zen',
    tier: 'free',
    note: '极速档，响应最快',
  },
  {
    presetId: 'zen-ling-3.0-flash-fin-free',
    provider: 'custom',
    model: 'ling-3.0-flash-fin-free',
    label: 'Ling 3.0 Flash Fin',
    vendor: 'OpenCode Zen',
    tier: 'free',
    note: '蚂蚁 Ling 金融特化版',
  },
  // ── 智谱 BigModel ──
  {
    presetId: 'zhipu-glm-4.7-flash',
    provider: 'zhipu',
    model: 'glm-4.7-flash',
    label: 'GLM-4.7-Flash',
    vendor: '智谱',
    tier: 'free',
    note: '永久免费，200K 上下文，限 1 并发',
  },
  {
    presetId: 'zhipu-glm-5.3-flash',
    provider: 'zhipu',
    model: 'glm-5.3-flash',
    label: 'GLM-5.3-Flash',
    vendor: '智谱',
    tier: 'cheap',
    note: '限时 5 折：0.4/0.8 元每百万 tokens',
  },
  // ── TokenDance 聚合网关（OpenAI 兼容，多供应商低价路线，实时目录：
  //    https://tokendance.space/gateway/v1/models ）──
  {
    presetId: 'tk-glm-4.5-air',
    provider: 'tokendance',
    model: 'glm-4.5-air',
    label: 'GLM-4.5-Air',
    vendor: 'TokenDance',
    tier: 'cheap',
    note: '智谱轻量版，低价+质量均衡',
  },
  {
    presetId: 'tk-qwen3.5-flash',
    provider: 'tokendance',
    model: 'qwen3.5-flash',
    label: 'Qwen3.5-Flash',
    vendor: 'TokenDance',
    tier: 'cheap',
    note: 'Qwen 闪电档，1M 上下文',
  },
  {
    presetId: 'tk-step-3.5-flash',
    provider: 'tokendance',
    model: 'step-3.5-flash',
    label: 'Step-3.5-Flash',
    vendor: 'TokenDance',
    tier: 'cheap',
    note: '阶跃星辰极速档',
  },
  {
    presetId: 'tk-seed-2.0-mini',
    provider: 'tokendance',
    model: 'seed-2.0-mini',
    label: 'Seed-2.0-Mini',
    vendor: 'TokenDance',
    tier: 'cheap',
    note: '字节 Seed 迷你档，最省',
  },
  {
    presetId: 'tk-deepseek-chat-v3-0324',
    provider: 'tokendance',
    model: 'deepseek-chat-v3-0324',
    label: 'DeepSeek V3 经典',
    vendor: 'TokenDance',
    tier: 'cheap',
    note: 'DeepSeek V3.1 稳定版',
  },
  // ── DeepSeek 官方 API（无免费档，主打低价稳定）──
  {
    presetId: 'deepseek-v4-flash',
    provider: 'deepseek',
    model: 'deepseek-v4-flash',
    label: 'DeepSeek V4 Flash',
    vendor: 'DeepSeek',
    tier: 'cheap',
    note: '官方 API，低价稳定，生产首选兜底',
  },
];

export function findModelPreset(presetId: string): ModelPreset | undefined {
  return MODEL_PRESETS.find((preset) => preset.presetId === presetId);
}

export const TIER_LABEL: Record<PresetTier, string> = {
  free: '免费',
  cheap: '低价',
};

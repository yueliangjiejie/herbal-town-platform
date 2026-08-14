import { v } from 'convex/values';
import { action } from './_generated/server';
import { enforceNpcSafety } from './agent/safety';
import { npcAgentPrompts } from './npcAgents.generated';
import { LLMMessage, chatCompletion } from './util/llm';

type Evidence = { title: string; summary: string; source: string; version?: string };
type HistoryItem = { role: 'user' | 'assistant'; text: string };

export function buildNpcMessages(agentId: keyof typeof npcAgentPrompts, message: string, evidence: Evidence[], history: HistoryItem[]): LLMMessage[] {
  const evidenceText = evidence.length
    ? evidence.map((item, index) => `[${index + 1}] ${item.title}\n内容：${item.summary}\n来源：${item.source}\n版本：${item.version ?? '未标注'}`).join('\n\n')
    : '未检索到已审核证据。';
  return [
    {
      role: 'system',
      content: `${npcAgentPrompts[agentId]}\n\n# 统一边界\n- 你是药膳小镇的虚构学习型 NPC，不是真实历史人物或医师。\n- 只能把下方“已审核证据”当作事实依据；不用模型常识补齐药材、方剂、功效或做法。\n- 证据摘要未写出的具体名称、属性、步骤或数值一律不得补写。如用户追问未展开的字段，说明当前摘要没有字段值，并建议运营补充已审核原文。\n- 闲聊、问候和功能导航可以根据角色自然回应；知识问题无证据时要说缺少什么，不要编造。\n- 用简洁自然的中文，通常 80至180 字；不复述用户整句问题，不每次都重复自我介绍。\n- 有证据时在回答中以“已审核卡片”说明依据，不伪造引用。\n\n# 已审核证据\n${evidenceText}`,
    },
    ...history.slice(-6).map((item) => ({ role: item.role, content: item.text }) satisfies LLMMessage),
    { role: 'user', content: message },
  ];
}

export const reply = action({
  args: {
    agentId: v.union(v.literal('li-shizhen'), v.literal('old-herbalist'), v.literal('seasonal-dietitian'), v.literal('diet-kitchenkeeper'), v.literal('clinic-guide'), v.literal('safety-inspector')),
    message: v.string(),
    history: v.array(v.object({ role: v.union(v.literal('user'), v.literal('assistant')), text: v.string() })),
    evidence: v.array(v.object({ title: v.string(), summary: v.string(), source: v.string(), version: v.optional(v.string()) })),
  },
  handler: async (_ctx, args) => {
    const message = args.message.trim();
    if (!message || message.length > 500) throw new Error('问题需为 1至500 个字符');
    const { content } = await chatCompletion({
      messages: buildNpcMessages(args.agentId as keyof typeof npcAgentPrompts, message, args.evidence.slice(0, 8), args.history.slice(-6)),
      max_tokens: 350,
    });
    return { reply: enforceNpcSafety(content.trim()), model_generated: true };
  },
});

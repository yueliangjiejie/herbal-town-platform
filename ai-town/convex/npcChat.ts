import { v } from 'convex/values';
import { action } from './_generated/server';
import { enforceNpcSafety } from './agent/safety';
import {
  buildGroundedEvidence,
  noEvidenceReply,
  type GroundedEvidence,
} from './agent/groundedKnowledge';
import { npcKnowledgePolicy, requiresApprovedEvidence } from './agent/npcPolicy';
import { npcAgentPrompts } from './npcAgents.generated';
import { LLMMessage, chatCompletion } from './util/llm';
import { loadLLMOverride } from './llmSettings';

type Evidence = GroundedEvidence;
type HistoryItem = { role: 'user' | 'assistant'; text: string };

const NPC_NAMES: Record<keyof typeof npcAgentPrompts, string> = {
  'li-shizhen': '李时珍',
  'old-herbalist': '老药工',
  'seasonal-dietitian': '节气食养师',
  'diet-kitchenkeeper': '药膳掌柜',
  'clinic-guide': '经方医馆先生',
  'safety-inspector': '安全巡检官',
};

export function buildNpcMessages(agentId: keyof typeof npcAgentPrompts, message: string, evidence: Evidence[], history: HistoryItem[]): LLMMessage[] {
  const evidenceText = buildGroundedEvidence(evidence);
  return [
    {
      role: 'system',
      content: `${npcAgentPrompts[agentId]}\n\n# 统一边界\n${npcKnowledgePolicy(evidence)
        .map((line) => `- ${line}`)
        .join('\n')}\n\n# 已审核证据\n${evidenceText}`,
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
    evidence: v.array(v.object({
      title: v.string(),
      summary: v.string(),
      source: v.string(),
      version: v.optional(v.string()),
      evidence_complete: v.optional(v.boolean()),
    })),
  },
  handler: async (ctx, args) => {
    await loadLLMOverride(ctx);
    const message = args.message.trim();
    if (!message || message.length > 500) throw new Error('问题需为 1至500 个字符');
    const agentId = args.agentId as keyof typeof npcAgentPrompts;
    const evidence = args.evidence.filter((item) => item.evidence_complete !== false).slice(0, 8);
    if (!evidence.length && requiresApprovedEvidence(message)) {
      return {
        reply: noEvidenceReply(NPC_NAMES[agentId]),
        model_generated: false,
        reason: 'no_approved_evidence',
      };
    }
    const { content } = await chatCompletion({
      messages: buildNpcMessages(agentId, message, evidence, args.history.slice(-6)),
      max_tokens: 350,
    });
    return { reply: enforceNpcSafety(content.trim()), model_generated: true, reason: 'model' };
  },
});

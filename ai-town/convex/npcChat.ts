import { v } from 'convex/values';
import { action } from './_generated/server';
import {
  buildGroundedEvidence,
  type GroundedEvidence,
} from './agent/groundedKnowledge';
import { npcKnowledgePolicy } from './agent/npcPolicy';
import { npcAgentPrompts } from './npcAgents.generated';
import { LLMMessage } from './util/llm';

type Evidence = GroundedEvidence;
type HistoryItem = { role: 'user' | 'assistant'; text: string };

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
    // Compatibility endpoint: never trust browser-supplied evidence or maintain a second policy.
    const response = await fetch(process.env.TOWN_NPC_CHAT_URL ?? 'https://healgardens.com/api/town/npc-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ npc_id: args.agentId, message: args.message, history: args.history.slice(-6) }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error('统一 NPC 服务暂时不可用');
    return (await response.json()).data;
  },
});

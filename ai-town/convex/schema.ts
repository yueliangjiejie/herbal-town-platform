import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { agentTables } from './agent/schema';
import { aiTownTables } from './aiTown/schema';
import { conversationId, playerId } from './aiTown/ids';
import { engineTables } from './engine/schema';

export default defineSchema({
  music: defineTable({
    storageId: v.string(),
    type: v.union(v.literal('background'), v.literal('player')),
  }),

  messages: defineTable({
    conversationId,
    messageUuid: v.string(),
    author: playerId,
    text: v.string(),
    worldId: v.optional(v.id('worlds')),
  })
    .index('conversationId', ['worldId', 'conversationId'])
    .index('messageUuid', ['conversationId', 'messageUuid']),

  // 运行时模型切换设置（单行文档，key='active'）。
  // 由前端"一键换模型"按钮写入，LLM action 入口读取并应用到 getLLMConfig()。
  llmSettings: defineTable({
    key: v.string(),
    presetId: v.string(),
    provider: v.string(),
    chatModel: v.string(),
    updatedAt: v.number(),
  }).index('key', ['key']),

  ...agentTables,
  ...aiTownTables,
  ...engineTables,
});

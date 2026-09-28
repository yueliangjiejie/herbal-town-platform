import { v } from 'convex/values';
import { Id } from '../_generated/dataModel';
import { ActionCtx, internalQuery } from '../_generated/server';
import { api, internal } from '../_generated/api';
import { GameId, conversationId, playerId } from '../aiTown/ids';

const selfInternal = internal.agent.conversation;

const NPC_ID_BY_NAME: Record<string, string> = {
  李时珍: 'li-shizhen',
  老药工: 'old-herbalist',
  节气食养师: 'seasonal-dietitian',
  食养师: 'seasonal-dietitian',
  药膳掌柜: 'diet-kitchenkeeper',
  经方医馆先生: 'clinic-guide',
  经方先生: 'clinic-guide',
  安全巡检官: 'safety-inspector',
};

type ConversationMessage = { author: string; text: string };

async function fetchPlatformNpcReply(
  npcName: string,
  counterpartName: string,
  messageType: 'start' | 'continue' | 'leave',
  message: string,
  history: ConversationMessage[],
  npcPlayerId: string,
  counterpartPlayerId: string,
  counterpartIsHuman: boolean,
): Promise<string> {
  const npcId = NPC_ID_BY_NAME[npcName];
  if (!npcId) throw new Error('NPC 未配置统一模型身份');
  const endpoint = process.env.TOWN_NPC_CHAT_URL ?? 'https://healgardens.com/api/town/npc-chat';
  const body = JSON.stringify({
    npc_id: npcId,
    message,
    conversation_kind: counterpartIsHuman ? 'visitor' : 'npc',
    counterpart_name: counterpartName,
    message_type: messageType,
    history: history
      .filter((item) => item.author === npcPlayerId || item.author === counterpartPlayerId)
      .slice(-6)
      .map((item) => ({
        role: item.author === counterpartPlayerId ? 'user' : 'assistant',
        text: item.text.slice(0, 1000),
      })),
  });
  // 思考型模型生成较慢，且偶发网络抖动：放宽超时并对超时/网络错误重试一次
  let reply = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body,
        signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) throw new Error('统一 NPC 服务暂时不可用');
      const payload = (await response.json()) as { data?: { reply?: string; degraded?: boolean } };
      reply = payload.data?.reply?.trim() ?? '';
      if (payload.data?.degraded && !reply.includes('NPC 智能服务暂时降级')) reply = `NPC 智能服务暂时降级。${reply}`;
      break;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
  if (!reply) throw new Error('统一 NPC 服务未返回有效内容');
  return reply;
}

export async function startConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer } = await ctx.runQuery(selfInternal.queryPromptData, {
    worldId,
    playerId,
    otherPlayerId,
    conversationId,
  });
  if (otherPlayer.human) {
    return `${otherPlayer.name}，你好，我是${player.name}。欢迎来小镇！你想聊什么？`;
  }
  return await fetchPlatformNpcReply(
    player.name,
    otherPlayer.name,
    'start',
    '请自然开启本轮对话。',
    [],
    player.id,
    otherPlayer.id,
    false,
  );
}

export async function continueConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer, conversation } = await ctx.runQuery(selfInternal.queryPromptData, {
    worldId,
    playerId,
    otherPlayerId,
    conversationId,
  });
  const messages = await ctx.runQuery(api.messages.listMessages, {
    worldId,
    conversationId: conversation.id as GameId<'conversations'>,
  });
  const counterpartMessage = [...messages]
    .reverse()
    .find((item) => item.author === otherPlayer.id)
    ?.text.trim();
  if (!counterpartMessage) throw new Error('没有可回复的对方消息');
  return await fetchPlatformNpcReply(
    player.name,
    otherPlayer.name,
    'continue',
    counterpartMessage,
    messages,
    player.id,
    otherPlayer.id,
    Boolean(otherPlayer.human),
  );
}

export async function leaveConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer, conversation } = await ctx.runQuery(selfInternal.queryPromptData, {
    worldId,
    playerId,
    otherPlayerId,
    conversationId,
  });
  if (otherPlayer.human) {
    return `${otherPlayer.name}，下次想聊时，再来找我就好。`;
  }
  const messages = await ctx.runQuery(api.messages.listMessages, {
    worldId,
    conversationId: conversation.id as GameId<'conversations'>,
  });
  return await fetchPlatformNpcReply(
    player.name,
    otherPlayer.name,
    'leave',
    '请自然结束本轮对话。',
    messages,
    player.id,
    otherPlayer.id,
    false,
  );
}

export const queryPromptData = internalQuery({
  args: {
    worldId: v.id('worlds'),
    playerId,
    otherPlayerId: playerId,
    conversationId,
  },
  handler: async (ctx, args) => {
    const world = await ctx.db.get(args.worldId);
    if (!world) {
      throw new Error(`World ${args.worldId} not found`);
    }
    const player = world.players.find((p) => p.id === args.playerId);
    if (!player) {
      throw new Error(`Player ${args.playerId} not found`);
    }
    const playerDescription = await ctx.db
      .query('playerDescriptions')
      .withIndex('worldId', (q) => q.eq('worldId', args.worldId).eq('playerId', args.playerId))
      .first();
    if (!playerDescription) {
      throw new Error(`Player description for ${args.playerId} not found`);
    }
    const otherPlayer = world.players.find((p) => p.id === args.otherPlayerId);
    if (!otherPlayer) {
      throw new Error(`Player ${args.otherPlayerId} not found`);
    }
    const otherPlayerDescription = await ctx.db
      .query('playerDescriptions')
      .withIndex('worldId', (q) => q.eq('worldId', args.worldId).eq('playerId', args.otherPlayerId))
      .first();
    if (!otherPlayerDescription) {
      throw new Error(`Player description for ${args.otherPlayerId} not found`);
    }
    const conversation = world.conversations.find((c) => c.id === args.conversationId);
    if (!conversation) {
      throw new Error(`Conversation ${args.conversationId} not found`);
    }
    const agent = world.agents.find((a) => a.playerId === args.playerId);
    if (!agent) {
      throw new Error(`Player ${args.playerId} not found`);
    }
    const agentDescription = await ctx.db
      .query('agentDescriptions')
      .withIndex('worldId', (q) => q.eq('worldId', args.worldId).eq('agentId', agent.id))
      .first();
    if (!agentDescription) {
      throw new Error(`Agent description for ${agent.id} not found`);
    }
    const otherAgent = world.agents.find((a) => a.playerId === args.otherPlayerId);
    let otherAgentDescription;
    if (otherAgent) {
      otherAgentDescription = await ctx.db
        .query('agentDescriptions')
        .withIndex('worldId', (q) => q.eq('worldId', args.worldId).eq('agentId', otherAgent.id))
        .first();
      if (!otherAgentDescription) {
        throw new Error(`Agent description for ${otherAgent.id} not found`);
      }
    }
    const lastTogether = await ctx.db
      .query('participatedTogether')
      .withIndex('edge', (q) =>
        q
          .eq('worldId', args.worldId)
          .eq('player1', args.playerId)
          .eq('player2', args.otherPlayerId),
      )
      // Order by conversation end time descending.
      .order('desc')
      .first();

    let lastConversation = null;
    if (lastTogether) {
      lastConversation = await ctx.db
        .query('archivedConversations')
        .withIndex('worldId', (q) =>
          q.eq('worldId', args.worldId).eq('id', lastTogether.conversationId),
        )
        .first();
      if (!lastConversation) {
        throw new Error(`Conversation ${lastTogether.conversationId} not found`);
      }
    }
    return {
      player: { name: playerDescription.name, ...player },
      otherPlayer: { name: otherPlayerDescription.name, ...otherPlayer },
      conversation,
      agent: { identity: agentDescription.identity, plan: agentDescription.plan, ...agent },
      otherAgent: otherAgent && {
        identity: otherAgentDescription!.identity,
        plan: otherAgentDescription!.plan,
        ...otherAgent,
      },
      lastConversation,
    };
  },
});

function stopWords(otherPlayer: string, player: string) {
  // These are the words we ask the LLM to stop on. OpenAI only supports 4.
  const variants = [`${otherPlayer} to ${player}`];
  return variants.flatMap((stop) => [stop + ':', stop.toLowerCase() + ':']);
}

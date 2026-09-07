import { v } from 'convex/values';
import { Id } from '../_generated/dataModel';
import { ActionCtx, internalQuery } from '../_generated/server';
import { LLMMessage, chatCompletion } from '../util/llm';
import * as memory from './memory';
import { api, internal } from '../_generated/api';
import * as embeddingsCache from './embeddingsCache';
import { GameId, conversationId, playerId } from '../aiTown/ids';
import { NUM_MEMORIES_TO_SEARCH } from '../constants';
import { npcAgentPrompts } from '../npcAgents.generated';
import {
  buildGroundedEvidence,
  casualReply,
  noEvidenceReply,
  NPC_SCENE_BY_NAME,
  type GroundedEvidence,
} from './groundedKnowledge';

const selfInternal = internal.agent.conversation;

type GroundedContext = {
  scene?: unknown;
  items: GroundedEvidence[];
  risk?: { type?: string; redirect?: string };
  notice?: string;
  safety?: string;
};

async function fetchGroundedContext(
  npcName: string,
  message: string,
): Promise<{ available: true; context: GroundedContext } | { available: false }> {
  const sceneId = NPC_SCENE_BY_NAME[npcName];
  if (!sceneId || !message.trim()) return { available: false };

  try {
    const endpoint = new URL(
      process.env.TOWN_KNOWLEDGE_CONTEXT_URL ?? 'https://healgardens.com/api/town/knowledge-context',
    );
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ scene_id: sceneId, keyword: message.slice(0, 80) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { available: false };

    const payload = (await response.json()) as { data?: GroundedContext } & GroundedContext;
    const context = payload.data ?? payload;
    return {
      available: true,
      context: {
        scene: context.scene,
        items: Array.isArray(context.items)
          ? context.items
              .filter((item) => item?.title && item?.summary && item?.source)
              .slice(0, 8)
          : [],
        risk: context.risk,
        notice: context.notice,
        safety: context.safety,
      },
    };
  } catch {
    console.error('NPC approved knowledge retrieval unavailable');
    return { available: false };
  }
}

export async function startConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer, agent, otherAgent, lastConversation } = await ctx.runQuery(
    selfInternal.queryPromptData,
    {
      worldId,
      playerId,
      otherPlayerId,
      conversationId,
    },
  );
  if (otherPlayer.human) {
    return `${otherPlayer.name}，你好，我是${player.name}。欢迎来小镇！你想聊什么？`;
  }
  const embedding = await embeddingsCache.fetch(
    ctx,
    `${player.name} is talking to ${otherPlayer.name}`,
  );

  const memories = await memory.searchMemories(
    ctx,
    player.id as GameId<'players'>,
    embedding,
    Number(process.env.NUM_MEMORIES_TO_SEARCH) || NUM_MEMORIES_TO_SEARCH,
  );

  const memoryWithOtherPlayer = memories.find(
    (m) => m.data.type === 'conversation' && m.data.playerIds.includes(otherPlayerId),
  );
  const prompt = [
    `You are ${player.name}, and you just started a conversation with ${otherPlayer.name}.`,
  ];
  prompt.push(...agentPrompts(player, otherPlayer, agent, otherAgent ?? null));
  prompt.push(...previousConversationPrompt(otherPlayer, lastConversation));
  prompt.push(...relatedMemoriesPrompt(memories));
  if (memoryWithOtherPlayer) {
    prompt.push(
      `Be sure to include some detail or question about a previous conversation in your greeting.`,
    );
  }
  const lastPrompt = `${player.name} to ${otherPlayer.name}:`;
  prompt.push(lastPrompt);

  const { content } = await chatCompletion({
    messages: [
      {
        role: 'system',
        content: prompt.join('\n'),
      },
    ],
    max_tokens: 300,
    stop: stopWords(otherPlayer.name, player.name),
  });
  return trimContentPrefx(content, lastPrompt);
}

function trimContentPrefx(content: string, prompt: string) {
  if (content.startsWith(prompt)) {
    return content.slice(prompt.length).trim();
  }
  return content;
}

export async function continueConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer, conversation, agent, otherAgent } = await ctx.runQuery(
    selfInternal.queryPromptData,
    {
      worldId,
      playerId,
      otherPlayerId,
      conversationId,
    },
  );
  const now = Date.now();
  const started = new Date(conversation.created);
  const messages = await ctx.runQuery(api.messages.listMessages, {
    worldId,
    conversationId: conversation.id as GameId<'conversations'>,
  });
  const visitorMessage = [...messages]
    .reverse()
    .find((message) => message.author === otherPlayer.id)?.text.trim() ?? '';
  const casual = casualReply(player.name, visitorMessage);
  if (otherPlayer.human && casual) return casual;
  // 真人对话：知识库是硬依赖，不可用时不得补写事实。
  // NPC 之间：知识库仅为best-effort素材，取不到也让模型正常闲聊，避免固定台词循环。
  const groundedResult = await fetchGroundedContext(player.name, visitorMessage);
  const groundedAvailable = groundedResult.available;
  const grounded = groundedResult.available ? groundedResult.context : undefined;
  if (otherPlayer.human && !groundedAvailable) {
    return '我暂时无法连接已审核知识库，因此不先补写事实。请稍后重试；如果涉及个人健康，请进入经方医馆由专业人员复核。';
  }
  if (grounded?.risk) {
    return grounded.notice ?? '这个问题需要先经过安全分流，我不会直接给出诊断或用药建议。请进入经方医馆由专业人员复核。';
  }
  if (otherPlayer.human && grounded && !grounded.items.length) {
    return noEvidenceReply(player.name);
  }
  // Current conversation and approved evidence are sufficient for a visitor reply.
  // An unavailable embedding service must not block the chat model.
  const memories = otherPlayer.human ? [] : await memory.searchMemories(
    ctx,
    player.id as GameId<'players'>,
    await embeddingsCache.fetch(ctx, `What do you think about ${otherPlayer.name}?`),
    3,
  );
  const prompt = [
    `You are ${player.name}, and you're currently in a conversation with ${otherPlayer.name}.`,
    `The conversation started at ${started.toLocaleString()}. It's now ${now.toLocaleString()}.`,
  ];
  if (otherPlayer.human) {
    prompt.push(
      '请使用自然、简洁的中文直接回应访客当前问题，并在结尾给出一个可选的下一步问题。',
      '不得诊断、开方、给出具体克数或个体化用量；涉及个人健康时引导访客进入经方医馆。',
      '访客未主动点击结束交谈前，不要主动结束对话，也不要输出告别语。',
    );
  }
  prompt.push(...agentPrompts(player, otherPlayer, agent, otherAgent ?? null));
  if (grounded && grounded.items.length) {
    prompt.push(
      '# 本轮已审核知识证据',
      buildGroundedEvidence(grounded.items),
      '事实约束：只能使用上述已审核证据回答当前访客问题。聊天记忆只能作为对话背景，不能作为药材、方剂、功效、做法或安全结论的来源。证据没有写出的字段、名称、步骤、数值和疗效不得补写。',
    );
  }
  prompt.push(`本轮对方发言：${visitorMessage}`);
  prompt.push(...relatedMemoriesPrompt(memories));
  prompt.push(
    `Below is the current chat history between you and ${otherPlayer.name}.`,
    `DO NOT greet them again. Do NOT use the word "Hey" too often. Your response should be brief and within 200 characters.`,
  );

  const llmMessages: LLMMessage[] = [
    {
      role: 'system',
      content: prompt.join('\n'),
    },
    ...previousMessages(messages, player, otherPlayer),
  ];
  const lastPrompt = `${player.name} to ${otherPlayer.name}:`;
  llmMessages.push({ role: 'user', content: lastPrompt });

  const { content } = await chatCompletion({
    messages: llmMessages,
    max_tokens: 300,
    stop: stopWords(otherPlayer.name, player.name),
  });
  return trimContentPrefx(content, lastPrompt);
}

export async function leaveConversationMessage(
  ctx: ActionCtx,
  worldId: Id<'worlds'>,
  conversationId: GameId<'conversations'>,
  playerId: GameId<'players'>,
  otherPlayerId: GameId<'players'>,
): Promise<string> {
  const { player, otherPlayer, conversation, agent, otherAgent } = await ctx.runQuery(
    selfInternal.queryPromptData,
    {
      worldId,
      playerId,
      otherPlayerId,
      conversationId,
    },
  );
  const prompt = [
    `You are ${player.name}, and you're currently in a conversation with ${otherPlayer.name}.`,
    `You've decided to leave the question and would like to politely tell them you're leaving the conversation.`,
  ];
  prompt.push(...agentPrompts(player, otherPlayer, agent, otherAgent ?? null));
  prompt.push(
    `Below is the current chat history between you and ${otherPlayer.name}.`,
    `How would you like to tell them that you're leaving? Your response should be brief and within 200 characters.`,
  );
  const messages = await ctx.runQuery(api.messages.listMessages, {
    worldId,
    conversationId: conversation.id as GameId<'conversations'>,
  });
  const llmMessages: LLMMessage[] = [
    {
      role: 'system',
      content: prompt.join('\n'),
    },
    ...previousMessages(messages, player, otherPlayer),
  ];
  const lastPrompt = `${player.name} to ${otherPlayer.name}:`;
  llmMessages.push({ role: 'user', content: lastPrompt });

  const { content } = await chatCompletion({
    messages: llmMessages,
    max_tokens: 300,
    stop: stopWords(otherPlayer.name, player.name),
  });
  return trimContentPrefx(content, lastPrompt);
}

function agentPrompts(
  player: { name: string },
  otherPlayer: { name: string },
  agent: { identity: string; plan: string } | null,
  otherAgent: { identity: string; plan: string } | null,
): string[] {
  const prompt = [];
  if (agent) {
    prompt.push(`About you: ${agent.identity}`);
    prompt.push(`Your goals for the conversation: ${agent.plan}`);
    prompt.push(
      '表达约束：谈论药膳、食材与节气时只作传统饮食文化描述，使用“传统上认为”“常用于”等措辞，不使用“能治疗”“确实能”“保证见效”等疗效断言。',
      '输出约束：仅使用中文和常用中文标点，不要夹杂英文单词、代码符号或乱码。',
    );
    const sharedProfile = sharedNpcProfile(player.name);
    if (sharedProfile) prompt.push(`Shared NPC profile used by every town entrance:\n${sharedProfile}`);
  }
  if (otherAgent) {
    prompt.push(`About ${otherPlayer.name}: ${otherAgent.identity}`);
  }
  return prompt;
}

function sharedNpcProfile(name: string): string | undefined {
  const idByName: Record<string, keyof typeof npcAgentPrompts> = {
    '李时珍': 'li-shizhen', '老药工': 'old-herbalist', '节气食养师': 'seasonal-dietitian',
    '食养师': 'seasonal-dietitian', '药膳掌柜': 'diet-kitchenkeeper',
    '经方医馆先生': 'clinic-guide', '经方先生': 'clinic-guide', '安全巡检官': 'safety-inspector',
  };
  const id = idByName[name];
  return id ? npcAgentPrompts[id] : undefined;
}

function previousConversationPrompt(
  otherPlayer: { name: string },
  conversation: { created: number } | null,
): string[] {
  const prompt = [];
  if (conversation) {
    const prev = new Date(conversation.created);
    const now = new Date();
    prompt.push(
      `Last time you chatted with ${
        otherPlayer.name
      } it was ${prev.toLocaleString()}. It's now ${now.toLocaleString()}.`,
    );
  }
  return prompt;
}

function relatedMemoriesPrompt(memories: memory.Memory[]): string[] {
  const prompt = [];
  if (memories.length > 0) {
    prompt.push('以下记忆仅用于保持对话连贯，不是药材、方剂或安全结论的事实依据：');
    for (const memory of memories) {
      prompt.push(' - ' + memory.description);
    }
  }
  return prompt;
}

function previousMessages(
  prevMessages: Array<{ author: string; text: string }>,
  player: { id: string; name: string },
  otherPlayer: { id: string; name: string },
) {
  const llmMessages: LLMMessage[] = [];
  for (const message of prevMessages) {
    const author = message.author === player.id ? player : otherPlayer;
    const recipient = message.author === player.id ? otherPlayer : player;
    llmMessages.push({
      role: 'user',
      content: `${author.name} to ${recipient.name}: ${message.text}`,
    });
  }
  return llmMessages;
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

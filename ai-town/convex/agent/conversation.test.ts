import { jest } from '@jest/globals';
import {
  continueConversationMessage,
  leaveConversationMessage,
  startConversationMessage,
} from './conversation';
import type { ActionCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';
import type { GameId } from '../aiTown/ids';

const ids = ['world', 'c:1', 'p:1', 'p:2'] as [
  Id<'worlds'>,
  GameId<'conversations'>,
  GameId<'players'>,
  GameId<'players'>,
];

function context(
  message: string,
  otherIsHuman = true,
  history: Array<{ author: string; text: string }> = [{ author: 'p:2', text: message }],
): ActionCtx {
  let calls = 0;
  return {
    runQuery: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          player: { id: 'p:1', name: '李时珍' },
          otherPlayer: {
            id: 'p:2',
            name: otherIsHuman ? '验收访客' : '老药工',
            human: otherIsHuman ? 'browser:test' : undefined,
          },
          conversation: { id: 'c:1', created: 0 },
          agent: { identity: '学习居民', plan: '陪伴学习' },
        };
      }
      return history;
    },
  } as unknown as ActionCtx;
}

type FetchLike = typeof globalThis.fetch;

function mockPlatformReply(reply: string) {
  const requestBodies: string[] = [];
  const spy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
    if (init?.body) requestBodies.push(String(init.body));
    return new Response(
      JSON.stringify({ data: { reply, model_generated: true, degraded: false } }),
      { status: 200 },
    ) as unknown as ReturnType<FetchLike>;
  });
  return { spy, requestBodies };
}

afterEach(() => jest.restoreAllMocks());

test('visitor welcome stays deterministic without an external request', async () => {
  const spy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  expect(await startConversationMessage(context(''), ...ids)).toContain('验收访客，你好');
  expect(spy).not.toHaveBeenCalled();
});

test('visitor replies use the platform model gateway', async () => {
  const { spy, requestBodies } = mockPlatformReply(
    '可以先从本草书院开始，你想看知识卡还是找居民聊天？',
  );
  await expect(continueConversationMessage(context('小镇怎么玩'), ...ids)).resolves.toContain(
    '本草书院',
  );
  expect(spy).toHaveBeenCalledTimes(1);
  const body = JSON.parse(requestBodies[0]);
  expect(body).toMatchObject({
    npc_id: 'li-shizhen',
    message: '小镇怎么玩',
    conversation_kind: 'visitor',
    counterpart_name: '验收访客',
    message_type: 'continue',
  });
});

test('NPC autonomous greetings use the same platform model gateway', async () => {
  const { requestBodies } = mockPlatformReply('老药工，刚才百草园里有一条待核来源，我们一起看看？');
  await expect(startConversationMessage(context('', false, []), ...ids)).resolves.toContain(
    '老药工',
  );
  expect(JSON.parse(requestBodies[0])).toMatchObject({
    npc_id: 'li-shizhen',
    conversation_kind: 'npc',
    counterpart_name: '老药工',
    message_type: 'start',
  });
});

test('NPC autonomous replies preserve the latest conversation history', async () => {
  const history = [
    { author: 'p:1', text: '今天先核对来源。' },
    { author: 'p:2', text: '好，我们从版本记录开始。' },
  ];
  const { requestBodies } = mockPlatformReply('我先看版本号，你来核对原始出处。');
  await continueConversationMessage(context('', false, history), ...ids);
  const body = JSON.parse(requestBodies[0]);
  expect(body.conversation_kind).toBe('npc');
  expect(body.message).toBe('好，我们从版本记录开始。');
  expect(body.history).toEqual([
    { role: 'assistant', text: '今天先核对来源。' },
    { role: 'user', text: '好，我们从版本记录开始。' },
  ]);
});

test('NPC autonomous leave messages also use the model gateway', async () => {
  const { requestBodies } = mockPlatformReply('这条线索先记下，我们下次再继续核对。');
  await leaveConversationMessage(context('', false), ...ids);
  expect(JSON.parse(requestBodies[0]).message_type).toBe('leave');
});

test('an empty platform response rejects so the operation layer can use a fallback', async () => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
  await expect(continueConversationMessage(context('你好'), ...ids)).rejects.toThrow(
    '未返回有效内容',
  );
});

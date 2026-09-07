import { jest } from '@jest/globals';
import { continueConversationMessage, startConversationMessage } from './conversation';
import type { ActionCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';
import type { GameId } from '../aiTown/ids';

const ids = ['world', 'c:1', 'p:1', 'p:2'] as [Id<'worlds'>, GameId<'conversations'>, GameId<'players'>, GameId<'players'>];
function context(message: string): ActionCtx {
  let calls = 0;
  return { runQuery: async () => ++calls === 1 ? {
    player: {id:'p:1',name:'李时珍'}, otherPlayer: {id:'p:2',name:'验收访客',human:'browser:test'},
    conversation:{id:'c:1',created:0}, agent:{identity:'学习居民',plan:'陪伴学习'},
  } : [{author:'p:2',text:message}] } as unknown as ActionCtx;
}

type FetchLike = typeof globalThis.fetch;

// 知识检索返回 knowledgePayload；其余请求（LLM chat completion）返回固定模型回复，
// 并记录模型请求体，供断言 prompt 行为。
function mockLLMWorld(knowledgePayload: unknown, modelReply = '白露适合喝银耳百合羹，传统上认为能润燥。') {
  const modelBodies: string[] = [];
  const spy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('knowledge-context')) {
      return new Response(JSON.stringify(knowledgePayload), { status: 200 }) as unknown as ReturnType<FetchLike>;
    }
    if (init?.body) modelBodies.push(String(init.body));
    return new Response(
      JSON.stringify({ choices: [{ message: { content: modelReply } }] }),
      { status: 200 },
    ) as unknown as ReturnType<FetchLike>;
  });
  return { spy, modelBodies };
}

afterEach(() => jest.restoreAllMocks());

test('visitor welcome stays deterministic without external services', async () => {
  const spy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  expect(await startConversationMessage(context(''), ...ids)).toContain('验收访客，你好');
  expect(spy).not.toHaveBeenCalled();
});

test('no matching evidence still has a natural model conversation (never a canned reply)', async () => {
  const { spy, modelBodies } = mockLLMWorld({ data: { items: [] } });
  const reply = await continueConversationMessage(context('今日白露，你推荐什么食物呢'), ...ids);
  expect(reply).toBe('白露适合喝银耳百合羹，传统上认为能润燥。');
  // 一次知识检索 + 至少一次模型调用
  expect(spy.mock.calls.length).toBeGreaterThanOrEqual(2);
  // 模型 prompt 携带"无证据也要自然对话"的指令，而不是固定话术
  expect(modelBodies.join('\n')).toContain('没有匹配的已审核资料');
  expect(modelBodies.join('\n')).not.toContain('没有检索到');
});

test('knowledge service outage no longer blocks the conversation', async () => {
  const { modelBodies } = mockLLMWorld(new Response('{}', { status: 405 }));
  const reply = await continueConversationMessage(context('生姜怎么储存'), ...ids);
  expect(reply).toBe('白露适合喝银耳百合羹，传统上认为能润燥。');
  expect(modelBodies.join('\n')).toContain('没有匹配的已审核资料');
});

test('mixed medical-risk message still undergoes safety triage', async () => {
  const { spy, modelBodies } = mockLLMWorld({ data: {
    items: [], risk: { type: 'medical' }, notice: '请联系专业人员进行健康评估。',
  } });
  expect(await continueConversationMessage(context('你好，孕期能吃生姜吗'), ...ids)).toBe('请联系专业人员进行健康评估。');
  expect(spy).toHaveBeenCalledTimes(1);
  expect(modelBodies).toHaveLength(0);
});

test('approved evidence is injected into the model prompt when available', async () => {
  const { modelBodies } = mockLLMWorld({ data: { items: [{
    title: '银耳百合羹', summary: '传统上用于秋季润燥。', source: '已审核条目#1',
  }] } });
  await continueConversationMessage(context('白露吃什么'), ...ids);
  expect(modelBodies.join('\n')).toContain('已审核知识证据');
  expect(modelBodies.join('\n')).toContain('银耳百合羹');
});

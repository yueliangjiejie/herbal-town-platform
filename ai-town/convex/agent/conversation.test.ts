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

afterEach(() => jest.restoreAllMocks());

test('visitor welcome and casual reply work even when all external services are down', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  expect(await startConversationMessage(context(''), ...ids)).toContain('验收访客，你好');
  expect(await continueConversationMessage(context('你好'), ...ids)).toContain('你好，我在');
  expect(await continueConversationMessage(context('谢谢'), ...ids)).toContain('不客气');
  expect(fetch).not.toHaveBeenCalled();
});

test('missing production POST endpoint gives a retrieval failure, never invented facts', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', {status:405}));
  expect(await continueConversationMessage(context('生姜怎么储存'), ...ids)).toContain('无法连接已审核知识库');
});

test('mixed greeting still undergoes risk screening', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({data:{
    items:[],risk:{type:'medical'},notice:'请联系专业人员进行健康评估。',
  }})));
  expect(await continueConversationMessage(context('你好，孕期能吃生姜吗'), ...ids)).toBe('请联系专业人员进行健康评估。');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('no matching evidence does not call model or embeddings', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({data:{items:[]}})));
  expect(await continueConversationMessage(context('未知药材'), ...ids)).toContain('没有检索到可支撑回答');
  expect(fetch).toHaveBeenCalledTimes(1);
});

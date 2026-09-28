import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertKnowledgeRelease,
  extractKnowledgeCards,
  fetchKnowledgeCardsWithCurl,
  isPublishableKnowledgeCard,
  mergePublishableKnowledgeCards,
} from './knowledge-card-policy.mjs';

function approvedCard(overrides = {}) {
  return {
    id: 'herb-test',
    title: '测试卡',
    summary: '可追溯的学习摘要',
    source: '官方来源',
    source_ids: ['src-test'],
    review_status: 'approved',
    reviewer_role: 'doctor',
    reviewed_by: 'reviewer',
    reviewed_at: '2026-09-28T10:00:00Z',
    version: 1,
    ...overrides,
  };
}

test('只接受来源、版本和真实签核字段完整的卡片', () => {
  assert.equal(isPublishableKnowledgeCard(approvedCard()), true);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ reviewed_by: null })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ reviewer_role: 'operator' })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ review_status: 'rejected', status: 'approved' })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ reviewed_at: null })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ source_ids: [] })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ version: 0 })), false);
  assert.equal(isPublishableKnowledgeCard(approvedCard({ reviewed_at: 'not-a-date' })), false);
});

test('兼容后端 envelope，并拒绝无 cards 数组的响应', () => {
  assert.deepEqual(extractKnowledgeCards({ data: { cards: [approvedCard()] } }), [approvedCard()]);
  assert.throws(() => extractKnowledgeCards({ data: {} }), /缺少 cards 数组/);
});

test('过滤线上目前返回的无审核人、无审核时间候选', () => {
  const legacyPublicCards = [approvedCard({ reviewed_by: null, reviewed_at: null })];
  assert.deepEqual(mergePublishableKnowledgeCards(legacyPublicCards, []), []);
});

test('拒绝同一来源中的重复已签核卡 ID，并让本地新签核版本覆盖 API 版本', () => {
  const card = approvedCard();
  assert.throws(() => mergePublishableKnowledgeCards([card, card], []), /重复 ID/);
  const newer = approvedCard({ summary: '本地签核快照的新版本', version: 2 });
  assert.deepEqual(mergePublishableKnowledgeCards([card], [newer]), [newer]);
});

test('正式构建在 API 不可达或没有合格卡时失败', () => {
  assert.throws(
    () => assertKnowledgeRelease({ apiReachable: false, cards: [approvedCard()], required: true }),
    /API 可达/,
  );
  assert.throws(
    () => assertKnowledgeRelease({ apiReachable: true, cards: [], required: true }),
    /没有可发布的知识卡/,
  );
  assert.doesNotThrow(() => assertKnowledgeRelease({ apiReachable: true, cards: [], required: false }));
});

test('使用 curl 有界重试并校验 JSON；HTTP 或传输错误向上报告', async () => {
  let command;
  let args;
  const cards = [approvedCard()];
  const result = await fetchKnowledgeCardsWithCurl('https://example.test/api/cards', async (...call) => {
    [command, args] = call;
    return { stdout: JSON.stringify({ data: { cards } }) };
  });
  assert.equal(command, 'curl');
  assert.ok(args.includes('--fail'));
  assert.ok(args.includes('--retry'));
  assert.deepEqual(result, cards);

  await assert.rejects(
    fetchKnowledgeCardsWithCurl('https://example.test/api/cards', async () => ({ stdout: '<html>gateway error</html>' })),
    /不是有效 JSON/,
  );
  await assert.rejects(
    fetchKnowledgeCardsWithCurl('https://example.test/api/cards', async () => { throw new Error('HTTP 503'); }),
    /HTTP 503/,
  );
});

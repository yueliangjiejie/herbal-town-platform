import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);

export function extractKnowledgeCards(payload) {
  const data = payload?.data ?? payload;
  if (!data || !Array.isArray(data.cards)) {
    throw new Error('知识卡 API 响应格式无效：缺少 cards 数组');
  }
  return data.cards;
}

export function isPublishableKnowledgeCard(card) {
  const approved = card?.review_status != null
    ? card.review_status === 'approved'
    : card?.status === 'approved';
  const reviewedAt = typeof card?.reviewed_at === 'string' ? Date.parse(card.reviewed_at) : NaN;
  return Boolean(
    card?.id
    && card?.title
    && card?.summary
    && card?.source
    && Array.isArray(card?.source_ids)
    && card.source_ids.length > 0
    && approved
    && ['admin', 'doctor'].includes(card.reviewer_role)
    && typeof card.reviewed_by === 'string'
    && card.reviewed_by.trim()
    && Number.isFinite(reviewedAt)
    && Number.isInteger(card.version)
    && card.version > 0,
  );
}

function uniqueCards(cards, source) {
  const ids = new Set();
  const publishable = cards.filter(isPublishableKnowledgeCard);
  for (const card of publishable) {
    if (!card?.id) continue;
    if (ids.has(card.id)) throw new Error(`${source} 知识卡存在重复 ID：${card.id}`);
    ids.add(card.id);
  }
  return publishable;
}

export function mergePublishableKnowledgeCards(apiCards, localCards) {
  const apiApproved = uniqueCards(apiCards, 'API');
  const localApproved = uniqueCards(localCards, '本地签核快照');
  const merged = new Map(apiApproved.map((card) => [card.id, card]));
  for (const card of localApproved) merged.set(card.id, card);
  return [...merged.values()];
}

export function assertKnowledgeRelease({ apiReachable, cards, required }) {
  if (!required) return;
  if (!apiReachable) {
    throw new Error('生产构建要求知识卡 API 可达；请检查 CITY_PAGES_API 和 runner 到站点 API 的连通性');
  }
  if (!cards.length) {
    throw new Error('生产构建没有可发布的知识卡；卡片须具备完整来源、版本、审核人和审核时间');
  }
}

export async function fetchKnowledgeCardsWithCurl(url, run = execFile) {
  const { stdout } = await run('curl', [
    '--fail',
    '--silent',
    '--show-error',
    '--location',
    '--retry', '2',
    '--retry-all-errors',
    '--retry-delay', '1',
    '--connect-timeout', '10',
    '--max-time', '30',
    url,
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  let payload;
  try {
    payload = JSON.parse(stdout);
  } catch {
    throw new Error('知识卡 API 返回的内容不是有效 JSON');
  }
  return extractKnowledgeCards(payload);
}

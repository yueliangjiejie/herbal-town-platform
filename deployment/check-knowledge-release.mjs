import { appendFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  fetchKnowledgeCardsWithCurl,
  isPublishableKnowledgeCard,
  mergePublishableKnowledgeCards,
} from '../ai-town/scripts/knowledge-card-policy.mjs';
import { staticKnowledgePageIds } from './static-knowledge-pages.mjs';

const api = (process.env.CITY_PAGES_API ?? `${process.env.CITY_PAGES_SITE ?? 'https://healgardens.com'}/api`).replace(/\/$/, '');
const dist = path.resolve(process.env.CITY_PAGES_DIST ?? 'ai-town/dist');
const foodCardsPath = path.resolve(process.env.CITY_PAGES_FOOD_CARDS ?? 'clinic/backend/app/data/food_medicinal_cards.json');
const postDeploy = process.env.KNOWLEDGE_RELEASE_PHASE === 'post_deploy';
let apiCards = [];
let apiReachable = false;
let reason = '';

try {
  apiCards = await fetchKnowledgeCardsWithCurl(`${api}/town/public/knowledge-cards`);
  apiReachable = true;
} catch (error) {
  reason = `知识卡 API 不可达或响应无效：${error.message}`;
}

const validApiCards = apiCards.filter(isPublishableKnowledgeCard);
let foodCards = [];
try {
  foodCards = JSON.parse(await readFile(foodCardsPath, 'utf8')).cards ?? [];
  if (!Array.isArray(foodCards)) throw new Error('cards 不是数组');
} catch (error) {
  reason ||= `食药物质签核编译产物不可读：${error.message}`;
}
const snapshotFoodCards = foodCards.filter(isPublishableKnowledgeCard);
const expectedCards = mergePublishableKnowledgeCards(
  apiCards.filter((card) => !String(card.id).startsWith('food-medicinal-')),
  snapshotFoodCards,
);
const expectedIds = new Set(expectedCards.map((card) => card.id));
const knowledgeDir = path.join(dist, 'knowledge');
const staticPageIds = new Set(await staticKnowledgePageIds());
let pageIds = [];
try {
  pageIds = (await readdir(knowledgeDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !staticPageIds.has(entry.name))
    .map((entry) => entry.name);
} catch (error) {
  reason ||= `静态知识页目录缺失：${error.message}`;
}

const pagesHaveAuditMetadata = pageIds.length > 0 && (await Promise.all(pageIds.map(async (id) => {
  try {
    const html = await readFile(path.join(knowledgeDir, id, 'index.html'), 'utf8');
    return html.includes('审核人：') && html.includes('审核时间：') && html.includes('来源：');
  } catch {
    return false;
  }
}))).every(Boolean);

const everyPageHasExpectedCard = pageIds.every((id) => expectedIds.has(id));
const cardCollidesWithStaticPage = expectedCards.some((card) => staticPageIds.has(card.id));
const apiMatchesRelease = !postDeploy || (
  validApiCards.length === expectedCards.length
  && expectedCards.every((card) => {
    const live = validApiCards.find((item) => item.id === card.id);
    return live && live.title === card.title && live.version === card.version
      && live.reviewed_by === card.reviewed_by && live.reviewed_at === card.reviewed_at;
  })
);
const eligible = apiReachable
  && !reason
  && expectedCards.length > 0
  && !cardCollidesWithStaticPage
  && pageIds.length === expectedCards.length
  && everyPageHasExpectedCard
  && pagesHaveAuditMetadata
  && apiMatchesRelease;
// An empty, reachable, audited batch may deploy the site, but it approves no knowledge.
// Any unexpected static page or source error still blocks deployment.
const emptyKnowledgeRelease = apiReachable && !reason
  && expectedCards.length === 0 && pageIds.length === 0 && !cardCollidesWithStaticPage;
const siteSafe = eligible || emptyKnowledgeRelease;
if (!eligible && !reason) {
  if (cardCollidesWithStaticPage) {
    reason = '已签核知识卡 ID 与静态说明页路径冲突';
  } else if (expectedCards.length === 0 || pageIds.length === 0) {
    reason = '没有同时具备真实审核记录的卡片和对应静态页';
  } else if (pageIds.length !== expectedCards.length || !everyPageHasExpectedCard) {
    reason = '静态知识页与已签核发布批次不一致';
  } else if (!apiMatchesRelease) {
    reason = '后端公开 API 与本批静态知识页的签核版本不一致';
  } else {
    reason = '静态知识页缺少来源或审核信息';
  }
}

const result = { eligible, site_safe: siteSafe, reason, api_reachable: apiReachable, valid_api_cards: validApiCards.length, signed_food_cards: snapshotFoodCards.length, expected_cards: expectedCards.length, static_pages: pageIds.length, page_ids: pageIds };
console.log(JSON.stringify(result, null, 2));
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT,
    `eligible=${eligible}\nsite_safe=${siteSafe}\napi_reachable=${apiReachable}\nreason=${reason.replaceAll('\n', ' ')}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `## Knowledge page release gate\n\n- Knowledge eligible: **${eligible}**\n- Site safe to deploy: **${siteSafe}**\n- API reachable: ${apiReachable}\n- Qualified API cards: ${validApiCards.length}\n- Signed food cards in this release: ${snapshotFoodCards.length}\n- Static pages: ${pageIds.length}\n- Reason: ${reason || 'all release checks passed'}\n`);
}
if (postDeploy && !eligible) process.exitCode = 1;

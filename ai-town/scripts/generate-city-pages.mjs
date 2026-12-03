// 静态 SEO 页生成器：把已公开的城市预览内容、审核通过的药膳记录与
// 已审核知识卡预渲染为无 JS 依赖的静态 HTML，并更新 sitemap。
//
// 数据门禁（与 AGENTS.md 一致）：
//   - 城市信息只来自 /town/public/city-assets 中 public_ready=true 的已发布资产
//   - 药膳记录仅收录 status=2（审核通过并公示）的记录
//   - 知识卡只发布具备来源、版本和完整人工签核记录的 API/本地卡片
//   - 英文 TCM 卡直读仓库内 clinic/backend/app/data/tcm_cards_en.json（与后端共享单一数据源）
//   - API 不可达时跳过城市页，绝不以未审核种子内容生成公开页面
//
// 用法：node scripts/generate-city-pages.mjs（在 vite build 之后运行，写入 dist/）
// 环境变量：
//   CITY_PAGES_API        构建时 API 基址，默认 http://127.0.0.1:8000/api
//   CITY_PAGES_SITE       站点源，默认 https://healgardens.com（canonical/OG/sitemap 用）
//   CITY_PAGES_REQUIRE_KNOWLEDGE=true 时，API 不可达或没有合格卡片会使构建失败
//   CF_WEB_ANALYTICS_TOKEN 可选；设置后向静态页与 dist/index.html 注入 Cloudflare Web Analytics
//   PLAUSIBLE_DOMAIN       可选；设置后注入自托管 Plausible 统计脚本（须与 Plausible 实例中登记的站点名一致）
//   PLAUSIBLE_SRC          可选；Plausible 脚本地址，默认 https://plausible.shipsolo.io/js/script.js
// Microsoft Clarity 项目 ID 是公开站点标识，不是密钥，因此写死而不是走环境变量。
// 小镇 SPA 外壳的标签在 ai-town/index.html；本脚本在构建末尾把同一段官方引导
// 写入 dist 里其余 HTML 的 <head>（about、safety、awards、知识卡、城市页等）。
// 只改 index.html 会漏掉 Vite 从 public/ 原样拷贝的静态页。

import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  assertKnowledgeRelease,
  fetchKnowledgeCardsWithCurl,
  isPublishableKnowledgeCard,
  mergePublishableKnowledgeCards,
} from './knowledge-card-policy.mjs';
import { staticKnowledgePageIds } from '../../deployment/static-knowledge-pages.mjs';

const API_BASE = (process.env.CITY_PAGES_API ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const REQUIRE_KNOWLEDGE = process.env.CITY_PAGES_REQUIRE_KNOWLEDGE === 'true';
const SIGNED_SNAPSHOT_RELEASE = process.env.CITY_PAGES_KNOWLEDGE_SOURCE === 'signed_snapshot';
// 英文 TCM 卡单一数据源：与后端共享 clinic/backend/app/data/tcm_cards_en.json，
// 构建期直读本地文件，不依赖 API（GitHub Actions runner 访问生产 API 曾整体 fetch failed）
const TCM_CARDS_JSON = path.resolve(process.cwd(), '../clinic/backend/app/data/tcm_cards_en.json');
const FOOD_MEDICINAL_CARDS_JSON = path.resolve(process.cwd(), '../clinic/backend/app/data/food_medicinal_cards.json');
const BUILTIN_KNOWLEDGE_CARDS_JSON = path.resolve(process.cwd(), '../clinic/backend/app/data/town_builtin_knowledge_cards.json');
const FOOD_MEDICINAL_VERIFICATION_JSON = path.resolve(process.cwd(), '../knowledge/catalog/food_medicinal_materials_106_verification.json');
const SITE = (process.env.CITY_PAGES_SITE ?? 'https://healgardens.com').replace(/\/$/, '');
const CF_BEACON_TOKEN = process.env.CF_WEB_ANALYTICS_TOKEN ?? '';
const PLAUSIBLE_DOMAIN = process.env.PLAUSIBLE_DOMAIN ?? '';
const PLAUSIBLE_SRC = (process.env.PLAUSIBLE_SRC ?? 'https://plausible.shipsolo.io/js/script.js').replace(/\/$/, '');
const CLARITY_PROJECT_ID = 'zl4ejbfzkp';
const DIST = path.resolve(process.cwd(), 'dist');
const DEFAULT_OG_IMAGE = '/town/assets/og/og-a-hero.jpg';
// 构建期写入 dist/index.html 的发布指纹（CI 里 GITHUB_SHA 自动存在）。
// deploy-production.yml 的「Verify public deployment」会要求线上 /town/ 带同一个值，
// 于是「切换被打断 / 回滚 / 边缘缓存吞掉新版本」都会变成红灯，而不是假绿。
// 本地构建没有 GITHUB_SHA，此时不写，线上校验也自动跳过这一条。
const BUILD_REVISION = (process.env.GITHUB_SHA ?? '').trim();

const CARD_TYPE_LABELS = {
  herb: '药材',
  processing: '炮制与储存',
  seasonal: '节气食养',
  compatibility: '配伍安全',
  classic: '经典阅读',
};

const TCM_TYPE_LABELS = {
  herb: 'Herb Study',
  processing: 'Herbal Craft',
  seasonal: 'Seasonal Food Culture',
  compatibility: 'Pairing Cautions',
  classic: 'Classical Reading',
};

const TCM_SAFETY_NOTICE = 'These English study cards adapt approved Chinese knowledge cards for cultural and educational purposes. They are not medical advice, diagnosis, or individualized medication guidance.';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
}

function analyticsSnippet() {
  let snippets = '';
  if (PLAUSIBLE_DOMAIN) {
    snippets += `  <script defer data-domain="${escapeHtml(PLAUSIBLE_DOMAIN)}" src="${escapeHtml(PLAUSIBLE_SRC)}"></script>\n`;
  }
  if (CF_BEACON_TOKEN) {
    snippets += `  <script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${CF_BEACON_TOKEN}"}'></script>\n`;
  }
  return snippets;
}

// Microsoft 官方引导脚本。URL 与项目 ID 在运行时拼接，源码里不会出现
// clarity.ms/tag/zl4ejbfzkp 这一整段。
function claritySnippet() {
  return `<script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "${CLARITY_PROJECT_ID}");
  </script>
`;
}

async function listHtmlFiles(dir) {
  const files = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listHtmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(full);
  }
  return files;
}

// 写入 dist 中每个 HTML 文档的 <head>。已含项目 ID 的页面（首页源码、
// public/knowledge 下必须与源文件逐字节一致的说明页）跳过，避免重复计数，
// 也不改写撤回发布会用 cmp 核对的静态说明页。
async function injectClarityTags() {
  const lockedIds = new Set(await staticKnowledgePageIds());
  const files = await listHtmlFiles(DIST);
  let injected = 0;
  for (const file of files) {
    const relative = path.relative(DIST, file).split(path.sep).join('/');
    const html = await readFile(file, 'utf8');
    if (!html.includes('</head>')) continue;
    const lockedMatch = /^knowledge\/([^/]+)\/index\.html$/.exec(relative);
    const locked = lockedMatch ? lockedIds.has(lockedMatch[1]) : false;
    if (locked && !html.includes(CLARITY_PROJECT_ID)) {
      throw new Error(`[static-pages] ${relative} 必须与 ai-town/public/knowledge 源文件逐字节一致，不能在构建期改写。请把 Clarity 标签写入该源文件的 <head>。`);
    }
    if (html.includes(CLARITY_PROJECT_ID)) continue;
    await writeFile(file, html.replace('</head>', `${claritySnippet()}</head>`), 'utf8');
    injected += 1;
  }
  console.log(`[static-pages] Microsoft Clarity（${CLARITY_PROJECT_ID}）已写入 ${injected} 个 HTML <head>`);
}

function ogImageTags(imageUrl, alt) {
  const absolute = imageUrl.startsWith('http') ? imageUrl : `${SITE}${imageUrl}`;
  // 站内 og:image 必须能在构建产物里找到。站点部署在 /town/ 前缀下（dist/ ⇄ /town/），
  // 漏掉前缀会静默产出 404 的分享图：社交平台只显示空白缩略图，构建却不报错。
  if (!imageUrl.startsWith('http')) {
    const distPath = path.join(DIST, imageUrl.replace(/^\/town\//, '/').replace(/^\//, ''));
    if (!existsSync(distPath)) {
      console.warn(`[static-pages] ⚠️ og:image 在构建产物中不存在：${imageUrl} → ${distPath}`);
    }
  }
  return `  <meta property="og:image" content="${escapeHtml(absolute)}" />\n  <meta property="og:image:alt" content="${escapeHtml(alt)}" />\n  <meta name="twitter:card" content="summary_large_image" />\n`;
}

// WebMCP（实验性浏览器 API）：页面加载即注册只读检索工具，不依赖 SPA 是否成功启动；
// 浏览器不支持时静默跳过，pagehide 时通过 AbortSignal 注销。
function webMcpSnippet() {
  return `  <script>
(function () {
  var mc = navigator.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return;
  var controller = new AbortController();
  window.addEventListener('pagehide', function () { controller.abort(); });
  var api = '/api';
  var notice = '仅用于文化学习，不构成诊断、处方或个体化用药建议。';
  mc.registerTool({
    name: 'search_knowledge_cards',
    description: '检索本草纲目数智中医已审核的经方知识卡，返回标题、摘要与来源；未命中返回空列表，不猜测。',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: '关键词，匹配标题或摘要' } }, required: ['query'] },
    execute: function (args) {
      var query = String((args && args.query) || '').trim().toLowerCase();
      return fetch(api + '/town/public/knowledge-cards').then(function (r) { return r.json(); }).then(function (payload) {
        var cards = ((payload && payload.data && payload.data.cards) || []).filter(function (c) {
          return !query || String(c.title || '').toLowerCase().indexOf(query) >= 0 || String(c.summary || '').toLowerCase().indexOf(query) >= 0;
        });
        return { count: cards.length, cards: cards, notice: notice };
      });
    },
    signal: controller.signal
  });
  mc.registerTool({
    name: 'open_city_guide',
    description: '打开城市的药膳文化导览页；不传参数时返回可选城市列表。',
    inputSchema: { type: 'object', properties: { city_id: { type: 'string', description: '城市标识（如 nanning）或城市名' } } },
    execute: function (args) {
      var cityId = String((args && args.city_id) || '').trim();
      return fetch(api + '/town/public/city-assets').then(function (r) { return r.json(); }).then(function (payload) {
        var items = ((payload && payload.data && payload.data.items) || []).filter(function (item) { return item.public_ready === true; });
        if (!cityId) return { cities: items.map(function (i) { return { city_id: i.city_id, hometown: i.hometown, province: i.province }; }) };
        var hit = items.find(function (i) { return i.city_id === cityId || String(i.hometown || '').indexOf(cityId) >= 0; });
        if (!hit) return { error: '未找到城市：' + cityId };
        window.location.assign('/town/city/' + hit.city_id + '/');
        return { navigating: true, city: hit.hometown, notice: notice };
      });
    },
    signal: controller.signal
  });
})();
  </script>\n`;
}

function sharedStyles() {
  return `  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif; color: #17241d; background: #f6f1e4; line-height: 1.75; }
    main { max-width: 860px; margin: 0 auto; padding: 32px 20px 56px; }
    .kicker { font-size: 13px; letter-spacing: .18em; color: #3f6f4f; font-weight: 700; }
    h1 { font-size: 30px; margin: 6px 0 4px; }
    .sub { color: #5b6a5e; font-size: 14px; margin: 0 0 20px; }
    .hero { width: 100%; max-width: 608px; display: block; border: 3px solid #17241d; border-radius: 10px; image-rendering: pixelated; background: #e8e0cc; }
    h2 { font-size: 20px; margin: 34px 0 10px; border-left: 5px solid #3f6f4f; padding-left: 10px; }
    ul.landmarks { columns: 2; padding-left: 20px; margin: 0; }
    ul.landmarks li { margin: 4px 0; }
    .dish, .card-box { background: #fffdf6; border: 2px solid #d9cfb4; border-radius: 10px; padding: 14px 18px; margin: 14px 0; }
    .dish h3, .card-box h3 { margin: 0 0 6px; font-size: 18px; }
    .story { margin: 0 0 8px; color: #33402f; }
    .tags { margin: 0 0 8px; }
    .tag { display: inline-block; background: #e7ede2; border: 1px solid #b9c8ae; border-radius: 999px; padding: 1px 10px; margin: 2px 4px 2px 0; font-size: 13px; }
    .dish footer { font-size: 13px; color: #6a736b; display: flex; gap: 14px; }
    .season { color: #8b5d47; font-weight: 600; }
    .notice { font-size: 12px; color: #7a7466; border-top: 1px dashed #d9cfb4; margin: 10px 0 0; padding-top: 8px; }
    .meta { font-size: 13px; color: #6a736b; }
    .card-box h2 { border: 0; padding: 0; margin: 22px 0 8px; font-size: 18px; }
    .learning-section { background: #fffdf6; border: 1px solid #e2d8c0; border-radius: 9px; padding: 14px 16px; margin: 12px 0; }
    .learning-section h3 { margin: 0 0 5px; font-size: 17px; color: #244b35; }
    .learning-section p { margin: 0; color: #33402f; }
    .action-note { background: #f0ead9; border-left: 4px solid #8b5d47; border-radius: 6px; padding: 10px 12px; color: #514936; font-size: 14px; }
    .empty { background: #efe9da; border-radius: 8px; padding: 14px 18px; color: #55503f; }
    nav.cities { margin: 26px 0 0; font-size: 15px; }
    nav.cities a { margin-right: 14px; color: #2c5a3f; }
    footer.governance { margin-top: 40px; border-top: 2px solid #d9cfb4; padding-top: 14px; font-size: 12.5px; color: #7a7466; }
    a { color: #2c5a3f; }
  </style>`;
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return payload?.data ?? payload;
  } finally {
    clearTimeout(timer);
  }
}

async function loadCities() {
  try {
    const data = await fetchJson(`${API_BASE}/town/public/city-assets`);
    const items = (data?.items ?? []).filter((item) => item.public_ready === true).map((item) => ({
      city_id: item.city_id,
      hometown: item.hometown,
      province: item.province,
      name_en: item.name_en,
      description: item.description,
      map_image: item.map_image,
      features: Array.isArray(item.features) ? item.features : [],
    })).filter((city) => city.city_id && city.hometown && city.description);
    if (items.length) return { cities: items, source: 'api' };
    return { cities: [], source: 'api' };
  } catch (error) {
    console.warn(`[static-pages] 城市资产接口不可用（${error.message}），跳过城市页生成`);
    return { cities: [], source: 'unavailable' };
  }
}

async function loadKnowledge() {
  async function addCatalogAliases(cards) {
    try {
      const verification = JSON.parse(await readFile(FOOD_MEDICINAL_VERIFICATION_JSON, 'utf8'));
      const aliasesByName = new Map((verification.records ?? []).map((record) => [record.name, record.query_names ?? []]));
      return cards.map((card) => {
        const officialTitle = card.official_entry?.title;
        const aliases = officialTitle ? aliasesByName.get(officialTitle) ?? [] : [];
        return aliases.length ? { ...card, keywords: [...new Set([...(card.keywords ?? []), ...aliases])] } : card;
      });
    } catch (error) {
      console.warn(`[static-pages] 目录别名不可读（${error.message}），继续使用卡片原有关键词`);
      return cards;
    }
  }
  const loadLocalApprovedCards = async () => {
    try {
      const [foodPayload, builtinPayload] = await Promise.all([
        readFile(FOOD_MEDICINAL_CARDS_JSON, 'utf8').then(JSON.parse),
        readFile(BUILTIN_KNOWLEDGE_CARDS_JSON, 'utf8').then(JSON.parse),
      ]);
      const cards = mergePublishableKnowledgeCards([], [
        ...(builtinPayload?.cards ?? []),
        ...(foodPayload?.cards ?? []),
      ]);
      console.info(`[static-pages] 本地签核快照：${cards.length} 张可发布卡片`);
      return addCatalogAliases(cards);
    } catch (localError) {
      console.warn(`[static-pages] 本地签核快照不可用（${localError.message}）`);
      if (REQUIRE_KNOWLEDGE) throw new Error('生产构建无法读取本地签核快照', { cause: localError });
      return addCatalogAliases([]);
    }
  };

  let apiCards = [];
  let apiReachable = false;
  try {
    apiCards = await fetchKnowledgeCardsWithCurl(`${API_BASE}/town/public/knowledge-cards`);
    apiReachable = true;
  } catch (error) {
    console.warn(`[static-pages] 知识卡 API 不可达或响应无效（${API_BASE}：${error.message}）`);
    if (REQUIRE_KNOWLEDGE) assertKnowledgeRelease({ apiReachable: false, cards: [], required: true });
  }

  const localCards = await loadLocalApprovedCards();
  // Production builds use the just-exported human review snapshot for food cards.
  // The live API may still contain an older batch until the backend is deployed.
  const currentApiCards = SIGNED_SNAPSHOT_RELEASE
    ? apiCards.filter((card) => !String(card.id).startsWith('food-medicinal-'))
    : apiCards;
  const cards = mergePublishableKnowledgeCards(currentApiCards, localCards);
  const apiApprovedCount = apiCards.filter(isPublishableKnowledgeCard).length;
  console.info(`[static-pages] 知识卡来源：API ${apiApprovedCount}/${apiCards.length} 张合格；本地签核快照 ${localCards.length} 张；合并后 ${cards.length} 张`);
  assertKnowledgeRelease({ apiReachable, cards, required: REQUIRE_KNOWLEDGE });
  return addCatalogAliases(cards);
}

// 英文 TCM 科普卡：直读仓库内单一数据源 JSON（与后端共享），构建不依赖 API。
// 门禁：数据文件 status != approved（如 pending_review）时一律不生成公开静态页，
// 与 knowledge/manifests/sources.json 中 src-tcm-cards-en-v1 的审核状态对齐。
async function loadTcmCards() {
  try {
    const payload = JSON.parse(await readFile(TCM_CARDS_JSON, 'utf8'));
    if (payload?.status !== 'approved') {
      console.warn(`[static-pages] TCM 卡数据源状态为 ${payload?.status ?? '未知'}（src-tcm-cards-en-v1 待审），跳过英文 TCM 页`);
      return [];
    }
    const cards = (payload?.cards ?? []).filter((card) => card?.id && card?.base_id && card?.title && card?.summary && Array.isArray(card.sections) && card.sections.length);
    return cards;
  } catch (error) {
    console.warn(`[static-pages] TCM 卡数据文件不可读（${error.message}），跳过英文 TCM 页`);
    return [];
  }
}

async function loadPublishedMemories(hometown) {
  try {
    const data = await fetchJson(`${API_BASE}/town/food-memories/published?hometown=${encodeURIComponent(hometown)}&limit=24`);
    return data?.items ?? [];
  } catch (error) {
    console.warn(`[static-pages] ${hometown} 公开药膳获取失败：${error.message}`);
    return [];
  }
}

function memoryCard(item) {
  const ingredients = (item.ingredients ?? []).slice(0, 8)
    .map((name) => `<span class="tag">${escapeHtml(name)}</span>`).join('');
  return `      <article class="dish">
        <h3>${escapeHtml(item.title)}</h3>
        ${item.story ? `<p class="story">${escapeHtml(item.story)}</p>` : ''}
        ${ingredients ? `<p class="tags">${ingredients}</p>` : ''}
        <footer>
          ${item.season_term ? `<span class="season">${escapeHtml(item.season_term)}</span>` : ''}
          <time>${escapeHtml(formatDate(item.published_at))}</time>
        </footer>
        ${item.safety_notice ? `<p class="notice">${escapeHtml(item.safety_notice)}</p>` : ''}
      </article>`;
}

function renderCityMarkdown(city, memories, allCities, knowledgeCards) {
  const lines = [];
  lines.push(`# ${city.hometown}药膳与文化漫游`, '');
  lines.push(`${city.province} · ${city.name_en || city.city_id} · [返回药膳小镇](/town/)`, '');
  lines.push('## 城市与本草', '', city.description, '');
  lines.push('## 地图地标', ...city.features.map((f) => `- ${f}`), '');
  lines.push('## 公开的家乡药膳记录', '');
  if (memories.length) {
    for (const item of memories) {
      lines.push(`### ${item.title}`);
      const meta = [item.season_term, formatDate(item.published_at)].filter(Boolean).join(' · ');
      if (meta) lines.push(`*${meta}*`, '');
      if (item.story) lines.push(item.story, '');
      if ((item.ingredients ?? []).length) lines.push(`食材：${item.ingredients.slice(0, 8).join('、')}`, '');
    }
  } else {
    lines.push(`暂无已公开的${city.hometown}药膳记录。`, '');
  }
  const knowledgeLinks = knowledgeCards.slice(0, 6).map((c) => `- [${c.title}](/town/knowledge/${c.id}/)`);
  if (knowledgeLinks.length) lines.push('## 相关学习卡', ...knowledgeLinks, '');
  lines.push('## 其他城市', ...allCities.filter((c) => c.city_id !== city.city_id).map((c) => `- [${c.hometown}](/town/city/${c.city_id}/)`), '');
  lines.push('---', '城市介绍为内容结构预览，事实核对与版权审核仍在进行中；药膳记录仅作饮食与地方文化分享，不构成诊断、处方或治疗建议。', '');
  return lines.join('\n');
}

function renderKnowledgeMarkdown(card, allCards) {
  const typeLabel = CARD_TYPE_LABELS[card.type] ?? '学习卡';
  const lines = [];
  lines.push(`# ${card.title}`, '');
  lines.push(`${typeLabel} · [返回药膳小镇](/town/)`, '');
  lines.push(String(card.summary), '');
  if (Array.isArray(card.sections) && card.sections.length) {
    lines.push('## 这张卡能帮你做什么', '');
    for (const section of card.sections) {
      lines.push(`### ${section.heading}`, '', section.body, '');
    }
  }
  if (card.source) lines.push(`来源：${card.source}`, '');
  lines.push(`审核人：${card.reviewed_by} · 审核时间：${card.reviewed_at} · 版本：${card.version ?? 1}`, '');
  if (card.official_entry?.url) lines.push(`官方药典词条：[国家药典委员会](${card.official_entry.url})`, '');
  const others = allCards.filter((c) => c.id !== card.id).map((c) => `- [${c.title}](/town/knowledge/${c.id}/)`);
  if (others.length) lines.push('## 其他学习卡', ...others, '');
  lines.push('---', '知识卡来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。', '');
  return lines.join('\n');
}

function renderKnowledgeHubPage(cards) {
  const cardHtml = cards.map((card) => {
    const typeLabel = CARD_TYPE_LABELS[card.type] ?? '学习卡';
    const searchText = [card.title, card.summary, card.source, ...(card.keywords ?? [])].join(' ');
    return `<a class="knowledge-hub-card" href="/town/knowledge/${escapeHtml(card.id)}/" data-type="${escapeHtml(card.type)}" data-search="${escapeHtml(searchText)}"><span class="tag">${escapeHtml(typeLabel)}</span><h2>${escapeHtml(card.title)}</h2><p>${escapeHtml(card.summary)}</p><small>点击阅读全文 · 来源：${escapeHtml(card.source ?? '已审核内容')}</small></a>`;
  }).join('\n');
  const hubStyles = `<style>
    .knowledge-hub-toolbar { margin: 24px 0 30px; padding: 18px; border: 1px solid #d9cfb4; border-radius: 14px; background: #fffdf5; }
    .knowledge-hub-search { width: 100%; box-sizing: border-box; padding: 13px 15px; border: 1px solid #c9bea3; border-radius: 9px; font: inherit; background: #faf7ee; }
    .knowledge-hub-filters { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .knowledge-hub-filter { border: 1px solid #c9bea3; border-radius: 999px; padding: 7px 12px; color: #365d4d; background: #fffdf5; cursor: pointer; }
    .knowledge-hub-filter.is-active { color: #fffdf5; background: #23674d; border-color: #23674d; }
    .knowledge-hub-count { display: block; margin-top: 13px; color: #6f776d; font-size: 14px; }
    .knowledge-hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 16px; }
    .knowledge-hub-card { display: block; padding: 20px; color: #20372e; text-decoration: none; border: 1px solid #ded5c2; border-radius: 14px; background: #fffdf5; box-shadow: 0 5px 16px rgba(56,66,51,.06); }
    .knowledge-hub-card:hover, .knowledge-hub-card:focus-visible { border-color: #23674d; transform: translateY(-2px); outline: none; }
    .knowledge-hub-card h2 { margin: 13px 0 9px; font-size: 19px; line-height: 1.45; }
    .knowledge-hub-card p { margin: 0 0 16px; color: #5f6b60; line-height: 1.7; }
    .knowledge-hub-card small { color: #788276; line-height: 1.5; }
    .knowledge-hub-empty { display: none; padding: 28px; text-align: center; color: #6f776d; border: 1px dashed #c9bea3; border-radius: 14px; }
    @media (max-width: 620px) { .knowledge-hub-grid { grid-template-columns: 1fr; } }
  </style>`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>知识卡检索 - 本草纲目数智中医</title>
  <meta name="description" content="浏览并搜索本草纲目数智中医已审核的知识卡。" />
  <link rel="canonical" href="${SITE}/town/knowledge/" />
${sharedStyles()}
${hubStyles}
</head>
<body>
  <main>
    <p class="kicker">HERBAL TOWN · KNOWLEDGE LIBRARY</p>
    <h1>知识卡库</h1>
    <p class="sub">已批准公开阅读 ${cards.length} 张；食药物质目录共 106 条，其中 21 条仍在复核，不进入公开正文。</p>
    <div class="knowledge-hub-toolbar">
      <label for="knowledge-search">查找知识卡</label>
      <input id="knowledge-search" class="knowledge-hub-search" type="search" placeholder="搜索药材名、别名、炮制、储存、节气……" />
      <div class="knowledge-hub-filters" role="group" aria-label="知识卡分类">
        <button class="knowledge-hub-filter is-active" type="button" data-filter="all">全部</button>
        <button class="knowledge-hub-filter" type="button" data-filter="herb">药材</button>
        <button class="knowledge-hub-filter" type="button" data-filter="processing">炮制与储存</button>
        <button class="knowledge-hub-filter" type="button" data-filter="seasonal-food">节气食养</button>
        <button class="knowledge-hub-filter" type="button" data-filter="compatibility">配伍安全</button>
        <button class="knowledge-hub-filter" type="button" data-filter="classic">经典阅读</button>
      </div>
      <span id="knowledge-count" class="knowledge-hub-count">显示 ${cards.length} 张</span>
    </div>
    <div id="knowledge-grid" class="knowledge-hub-grid">${cardHtml}</div>
    <p id="knowledge-empty" class="knowledge-hub-empty">没有找到公开知识卡。请核对目录名称、尝试已登记别名，或清空搜索查看全部。</p>
    <nav class="cities"><a href="/town/">返回药膳小镇</a></nav>
    <footer class="governance"><p>知识卡仅用于中医理论与食养文化学习，不构成诊断、处方或个体化用药建议。</p></footer>
  </main>
  <script>
    (function () {
      var input = document.getElementById('knowledge-search');
      var filters = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
      var cards = Array.prototype.slice.call(document.querySelectorAll('.knowledge-hub-card'));
      var count = document.getElementById('knowledge-count');
      var empty = document.getElementById('knowledge-empty');
      var active = 'all';
      function normalizeSearch(value) { return String(value || '').toLowerCase().replace(/[\\s\\u3000·、，。；：:（）()\\[\\]【】/_-]/g, ''); }
      function update() {
        var query = normalizeSearch(input.value);
        var visible = cards.filter(function (card) {
          return (active === 'all' || card.getAttribute('data-type') === active) && (!query || normalizeSearch(card.getAttribute('data-search')).indexOf(query) >= 0);
        });
        cards.forEach(function (card) { card.style.display = visible.indexOf(card) >= 0 ? 'block' : 'none'; });
        count.textContent = '显示 ' + visible.length + ' 张';
        empty.style.display = visible.length ? 'none' : 'block';
      }
      input.addEventListener('input', update);
      filters.forEach(function (filter) { filter.addEventListener('click', function () { active = filter.getAttribute('data-filter'); filters.forEach(function (item) { item.classList.toggle('is-active', item === filter); }); update(); }); });
    }());
  </script>
${analyticsSnippet()}</body>
</html>
`;
}

function renderKnowledgeHubMarkdown(cards) {
  const lines = ['# 本草纲目数智中医知识卡库', '', `当前公开阅读 ${cards.length} 张；食药物质目录共 106 条，其中 21 条仍在复核，不进入公开正文。`, '', '## 查阅方式', '', '网页端打开本页后，可按药材、炮制与储存、节气食养、配伍安全、经典阅读筛选，也可以搜索卡片名称、别名和正文。', '', '## 已审核知识卡', ...cards.map((card) => `- [${card.title}](/town/knowledge/${card.id}/) — ${String(card.summary).slice(0, 80)}`), '', '---', '知识卡仅用于中医理论与食养文化学习，不构成诊断、处方或个体化用药建议。', ''];
  return lines.join('\n');
}

function renderIndexMarkdown(cities, knowledgeCards, tcmCards) {
  // 除动态数据外，必须包含与首页静态兜底（townHomeFallbackHtml）、/llms.txt 一致的
  // 静态核心事实：项目定义、核心页面导航、获奖指向、内容边界 —— 否则不执行脚本的
  // 检索方拿到的只有两个标题。
  // ⚠️ 结构约束：`## 知识卡` 小节会被 deployment/withdraw-unapproved-knowledge-pages.mjs
  // 用正则整段替换（匹配到下一个 `## ` 为止），因此它后面必须仍有 `## ` 小节。
  const lines = [];
  lines.push('# 本草纲目数智中医（HealGardens）· 药膳小镇', '');
  lines.push('以《本草纲目》药膳文化为主题的学习型像素小镇：实时小镇漫游、城市药膳与文化导览、经方知识卡与节气食养观察。本页为 Agent 提供的 Markdown 视图（Accept: text/markdown 协商）。', '');
  lines.push('## 这是什么', '',
    '本草纲目数智中医（英文名 HealGardens，产品模块名「药膳小镇」）是一个以中医文化学习为目的的 AI + 互动产品：在可漫游的像素小镇中阅读本草、炮制、节气食养、配伍安全与经典阅读类知识。公开知识卡须标注来源与版本，仅通过人工审核的内容进入公开检索与小镇问答范围。', '');
  lines.push('## 从哪里开始', '',
    '- [关于本项目](/town/about/)：定位、内容范围与不做什么',
    '- [创始人手记](/town/founder/)：项目缘起与主理人',
    '- [实体确认与消歧](/town/entity/)：本项目与同名、近名主体的区别',
    '- [知识卡库](/town/knowledge/)：公开知识卡与来源标注方式',
    '- [知识卡阅读方法](/town/knowledge/method/)',
    '- [内容与安全边界](/town/safety/)',
    '- [对比与差异](/town/compare/)',
    '- [获奖与资质](/town/awards/)：4 项获奖与核验入口',
    '- [获奖公示](/town/awards/notice/)：获奖事实的单一引用页',
    '- [像素小镇地图](/town/canvas-town/)', '');
  lines.push('## 获奖', '',
    '项目获 4 项公开赛事奖项：CICAS 通用人工智能场景赛（个人开发组）、AI Agent 全球专项赛（最佳国学传承奖，特别奖）、首届（中国·南宁）人工智能应用创新创业邀请赛（AI+医疗健康赛道）、第六届亚洲游戏化研究与发展大会 GCA（游戏化文化体验赛道）。逐项全称、等级与可核验入口见[获奖公示](/town/awards/notice/)。', '');
  lines.push('## 内容边界', '',
    '本站内容仅用于中医理论与食养文化学习，不构成诊断、处方或个体化用药建议；药膳内容为饮食文化记录，不提供疗效保证。', '');
  lines.push('## 城市导览', ...(cities.length
    ? cities.map((c) => `- [${c.hometown}（${c.province}）](/town/city/${c.city_id}/) — ${String(c.description).slice(0, 60)}`)
    : ['（当前没有已发布的城市导览页。）']), '');
  lines.push('## 知识卡', ...(knowledgeCards.length
    ? knowledgeCards.map((c) => `- [${c.title}](/town/knowledge/${c.id}/) — ${String(c.summary).slice(0, 60)}`)
    : ['当前没有完成审核的公开知识卡。']), '');
  if (tcmCards.length) {
    lines.push('## TCM Study Cards (English)', ...tcmCards.map((c) => `- [${c.title}](/tcm/${c.id}/) — ${String(c.summary).slice(0, 60)}`), '');
  }
  lines.push('## 机器可读资源', '',
    '- 站点说明（LLM 入口）：[/llms.txt](/llms.txt)',
    '- 站点地图：[/sitemap.xml](/sitemap.xml)',
    '- API 目录：[/.well-known/api-catalog](/.well-known/api-catalog)（RFC 9727）',
    '- OpenAPI 规范：[/api/openapi.json](/api/openapi.json)',
    '- 认证说明：[/auth.md](/auth.md)',
    '- 健康状态：[/health](/health)', '');
  lines.push('---', '交互式小镇需要浏览器（WebGL/WebSocket）；无脚本环境可阅读以上静态页面与 /llms.txt。内容仅用于文化学习，不构成诊断、处方或个体化用药建议。', '');
  return lines.join('\n');
}

function renderCityPage(city, memories, allCities, knowledgeCards) {
  const canonical = `${SITE}/town/city/${city.city_id}/`;
  const description = `${city.hometown}的药膳与文化漫步：${city.description}`.slice(0, 150);
  const otherLinks = allCities.filter((c) => c.city_id !== city.city_id)
    .map((c) => `<a href="/town/city/${c.city_id}/">${escapeHtml(c.hometown)}</a>`).join('');
  const knowledgeLinks = knowledgeCards.slice(0, 6)
    .map((c) => `<a href="/town/knowledge/${escapeHtml(c.id)}/">${escapeHtml(c.title)}</a>`).join('');
  const landmarks = city.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('');
  const memoryHtml = memories.length
    ? memories.map(memoryCard).join('\n')
    : `      <p class="empty">暂无已公开的${escapeHtml(city.hometown)}药膳记录。你可以在<a href="/town/">小镇首页</a>登记一道家乡药膳，经人工审核后会出现在这里。</p>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${city.hometown}药膳与文化漫游`,
    description,
    inLanguage: 'zh-CN',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: '本草纲目数智中医', url: `${SITE}/town/` },
  };
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(city.hometown)}药膳与文化漫游 - 本草纲目数智中医</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="zh_CN" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="本草纲目数智中医" />
  <meta property="og:title" content="${escapeHtml(city.hometown)}药膳与文化漫游" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(city.map_image || DEFAULT_OG_IMAGE, `${city.hometown}城市地图`)}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">HERBAL TOWN · CITY GUIDE</p>
    <h1>${escapeHtml(city.hometown)}药膳与文化漫游</h1>
    <p class="sub">${escapeHtml(city.province)} · ${escapeHtml(city.name_en || city.city_id)} · <a href="/town/">返回药膳小镇</a></p>
    ${city.map_image ? `<img class="hero" src="${escapeHtml(city.map_image)}" width="608" height="416" alt="${escapeHtml(city.hometown)}城市地图" />` : ''}
    <h2>城市与本草</h2>
    <p>${escapeHtml(city.description)}</p>
    <h2>地图地标</h2>
    <ul class="landmarks">${landmarks}</ul>
    <h2>公开的家乡药膳记录</h2>
${memoryHtml}
    ${knowledgeLinks ? `<h2>相关学习卡</h2>\n    <nav class="cities">${knowledgeLinks}</nav>` : ''}
    <nav class="cities">
      <strong>其他城市：</strong>${otherLinks}
    </nav>
    <footer class="governance">
      <p>本页只收录已完成来源、事实、版权、去水印与运营审核的城市内容；地图为艺术化学习场景，不用于真实导航。</p>
      <p>药膳记录均由用户登记并经人工审核后公开，仅作饮食与地方文化分享，不构成诊断、处方或治疗建议。</p>
    </footer>
  </main>
${analyticsSnippet()}</body>
</html>
`;
}

function renderKnowledgePage(card, allCards) {
  const canonical = `${SITE}/town/knowledge/${card.id}/`;
  const typeLabel = CARD_TYPE_LABELS[card.type] ?? '学习卡';
  const description = String(card.summary).slice(0, 150);
  const otherCards = allCards.filter((c) => c.id !== card.id)
    .map((c) => `<a href="/town/knowledge/${escapeHtml(c.id)}/">${escapeHtml(c.title)}</a>`).join('');
  const scopes = (card.scopes ?? []).map((s) => `<span class="tag">${escapeHtml(CARD_TYPE_LABELS[s] ?? s)}</span>`).join('');
  const reviewedAt = formatDate(card.reviewed_at) || card.reviewed_at;
  const sections = Array.isArray(card.sections) ? card.sections.filter((section) => section?.heading && section?.body) : [];
  const sectionHtml = sections.map((section) => `<section class="learning-section"><h3>${escapeHtml(section.heading)}</h3><p>${escapeHtml(section.body)}</p></section>`).join('');
  const officialLink = card.official_entry?.url ? ` · <a href="${escapeHtml(card.official_entry.url)}" target="_blank" rel="noopener">查看国家药典委员会词条</a>` : '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: card.title,
    description,
    inLanguage: 'zh-CN',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: '本草纲目数智中医', url: `${SITE}/town/` },
  };
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(card.title)} - 本草纲目数智中医</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="zh_CN" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="本草纲目数智中医" />
  <meta property="og:title" content="${escapeHtml(card.title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(DEFAULT_OG_IMAGE, '本草纲目数智中医')}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">HERBAL TOWN · KNOWLEDGE CARD</p>
    <h1>${escapeHtml(card.title)}</h1>
    <p class="sub"><span class="tag">${escapeHtml(typeLabel)}</span> 来源：${escapeHtml(card.source ?? '已审核内容')}${officialLink} · <a href="/town/">返回药膳小镇</a></p>
    <article class="card-box">
      <h2>先看结论</h2>
      <p class="story">${escapeHtml(card.summary)}</p>
      ${scopes ? `<p class="tags">${scopes}</p>` : ''}
      ${sectionHtml ? `<h2>你可以直接拿它做什么</h2>${sectionHtml}` : ''}
      <p class="action-note">遇到来源不明、状态异常或涉及个人健康的问题，先停止自行判断；本卡只提供可追溯的文化学习信息。</p>
      <p class="meta">状态：已审核 · 审核人：${escapeHtml(card.reviewed_by)} · 审核时间：${escapeHtml(reviewedAt)} · 版本：${escapeHtml(card.version ?? 1)} · 可在小镇中向对应 NPC 求解与复习。</p>
    </article>
    ${otherCards ? `<h2>更多学习卡</h2>\n    <nav class="cities">${otherCards}</nav>` : ''}
    <footer class="governance">
      <p>知识卡内容仅用于中医理论与食养文化学习，不构成诊断、处方或个体化用药建议；健康问题请前往经方医馆。</p>
    </footer>
  </main>
${analyticsSnippet()}</body>
</html>
`;
}

function renderTcmCardPage(card, allCards) {
  const canonical = `${SITE}/tcm/${card.id}/`;
  const typeLabel = TCM_TYPE_LABELS[card.type] ?? 'Study Card';
  const description = String(card.summary).slice(0, 155);
  const sections = card.sections.map((s) => `    <h2>${escapeHtml(s.heading)}</h2>\n    <p>${escapeHtml(s.body)}</p>`).join('\n');
  const otherCards = allCards.filter((c) => c.id !== card.id)
    .map((c) => `<a href="/tcm/${escapeHtml(c.id)}/">${escapeHtml(c.title)}</a>`).join('');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: card.title,
    description,
    inLanguage: 'en',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: 'Heal Gardens TCM Study Cards', url: `${SITE}/tcm/` },
  };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(card.title)} - TCM Study Cards</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="TCM Study Cards" />
  <meta property="og:title" content="${escapeHtml(card.title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(DEFAULT_OG_IMAGE, 'TCM Study Cards')}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">TCM STUDY CARDS · ${escapeHtml(typeLabel.toUpperCase())}</p>
    <h1>${escapeHtml(card.title)}</h1>
    <p class="sub"><span class="tag">${escapeHtml(typeLabel)}</span> Source: ${escapeHtml(card.source ?? 'approved knowledge card')} · <a href="/tcm/">All TCM study cards</a> · <a href="/town/knowledge/${escapeHtml(card.base_id)}/">中文版知识卡</a></p>
    <article class="card-box">
      <p class="story">${escapeHtml(card.summary)}</p>
    </article>
${sections}
    ${otherCards ? `<h2>More Study Cards</h2>\n    <nav class="cities">${otherCards}</nav>` : ''}
    <nav class="cities">
      <strong>Explore:</strong><a href="/tcm/">TCM Study Cards</a><a href="/town/">Herbal Town (中文)</a>
    </nav>
    <footer class="governance">
      <p>${escapeHtml(TCM_SAFETY_NOTICE)}</p>
    </footer>
  </main>
${analyticsSnippet()}</body>
</html>
`;
}

function renderTcmCardMarkdown(card, allCards) {
  const lines = [];
  lines.push(`# ${card.title}`, '');
  lines.push(`${TCM_TYPE_LABELS[card.type] ?? 'Study Card'} · [All TCM study cards](/tcm/) · [中文版知识卡](/town/knowledge/${card.base_id}/)`, '');
  lines.push(String(card.summary), '');
  if (card.source) lines.push(`Source: ${card.source}`, '');
  for (const section of card.sections) {
    lines.push(`## ${section.heading}`, '', section.body, '');
  }
  const others = allCards.filter((c) => c.id !== card.id).map((c) => `- [${c.title}](/tcm/${c.id}/)`);
  if (others.length) lines.push('## More Study Cards', ...others, '');
  lines.push('---', TCM_SAFETY_NOTICE, '');
  return lines.join('\n');
}

function renderTcmHubPage(cards) {
  const canonical = `${SITE}/tcm/`;
  const description = 'English-language study cards on traditional Chinese herbal culture: cinnamon twig, ginger processing, seasonal eating, classic pairing cautions and how to read a classical formula text.';
  const list = cards.map((c) => `      <article class="card-box">
        <h3><a href="/tcm/${escapeHtml(c.id)}/">${escapeHtml(c.title)}</a></h3>
        <p class="story">${escapeHtml(c.summary)}</p>
        <p class="tags"><span class="tag">${escapeHtml(TCM_TYPE_LABELS[c.type] ?? 'Study Card')}</span></p>
      </article>`).join('\n');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'TCM Study Cards — Traditional Chinese Herbal Culture in English',
    description,
    inLanguage: 'en',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: 'Heal Gardens', url: SITE },
  };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TCM Study Cards — Traditional Chinese Herbal Culture in English</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="TCM Study Cards" />
  <meta property="og:title" content="TCM Study Cards — Traditional Chinese Herbal Culture in English" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(DEFAULT_OG_IMAGE, 'TCM Study Cards')}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">HEAL GARDENS · TCM STUDY CARDS</p>
    <h1>Traditional Chinese Herbal Culture, in English</h1>
    <p class="sub">Cultural study cards adapted from approved Chinese knowledge cards · <a href="/town/">本草纲目数智中医（中文）</a></p>
    <article class="card-box">
      <p class="story">These cards introduce the culture of Chinese herbalism — the craft of processing herbs, the calendar of seasonal eating, the caution lists of classical pairing, and how practitioners learn to read formula texts. They are cultural and educational material, prepared for curious readers worldwide.</p>
    </article>
    <h2>Study Cards</h2>
${list}
    <footer class="governance">
      <p>${escapeHtml(TCM_SAFETY_NOTICE)}</p>
    </footer>
  </main>
${analyticsSnippet()}</body>
</html>
`;
}

function renderTcmHubMarkdown(cards) {
  const lines = [];
  lines.push('# TCM Study Cards — Traditional Chinese Herbal Culture in English', '');
  lines.push('Cultural study cards adapted from approved Chinese knowledge cards. Markdown view for agents (Accept: text/markdown).', '');
  lines.push('## Study Cards', ...cards.map((c) => `- [${c.title}](/tcm/${c.id}/) — ${String(c.summary).slice(0, 80)}`), '');
  lines.push('---', TCM_SAFETY_NOTICE, '');
  return lines.join('\n');
}

function renderSitemap(cities, cards, tcmCards) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/town/`, priority: '1.0' },
    { loc: `${SITE}/town/entity/`, priority: '0.9' },
    { loc: `${SITE}/town/knowledge/`, priority: '0.9' },
    ...(tcmCards.length ? [{ loc: `${SITE}/tcm/`, priority: '0.9' }] : []),
    { loc: `${SITE}/town/knowledge/method/`, priority: '0.7' },
    { loc: `${SITE}/town/safety/`, priority: '0.7' },
    { loc: `${SITE}/town/compare/`, priority: '0.7' },
    { loc: `${SITE}/town/about/`, priority: '0.6' },
    { loc: `${SITE}/town/founder/`, priority: '0.6' },
    { loc: `${SITE}/town/awards/`, priority: '0.5' },
    { loc: `${SITE}/town/awards/notice/`, priority: '0.7' },
    { loc: `${SITE}/town/canvas-town/`, priority: '0.6' },
    { loc: `${SITE}/town/canvas-town/guangxi/`, priority: '0.7' },
    ...cities.map((city) => ({ loc: `${SITE}/town/city/${city.city_id}/`, priority: '0.8' })),
    ...cards.map((card) => ({ loc: `${SITE}/town/knowledge/${card.id}/`, priority: '0.7' })),
    ...tcmCards.map((card) => ({ loc: `${SITE}/tcm/${card.id}/`, priority: '0.8' })),
  ];
  const body = urls.map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

// 首页（/town/）的构建产物是一个空的 React 外壳：不执行 JS 的 AI 爬虫在 <body> 里
// 读不到一个字，也看不到任何外链 —— 四站实体网络在首页断了一根线（另外三站都向本站
// 单向输出了链接，本站却没有任何回链）。这里把一段静态正文与互链预渲染进 <div id="root">：
//   - 不跑 JS 的爬虫 → 直接读到正文、站内导航与三个姊妹站的外链
//   - 真人访问 → React 18 的 createRoot() 在首次提交时会清空容器（已实测），
//     静态内容被应用整体替换，不会重复展示，也不会残留样式
// 只注入 dist/index.html（本脚本只在 `npm run build` 里跑）；deployment/sync-cloud-hosting.sh
// 用裸 `vite build` 并把 dist/index.html 复制成 13 个路由副本，那条链路不经过这里，
// 因此不会把首页正文串到云托管的 /knowledge/ 等路由上。
const ROOT_ANCHOR_RE = /<div id="root">\s*<\/div>/;

const TOWN_SIBLING_SITES = [
  { href: 'https://tanlulu.com/', label: '谭璐璐 · AI 应用开发与企业数字化服务', domain: 'tanlulu.com' },
  { href: 'https://moonai-geo.com/', label: 'MoonAI GEO · 跨境出海 GEO 优化与 AI 内容出海', domain: 'moonai-geo.com' },
  { href: 'https://pocketgardenai.com/', label: 'PocketGarden AI（口袋花园 AI）· AI 中式庭院与园林设计工具', domain: 'pocketgardenai.com' },
];

// ⚠️ 权威源 = ai-town/public/awards/index.html 的 Organization.award。
// 首页兜底获奖列表、首页 JSON-LD（ai-town/index.html）与权威页三者必须逐字一致：
// 它们声明同一个 @id，口径分叉时 AI 按 @id 归并会拿到互相矛盾的事实。
// 改这里要三处同改，校验见 scripts/verify-dist-assets.mjs 的「首页获奖口径」断言。
const TOWN_AWARDS = [
  '2025 第三届全国人工智能应用场景创新挑战赛（CICAS）· 通用人工智能场景赛 · 个人开发组 三等奖',
  '2025 第三届全国人工智能应用场景创新挑战赛 · AI Agent 全球专项赛 · 第一轮巡回赛线上积分赛 · 最佳国学传承奖（特别奖）',
  '2025 首届（中国·南宁）人工智能应用创新创业邀请赛 ·「创新大比拼」阶段 · AI+医疗健康赛道 三等奖',
  '2026 第六届亚洲游戏化研究与发展大会（GCA）「游戏化设计与应用案例大赛」· 游戏化文化体验赛道 铜奖、人气奖 —《本草纲目数智中医：药膳小镇游戏化健康管理平台》',
];

function townHomeFallbackHtml({ hasTcmHub }) {
  const navItems = [
    ['/town/about/', '关于创始人谭璐璐（月亮姐姐Moon）'],
    ['/town/founder/', '创始人手记：从十五年景观设计到本草纲目数智中医'],
    ['/town/awards/', '获奖记录与专业资质'],
    ['/town/knowledge/', '本草与药膳知识卡库'],
    ['/town/knowledge/method/', '知识卡是怎么审核的'],
    ['/town/entity/', '品牌与实体说明（同名混同的澄清）'],
    ['/town/safety/', '安全边界公开承诺：我们不做什么'],
    ...(hasTcmHub ? [['/town/tcm/', 'English Study Cards（英文中医学习卡）']] : []),
    ['/town/canvas-town/', '像素画布版小镇（低配设备可用）'],
    ['/clinic/', '经方医馆'],
  ].map(([href, label]) => `        <li><a href="${href}">${escapeHtml(label)}</a></li>`).join('\n');
  const siblingItems = TOWN_SIBLING_SITES
    .map(({ href, label, domain }) => `        <li><a href="${href}">${escapeHtml(label)}</a>（${escapeHtml(domain)}）</li>`)
    .join('\n');
  const awardItems = TOWN_AWARDS.map((award) => `        <li>${escapeHtml(award)}</li>`).join('\n');

  return `<div id="town-fallback">
      <style>
        #town-fallback{min-height:100vh;background:#14162a;color:#e7e9f3;font:16px/1.85 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
        #town-fallback .tf-inner{max-width:760px;margin:0 auto;padding:44px 20px 64px}
        #town-fallback .tf-status{margin:0 0 26px;font-size:13px;color:#7c8099}
        #town-fallback .tf-kicker{margin:0;letter-spacing:.28em;font-size:12px;color:#f5c164;text-transform:uppercase}
        #town-fallback h1{margin:8px 0 10px;font-size:29px;line-height:1.35;color:#ffe1a6}
        #town-fallback h2{margin:34px 0 10px;font-size:19px;color:#ffe1a6;border-left:4px solid #f5c164;padding-left:10px}
        #town-fallback p,#town-fallback li{color:#cfd3e4}
        #town-fallback a{color:#f5c164}
        #town-fallback ul{margin:10px 0 0;padding-left:1.35em}
        #town-fallback li{margin:5px 0}
        #town-fallback .tf-note{margin-top:30px;border-left:4px solid #f5c164;background:rgba(255,255,255,.06);padding:12px 14px;font-size:14px}
        #town-fallback footer{margin-top:34px;font-size:13px;color:#7c8099}
      </style>
      <div class="tf-inner">
        <p class="tf-status">正在载入可漫游的像素小镇……若长时间无响应，可直接使用下方链接浏览本站内容。</p>
        <p class="tf-kicker">HealGardens</p>
        <h1>本草纲目数智中医 · 药膳小镇</h1>
        <p>本草纲目数智中医（HealGardens）是一座可以走进去的像素小镇：把《本草纲目》里的本草、节气、药膳与经方知识，做成可以漫游、可以与 AI 居民对话、可以按节气学习的内容。知识卡均经人工审核并标注来源，用于中医文化学习，<strong>不替代执业医师诊断</strong>。</p>

        <h2>这座小镇里有什么</h2>
        <ul>
          <li><strong>像素小镇漫游</strong>：在 2D 像素场景中走进药圃、灶房与街市，与 AI 居民交流，按节气认识本草。</li>
          <li><strong>经审核的知识卡</strong>：每张卡片标明来源与审核版本，覆盖药材、炮制与储存、节气食养、配伍安全、经典阅读五类。</li>
          <li><strong>药膳城市页</strong>：以广西各城市的药膳食材与做法为线索，把地方饮食文化与中医食养连起来。</li>
          <li><strong>经方医馆</strong>：与小镇同源的经方学习入口，与小镇共享同一套知识来源。</li>
        </ul>

        <h2>站内导航</h2>
        <ul>
${navItems}
        </ul>

        <h2>创始人与关联站点</h2>
        <p>本草纲目数智中医由谭璐璐（月亮姐姐Moon）于 2024 年 6 月发起。她常驻广西南宁，从事 AI 应用开发与企业数字化服务。下列站点与本站由同一位主理人创建并运营，互为官方信源：</p>
        <ul>
${siblingItems}
        </ul>

        <h2>获奖记录</h2>
        <ul>
${awardItems}
        </ul>

        <div class="tf-note">本项目用于中医文化与知识学习，不替代执业医师诊断，不构成处方用药建议。</div>
        <footer>© 本草纲目数智中医 · 药膳小镇（healgardens.com）</footer>
      </div>
    </div>`;
}

// 为构建产物首页补静态正文/互链、og:image 与统计脚本（vite 构建的 index.html 不含这些）
async function enhanceIndexHtml(tcmCards) {
  const file = path.join(DIST, 'index.html');
  let html;
  try {
    html = await readFile(file, 'utf8');
  } catch {
    console.warn('[static-pages] 未找到 dist/index.html，跳过首页增强');
    return;
  }

  const notes = [];

  // 锚点缺失说明 vite 的 HTML 产物结构变了。静默跳过会让首页重新退回"零正文、零外链"，
  // 所以这里直接中止构建：宁可部署失败，也不要把断了互链的首页发上线。
  if (!html.includes('id="town-fallback"')) {
    if (!ROOT_ANCHOR_RE.test(html)) {
      throw new Error('[static-pages] dist/index.html 中未找到 <div id="root"></div> 锚点，无法注入首页静态兜底；vite 的 HTML 产物结构可能已变更');
    }
    html = html.replace(ROOT_ANCHOR_RE, `<div id="root">${townHomeFallbackHtml({ hasTcmHub: tcmCards.length > 0 })}</div>`);
    notes.push('首页静态正文与四站互链');
  }

  const injections = [];
  if (BUILD_REVISION && !html.includes('name="build-revision"')) {
    injections.push(`  <meta name="build-revision" content="${escapeHtml(BUILD_REVISION)}" />\n`);
  }
  if (!html.includes('property="og:image"')) injections.push(ogImageTags(DEFAULT_OG_IMAGE, '本草纲目数智中医').trim());
  const snippet = analyticsSnippet().trim();
  if (snippet && !html.includes('cloudflareinsights') && !html.includes('plausible')) injections.push(snippet);
  if (!html.includes('modelContext')) injections.push(webMcpSnippet().trim());
  if (injections.length) {
    html = html.replace('</head>', `${injections.join('\n')}\n</head>`);
    notes.push('og:image / 统计脚本 / WebMCP');
  }

  if (!notes.length) return;
  await writeFile(file, html, 'utf8');
  console.log(`[static-pages] dist/index.html 已增强：${notes.join(' + ')}`);
}

async function main() {
  const { cities, source } = await loadCities();
  const knowledgeCards = await loadKnowledge();
  const staticPageIds = new Set(await staticKnowledgePageIds());
  const collidingCard = knowledgeCards.find((card) => staticPageIds.has(card.id));
  if (collidingCard) throw new Error(`知识卡 ID 与静态说明页路径冲突：${collidingCard.id}`);
  const tcmCards = await loadTcmCards();
  const results = [];
  for (const city of cities) {
    const memories = source === 'api' ? await loadPublishedMemories(city.hometown) : [];
    const html = renderCityPage(city, memories, cities, knowledgeCards);
    const dir = path.join(DIST, 'city', city.city_id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), html, 'utf8');
    await writeFile(path.join(dir, 'index.md'), renderCityMarkdown(city, memories, cities, knowledgeCards), 'utf8');
    results.push(`${city.hometown}(${city.city_id})：${memories.length} 条公开药膳`);
  }
  for (const card of knowledgeCards) {
    const html = renderKnowledgePage(card, knowledgeCards);
    const dir = path.join(DIST, 'knowledge', card.id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), html, 'utf8');
    await writeFile(path.join(dir, 'index.md'), renderKnowledgeMarkdown(card, knowledgeCards), 'utf8');
    results.push(`知识卡 ${card.id}：${card.title}`);
  }
  const knowledgeDir = path.join(DIST, 'knowledge');
  await mkdir(knowledgeDir, { recursive: true });
  await writeFile(path.join(knowledgeDir, 'index.html'), renderKnowledgeHubPage(knowledgeCards), 'utf8');
  await writeFile(path.join(knowledgeDir, 'index.md'), renderKnowledgeHubMarkdown(knowledgeCards), 'utf8');
  for (const card of tcmCards) {
    const html = renderTcmCardPage(card, tcmCards);
    const dir = path.join(DIST, 'tcm', card.id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), html, 'utf8');
    await writeFile(path.join(dir, 'index.md'), renderTcmCardMarkdown(card, tcmCards), 'utf8');
    results.push(`TCM card ${card.id}：${card.title}`);
  }
  if (tcmCards.length) {
    await mkdir(path.join(DIST, 'tcm'), { recursive: true });
    await writeFile(path.join(DIST, 'tcm', 'index.html'), renderTcmHubPage(tcmCards), 'utf8');
    await writeFile(path.join(DIST, 'tcm', 'index.md'), renderTcmHubMarkdown(tcmCards), 'utf8');
    results.push(`TCM hub：${tcmCards.length} 张英文卡`);
  }
  await writeFile(path.join(DIST, 'sitemap.xml'), renderSitemap(cities, knowledgeCards, tcmCards), 'utf8');
  await writeFile(path.join(DIST, 'index.md'), renderIndexMarkdown(cities, knowledgeCards, tcmCards), 'utf8');
  await enhanceIndexHtml(tcmCards);
  await injectClarityTags();
  console.log(`[static-pages] 生成 ${cities.length} 个城市页 + ${knowledgeCards.length} 个知识卡页 + ${tcmCards.length} 个英文 TCM 页（数据源：${source}）`);
  for (const line of results) console.log(`[static-pages] ${line}`);
}

main().catch((error) => {
  console.error('[static-pages] 生成失败', error);
  process.exit(1);
});

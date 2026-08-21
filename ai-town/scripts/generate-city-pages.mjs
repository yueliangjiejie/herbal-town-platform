// 静态 SEO 页生成器：把已公开的城市预览内容、审核通过的药膳记录与
// 已审核知识卡预渲染为无 JS 依赖的静态 HTML，并更新 sitemap。
//
// 数据门禁（与 AGENTS.md 一致）：
//   - 城市信息来自 /town/public/city-assets（首页已公开的结构预览，含未过审声明）
//   - 药膳记录仅收录 status=2（审核通过并公示）的记录
//   - 知识卡优先取 /town/public/knowledge-cards，API 不可达时用内置白名单兜底
//   - 英文 TCM 卡直读仓库内 clinic/backend/app/data/tcm_cards_en.json（与后端共享单一数据源）
//   - API 不可达时城市降级为内置种子文案，页面仍生成但不包含药膳记录
//
// 用法：node scripts/generate-city-pages.mjs（在 vite build 之后运行，写入 dist/）
// 环境变量：
//   CITY_PAGES_API        构建时 API 基址，默认 http://127.0.0.1:8000/api
//   CITY_PAGES_SITE       站点源，默认 https://healgardens.com（canonical/OG/sitemap 用）
//   CF_WEB_ANALYTICS_TOKEN 可选；设置后向静态页与 dist/index.html 注入 Cloudflare Web Analytics
//   PLAUSIBLE_DOMAIN       可选；设置后注入自托管 Plausible 统计脚本（须与 Plausible 实例中登记的站点名一致）
//   PLAUSIBLE_SRC          可选；Plausible 脚本地址，默认 https://plausible.shipsolo.io/js/script.js

import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';

const API_BASE = (process.env.CITY_PAGES_API ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
// 英文 TCM 卡单一数据源：与后端共享 clinic/backend/app/data/tcm_cards_en.json，
// 构建期直读本地文件，不依赖 API（GitHub Actions runner 访问生产 API 曾整体 fetch failed）
const TCM_CARDS_JSON = path.resolve(process.cwd(), '../clinic/backend/app/data/tcm_cards_en.json');
const SITE = (process.env.CITY_PAGES_SITE ?? 'https://healgardens.com').replace(/\/$/, '');
const CF_BEACON_TOKEN = process.env.CF_WEB_ANALYTICS_TOKEN ?? '';
const PLAUSIBLE_DOMAIN = process.env.PLAUSIBLE_DOMAIN ?? '';
const PLAUSIBLE_SRC = (process.env.PLAUSIBLE_SRC ?? 'https://plausible.shipsolo.io/js/script.js').replace(/\/$/, '');
const DIST = path.resolve(process.cwd(), 'dist');
const DEFAULT_OG_IMAGE = '/town/canvas-town/cities/guilin.png';

// 与首页城市预览同口径的最小种子（仅在网络不可达时兜底，保持页面可生成）
const FALLBACK_CITIES = [
  { city_id: 'nanning', hometown: '南宁', province: '广西壮族自治区', name_en: 'Nanning', description: '南宁是广西壮族自治区首府，拥有青秀山、广西药用植物园、邕江、三街两巷等地标。像素地图以城市药膳文化为取景灵感，不暗示景区合作或真实设置医馆。', features: ['本草书院', '药膳馆', '百草园', '药膳夜市', '同仁药铺', '邕江药膳道', '经方医馆'] },
  { city_id: 'guilin', hometown: '桂林', province: '广西壮族自治区', name_en: 'Guilin', description: '山水桂林，漓江边的本草书院。喀斯特峰林间的药草梯田，桂花飘香。', features: ['漓江', '喀斯特峰林', '桂花树', '竹筏码头'] },
  { city_id: 'yulin', hometown: '玉林', province: '广西壮族自治区', name_en: 'Yulin', description: '南方药都玉林，全国最大的中药材集散地。百药汇聚的贸易小镇，药香四溢。', features: ['中药材市场', '药草种植园', '水车灌溉', '药膳作坊'] },
  { city_id: 'fangchenggang', hometown: '防城港', province: '广西壮族自治区', name_en: 'Fangchenggang', description: '边海防城港，海鲜药膳的海滨小镇。渔港码头边的药膳馆，边关风情。', features: ['海岸线', '渔港码头', '灯塔', '海鲜药膳'] },
];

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

function ogImageTags(imageUrl, alt) {
  const absolute = imageUrl.startsWith('http') ? imageUrl : `${SITE}${imageUrl}`;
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
    description: '检索本草药膳小镇已审核的经方知识卡，返回标题、摘要与来源；未命中返回空列表，不猜测。',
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
        var items = (payload && payload.data && payload.data.items) || [];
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
    const items = (data?.items ?? []).map((item) => ({
      city_id: item.city_id,
      hometown: item.hometown,
      province: item.province,
      name_en: item.name_en,
      description: item.description,
      features: Array.isArray(item.features) ? item.features : [],
    })).filter((city) => city.city_id && city.hometown && city.description);
    if (items.length) return { cities: items, source: 'api' };
    throw new Error('empty city assets');
  } catch (error) {
    console.warn(`[static-pages] 城市资产接口不可用（${error.message}），使用内置种子文案`);
    return { cities: FALLBACK_CITIES, source: 'seed' };
  }
}

// 知识卡薄兜底：与后端 APPROVED_KNOWLEDGE 公开字段保持同步（仅 API 不可达时使用，
// 恢复 GitHub Actions 构建产物中的知识卡页；修改后端白名单时须同步此处）
const FALLBACK_KNOWLEDGE_CARDS = [
  { id: 'herb-gui-zhi', type: 'herb', title: '桂枝：来源与性味学习卡', summary: '用于认识药材来源、性味与传统归经字段，不提供个人用量建议。', source: '审核本草卡片 · v1', scopes: ['herb', 'classic'] },
  { id: 'herb-ginger-processing', type: 'processing', title: '生姜炮制与储存要点', summary: '围绕鉴别、储存、炮制差异建立学习提示，遇到来源不明应停止使用。', source: '审核药材运营条目 · v1', scopes: ['processing', 'source'] },
  { id: 'seasonal-autumn', type: 'seasonal-food', title: '立秋节气食养观察', summary: '记录当季食材与饮食习惯，过敏、孕期、儿童及慢病情况请先咨询专业人员。', source: '审核节气食养卡片 · v1', scopes: ['seasonal-food', 'ingredient', 'allergy-warning'] },
  { id: 'compatibility-eighteen', type: 'compatibility', title: '十八反：风险规则导览', summary: '展示规则来源和复核入口，不自动判断处方，也不替代医师审核。', source: '配伍安全规则库 · 已审核', scopes: ['compatibility', 'review-status'] },
  { id: 'classic-safety', type: 'classic', title: '经方条文阅读方法', summary: '先区分原文、注家与后世医案，再记录证据、反证与未覆盖维度。', source: '经方学习导读 · 已审核', scopes: ['classic', 'clause', 'case'] },
];

async function loadKnowledge() {
  try {
    const data = await fetchJson(`${API_BASE}/town/public/knowledge-cards`);
    const cards = (data?.cards ?? []).filter((card) => card?.id && card?.title && card?.summary);
    if (cards.length) return cards;
    throw new Error('empty knowledge cards');
  } catch (error) {
    console.warn(`[static-pages] 知识卡接口不可用（${error.message}），使用内置白名单兜底`);
    return FALLBACK_KNOWLEDGE_CARDS;
  }
}

// 英文 TCM 科普卡：直读仓库内单一数据源 JSON（与后端共享），构建不依赖 API
async function loadTcmCards() {
  try {
    const payload = JSON.parse(await readFile(TCM_CARDS_JSON, 'utf8'));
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
  lines.push(`${city.province} · ${city.name_en || city.city_id} · [返回本草药膳小镇](/town/)`, '');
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
  lines.push(`${typeLabel} · [返回本草药膳小镇](/town/)`, '');
  lines.push(String(card.summary), '');
  if (card.source) lines.push(`来源：${card.source}`, '');
  const others = allCards.filter((c) => c.id !== card.id).map((c) => `- [${c.title}](/town/knowledge/${c.id}/)`);
  if (others.length) lines.push('## 其他学习卡', ...others, '');
  lines.push('---', '知识卡来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。', '');
  return lines.join('\n');
}

function renderIndexMarkdown(cities, knowledgeCards, tcmCards) {
  const lines = [];
  lines.push('# 本草药膳小镇（healgardens.com）', '');
  lines.push('以《本草纲目》药膳文化为主题的学习型像素小镇：实时小镇漫游、城市药膳与文化导览、经方知识卡与节气食养观察。本页为 Agent 提供的 Markdown 视图（Accept: text/markdown 协商）。', '');
  lines.push('## 城市导览', ...cities.map((c) => `- [${c.hometown}（${c.province}）](/town/city/${c.city_id}/) — ${String(c.description).slice(0, 60)}`), '');
  lines.push('## 知识卡', ...knowledgeCards.map((c) => `- [${c.title}](/town/knowledge/${c.id}/) — ${String(c.summary).slice(0, 60)}`), '');
  if (tcmCards.length) {
    lines.push('## TCM Study Cards (English)', ...tcmCards.map((c) => `- [${c.title}](/tcm/${c.id}/) — ${String(c.summary).slice(0, 60)}`), '');
  }
  lines.push('## 机器可读资源', '',
    '- API 目录：[/.well-known/api-catalog](/.well-known/api-catalog)（RFC 9727）',
    '- OpenAPI 规范：[/api/openapi.json](/api/openapi.json)',
    '- 认证说明：[/auth.md](/auth.md)',
    '- 站点地图：[/sitemap.xml](/sitemap.xml)',
    '- 健康状态：[/health](/health)', '');
  lines.push('---', '交互式小镇需要浏览器（WebGL/WebSocket）。内容仅用于文化学习，不构成诊断、处方或个体化用药建议。', '');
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
    isPartOf: { '@type': 'WebSite', name: '本草药膳小镇', url: `${SITE}/town/` },
  };
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(city.hometown)}药膳与文化漫游 - 本草药膳小镇</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="zh_CN" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="本草药膳小镇" />
  <meta property="og:title" content="${escapeHtml(city.hometown)}药膳与文化漫游" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(`/town/canvas-town/cities/${city.city_id}.png`, `${city.hometown}像素地图`)}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">HERBAL TOWN · CITY GUIDE</p>
    <h1>${escapeHtml(city.hometown)}药膳与文化漫游</h1>
    <p class="sub">${escapeHtml(city.province)} · ${escapeHtml(city.name_en || city.city_id)} · <a href="/town/">返回本草药膳小镇</a></p>
    <img class="hero" src="/town/canvas-town/cities/previews/${escapeHtml(city.city_id)}.webp" width="608" height="416" alt="${escapeHtml(city.hometown)}像素地图预览" />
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
      <p>城市介绍为内容结构预览，事实核对与版权审核仍在进行中；地图为艺术化学习场景，不用于真实导航。</p>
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
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: card.title,
    description,
    inLanguage: 'zh-CN',
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: '本草药膳小镇', url: `${SITE}/town/` },
  };
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(card.title)} - 本草药膳小镇</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:locale" content="zh_CN" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="本草药膳小镇" />
  <meta property="og:title" content="${escapeHtml(card.title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${canonical}" />
${ogImageTags(DEFAULT_OG_IMAGE, '本草药膳小镇')}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${sharedStyles()}
</head>
<body>
  <main>
    <p class="kicker">HERBAL TOWN · KNOWLEDGE CARD</p>
    <h1>${escapeHtml(card.title)}</h1>
    <p class="sub"><span class="tag">${escapeHtml(typeLabel)}</span> 来源：${escapeHtml(card.source ?? '已审核内容')} · <a href="/town/">返回本草药膳小镇</a></p>
    <article class="card-box">
      <p class="story">${escapeHtml(card.summary)}</p>
      ${scopes ? `<p class="tags">${scopes}</p>` : ''}
      <p class="meta">本卡为已审核知识内容，可在小镇中向对应 NPC 求解与复习。</p>
    </article>
    ${otherCards ? `<h2>更多学习卡</h2>\n    <nav class="cities">${otherCards}</nav>` : ''}
    <nav class="cities">
      <strong>城市漫游：</strong><a href="/town/city/nanning/">南宁</a><a href="/town/city/guilin/">桂林</a><a href="/town/city/yulin/">玉林</a><a href="/town/city/fangchenggang/">防城港</a>
    </nav>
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
    <p class="sub">Cultural study cards adapted from approved Chinese knowledge cards · <a href="/town/">本草药膳小镇（中文）</a></p>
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
    ...(tcmCards.length ? [{ loc: `${SITE}/tcm/`, priority: '0.9' }] : []),
    { loc: `${SITE}/town/canvas-town/`, priority: '0.6' },
    ...cities.map((city) => ({ loc: `${SITE}/town/city/${city.city_id}/`, priority: '0.8' })),
    ...cards.map((card) => ({ loc: `${SITE}/town/knowledge/${card.id}/`, priority: '0.7' })),
    ...tcmCards.map((card) => ({ loc: `${SITE}/tcm/${card.id}/`, priority: '0.8' })),
  ];
  const body = urls.map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

// 为构建产物首页补 og:image 与统计脚本（vite 构建的 index.html 不含这两项）
async function enhanceIndexHtml() {
  const file = path.join(DIST, 'index.html');
  let html;
  try {
    html = await readFile(file, 'utf8');
  } catch {
    console.warn('[static-pages] 未找到 dist/index.html，跳过首页增强');
    return;
  }
  const injections = [];
  if (!html.includes('property="og:image"')) injections.push(ogImageTags(DEFAULT_OG_IMAGE, '本草药膳小镇').trim());
  const snippet = analyticsSnippet().trim();
  if (snippet && !html.includes('cloudflareinsights') && !html.includes('plausible')) injections.push(snippet);
  if (!html.includes('modelContext')) injections.push(webMcpSnippet().trim());
  if (!injections.length) return;
  html = html.replace('</head>', `${injections.join('\n')}\n</head>`);
  await writeFile(file, html, 'utf8');
  console.log('[static-pages] dist/index.html 已注入 og:image / 统计脚本');
}

async function main() {
  const { cities, source } = await loadCities();
  const knowledgeCards = await loadKnowledge();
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
  await enhanceIndexHtml();
  console.log(`[static-pages] 生成 ${cities.length} 个城市页 + ${knowledgeCards.length} 个知识卡页 + ${tcmCards.length} 个英文 TCM 页（数据源：${source}）`);
  for (const line of results) console.log(`[static-pages] ${line}`);
}

main().catch((error) => {
  console.error('[static-pages] 生成失败', error);
  process.exit(1);
});

// 城市药膳静态页生成器：把已公开的城市预览内容与审核通过的药膳记录
// 预渲染为无 JS 依赖的静态 HTML，并更新 sitemap，供搜索引擎抓取。
//
// 数据门禁（与 AGENTS.md 一致）：
//   - 城市信息来自 /town/public/city-assets（首页已公开的结构预览，含未过审声明）
//   - 药膳记录仅收录 status=2（审核通过并公示）的记录
//   - API 不可达时降级为内置种子文案，页面仍生成但不包含药膳记录
//
// 用法：node scripts/generate-city-pages.mjs（在 vite build 之后运行，写入 dist/）
// 环境变量：
//   CITY_PAGES_API  构建时 API 基址，默认 http://127.0.0.1:8000/api
//   CITY_PAGES_SITE 站点源，默认 https://healgardens.com（canonical/OG/sitemap 用）

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const API_BASE = (process.env.CITY_PAGES_API ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const SITE = (process.env.CITY_PAGES_SITE ?? 'https://healgardens.com').replace(/\/$/, '');
const DIST = path.resolve(process.cwd(), 'dist');

// 与首页城市预览同口径的最小种子（仅在网络不可达时兜底，保持页面可生成）
const FALLBACK_CITIES = [
  { city_id: 'nanning', hometown: '南宁', province: '广西壮族自治区', name_en: 'Nanning', description: '南宁是广西壮族自治区首府，拥有青秀山、广西药用植物园、邕江、三街两巷等地标。像素地图以城市药膳文化为取景灵感，不暗示景区合作或真实设置医馆。', features: ['本草书院', '药膳馆', '百草园', '药膳夜市', '同仁药铺', '邕江药膳道', '经方医馆'] },
  { city_id: 'guilin', hometown: '桂林', province: '广西壮族自治区', name_en: 'Guilin', description: '山水桂林，漓江边的本草书院。喀斯特峰林间的药草梯田，桂花飘香。', features: ['漓江', '喀斯特峰林', '桂花树', '竹筏码头'] },
  { city_id: 'yulin', hometown: '玉林', province: '广西壮族自治区', name_en: 'Yulin', description: '南方药都玉林，全国最大的中药材集散地。百药汇聚的贸易小镇，药香四溢。', features: ['中药材市场', '药草种植园', '水车灌溉', '药膳作坊'] },
  { city_id: 'fangchenggang', hometown: '防城港', province: '广西壮族自治区', name_en: 'Fangchenggang', description: '边海防城港，海鲜药膳的海滨小镇。渔港码头边的药膳馆，边关风情。', features: ['海岸线', '渔港码头', '灯塔', '海鲜药膳'] },
];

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
    console.warn(`[city-pages] 城市资产接口不可用（${error.message}），使用内置种子文案`);
    return { cities: FALLBACK_CITIES, source: 'seed' };
  }
}

async function loadPublishedMemories(hometown) {
  try {
    const data = await fetchJson(`${API_BASE}/town/food-memories/published?hometown=${encodeURIComponent(hometown)}&limit=24`);
    return data?.items ?? [];
  } catch (error) {
    console.warn(`[city-pages] ${hometown} 公开药膳获取失败：${error.message}`);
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

function renderPage(city, memories, allCities) {
  const canonical = `${SITE}/town/city/${city.city_id}/`;
  const description = `${city.hometown}的药膳与文化漫步：${city.description}`.slice(0, 150);
  const otherLinks = allCities.filter((c) => c.city_id !== city.city_id)
    .map((c) => `<a href="/town/city/${c.city_id}/">${escapeHtml(c.hometown)}</a>`).join('');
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
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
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
    .dish { background: #fffdf6; border: 2px solid #d9cfb4; border-radius: 10px; padding: 14px 18px; margin: 14px 0; }
    .dish h3 { margin: 0 0 6px; font-size: 18px; }
    .story { margin: 0 0 8px; color: #33402f; }
    .tags { margin: 0 0 8px; }
    .tag { display: inline-block; background: #e7ede2; border: 1px solid #b9c8ae; border-radius: 999px; padding: 1px 10px; margin: 2px 4px 2px 0; font-size: 13px; }
    .dish footer { font-size: 13px; color: #6a736b; display: flex; gap: 14px; }
    .season { color: #8b5d47; font-weight: 600; }
    .notice { font-size: 12px; color: #7a7466; border-top: 1px dashed #d9cfb4; margin: 10px 0 0; padding-top: 8px; }
    .empty { background: #efe9da; border-radius: 8px; padding: 14px 18px; color: #55503f; }
    nav.cities { margin: 26px 0 0; font-size: 15px; }
    nav.cities a { margin-right: 14px; color: #2c5a3f; }
    footer.governance { margin-top: 40px; border-top: 2px solid #d9cfb4; padding-top: 14px; font-size: 12.5px; color: #7a7466; }
    a { color: #2c5a3f; }
  </style>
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
    <nav class="cities">
      <strong>其他城市：</strong>${otherLinks}
    </nav>
    <footer class="governance">
      <p>城市介绍为内容结构预览，事实核对与版权审核仍在进行中；地图为艺术化学习场景，不用于真实导航。</p>
      <p>药膳记录均由用户登记并经人工审核后公开，仅作饮食与地方文化分享，不构成诊断、处方或治疗建议。</p>
    </footer>
  </main>
</body>
</html>
`;
}

function renderSitemap(cities) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/town/`, priority: '1.0' },
    { loc: `${SITE}/town/canvas-town/`, priority: '0.6' },
    ...cities.map((city) => ({ loc: `${SITE}/town/city/${city.city_id}/`, priority: '0.8' })),
  ];
  const body = urls.map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

async function main() {
  const { cities, source } = await loadCities();
  const results = [];
  for (const city of cities) {
    const memories = source === 'api' ? await loadPublishedMemories(city.hometown) : [];
    const html = renderPage(city, memories, cities);
    const dir = path.join(DIST, 'city', city.city_id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), html, 'utf8');
    results.push(`${city.hometown}(${city.city_id})：${memories.length} 条公开药膳`);
  }
  await writeFile(path.join(DIST, 'sitemap.xml'), renderSitemap(cities), 'utf8');
  console.log(`[city-pages] 生成 ${cities.length} 个城市页（数据源：${source}）`);
  for (const line of results) console.log(`[city-pages] ${line}`);
}

main().catch((error) => {
  console.error('[city-pages] 生成失败', error);
  process.exit(1);
});

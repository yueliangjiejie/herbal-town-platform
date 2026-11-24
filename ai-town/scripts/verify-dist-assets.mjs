import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const indexPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexPath)) {
  console.error(`Missing build entry: ${indexPath}`);
  process.exit(1);
}

const html = fs.readFileSync(indexPath, "utf8");
const references = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map(([, reference]) => reference)
  .filter((reference) => reference.startsWith("/") && !reference.startsWith("//"))
  .map((reference) => reference.split(/[?#]/, 1)[0])
  .filter((reference) => reference.includes("/assets/") || reference.endsWith("/favicon.ico"));

const missing = references
  .map((reference) => {
    const assetMarker = "/assets/";
    const assetIndex = reference.indexOf(assetMarker);
    const relativePath = assetIndex >= 0
      ? path.join("assets", decodeURIComponent(reference.slice(assetIndex + assetMarker.length)))
      : "favicon.ico";
    return { reference, file: path.join(distDir, relativePath) };
  })
  .filter(({ file }) => !fs.existsSync(file));

if (missing.length > 0) {
  console.error("Build references missing files:");
  for (const { reference, file } of missing) {
    console.error(`- ${reference} -> ${file}`);
  }
  process.exit(1);
}

// 桂林已于 2026-11-24 经负责人授权开放上线；防城港、玉林仍待整城审核。
// 已开放城市不得出现在 pending 泄漏检查中，否则 Vite 产物会被误判为未授权。
const pendingCities = ["fangchenggang", "yulin"];
const leaked = pendingCities.flatMap((city) => ["json", "png", "webp"].flatMap((extension) =>
  ["", ".br", ".gz"].map((suffix) => path.join(distDir, "canvas-town", "cities", `${city}.${extension}${suffix}`))
)).concat([
  path.join(distDir, "canvas-town/guilin-preview/index.html"),
  path.join(distDir, "canvas-town/guilin-preview/guilin-elephant-trunk.webp"),
]).filter((file) => fs.existsSync(file));
if (leaked.length > 0) {
  console.error("Pending city assets leaked into public build:", leaked);
  process.exit(1);
}

const repoRoot = path.resolve(distDir, "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, "knowledge/raw/manifests/city-map-candidates-2026-10-11.json"), "utf8"));
const selected = manifest.candidates.find((candidate) => candidate.path === manifest.guilin_preferred_candidate);
const candidateImage = path.join(repoRoot, selected?.candidate_derivative || "");
const canvasPage = path.join(distDir, "canvas-town/index.html");
const guangxiPage = path.join(distDir, "canvas-town/guangxi/index.html");
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
if (!selected || !fs.existsSync(candidateImage) ||
    sha256(path.join(repoRoot, selected.path)) !== selected.sha256 ||
    sha256(candidateImage) !== selected.candidate_derivative_sha256 ||
    fs.readFileSync(canvasPage, "utf8").includes('guilin-preview/')) {
  console.error("Unapproved Guilin city is public or candidate image differs from the selected original");
  process.exit(1);
}

if (!fs.existsSync(guangxiPage)) {
  console.error("Guangxi city selector is missing from the public build");
  process.exit(1);
}
const guangxiHtml = fs.readFileSync(guangxiPage, "utf8");
const playableCities = [...guangxiHtml.matchAll(/href="\.\.\/\?city=([a-z]+)"/g)].map((match) => match[1]);
// 南宁、桂林为已开放可玩城市；防城港、玉林仅列出审核状态、不开放入口。
if (playableCities.length !== 2 || !playableCities.includes("nanning") || !playableCities.includes("guilin") ||
    !pendingCities.every((city) => guangxiHtml.includes(`id="city-${city}"`)) ||
    !fs.readFileSync(canvasPage, "utf8").includes('href="guangxi/"')) {
  console.error("Guangxi selector must list nanning+guilin as playable and pending cities without opening an unapproved game");
  process.exit(1);
}

console.log(`Verified ${references.length} local build references in ${indexPath}`);

// ── SEO / GEO 构建产物不变量 ───────────────────────────────────────────────
// 刻意**不复用** scripts/generate-city-pages.mjs 的常量：检查项与被检查方共用同一份
// 数据时，「常量和产物一起被改错」这类问题就查不出来。改本段前先想清楚「要拦住什么
// 回归」，别把它写成对实现的复述。
const REQUIRED_SITEMAP_URLS = [
  "/town/",
  "/town/entity/",
  "/town/knowledge/method/",
  "/town/safety/",
  "/town/compare/",
  "/town/about/",
  "/town/founder/",
  "/town/awards/",
  "/town/awards/notice/",
  "/town/canvas-town/",
  "/town/canvas-town/guangxi/",
];

const readDist = (relativePath) => {
  const file = path.join(distDir, relativePath);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
};

// 取页面里 Organization 节点的 award 数组，兼容顶层对象 / @graph / 数组三种包装。
const organizationAwards = (markup) => {
  const nodes = [];
  for (const [, raw] of markup.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    if (Array.isArray(parsed)) nodes.push(...parsed);
    else if (Array.isArray(parsed["@graph"])) nodes.push(...parsed["@graph"]);
    else nodes.push(parsed);
  }
  return nodes.find((node) => node["@type"] === "Organization")?.award ?? null;
};

const invariantFailures = [];

// 1) /town/ 必须带首页静态正文。交互式小镇是纯 SPA，缺了正文对不执行 JS 的抓取方
//    （多数 AI 检索爬虫）就等同空壳 —— 这是「站外零收录」的直接成因之一。
if (!html.includes('id="town-fallback"')) {
  invariantFailures.push('dist/index.html 缺少首页静态正文兜底（id="town-fallback"）');
}

// 2) 首页获奖口径必须与权威页 /town/awards/ 逐字一致。历史故障：首页用媒体口径
//    （「全国 AI 应用场景创新挑战赛」「…全国邀请赛」），却与权威源声明同一个 @id，
//    AI 按 @id 归并时会拿到互相矛盾的事实。
const homepageAwards = organizationAwards(html);
const awardsMarkup = readDist(path.join("awards", "index.html"));
const authoritativeAwards = awardsMarkup === null ? null : organizationAwards(awardsMarkup);
if (!Array.isArray(homepageAwards) || homepageAwards.length === 0) {
  invariantFailures.push("dist/index.html 的 Organization.award 缺失或为空");
} else if (!Array.isArray(authoritativeAwards) || authoritativeAwards.length === 0) {
  invariantFailures.push("dist/awards/index.html 的 Organization.award 缺失或为空（权威源不可用）");
} else {
  const mismatches = homepageAwards
    .map((entry, index) => (entry === authoritativeAwards[index]
      ? null
      : `[${index}] 首页「${entry}」≠ 权威「${authoritativeAwards[index]}」`))
    .filter(Boolean);
  if (authoritativeAwards.length !== homepageAwards.length) {
    mismatches.push(`项数不同：首页 ${homepageAwards.length} / 权威 ${authoritativeAwards.length}`);
  }
  if (mismatches.length > 0) {
    invariantFailures.push(`首页 Organization.award 与 /town/awards/ 口径不一致：${mismatches.join("；")}`);
  }
}

// 3) 首页静态正文里的「获奖记录」列表也要与权威口径逐字一致。它由
//    generate-city-pages.mjs 的 TOWN_AWARDS 渲染，与第 2 项是两条独立代码路径 ——
//    只查 JSON-LD 会漏掉「常量与 JSON-LD 分叉」。标题被改名时本项取到 0 条，
//    会以「项数不同」失败而不是静默放过。
const awardSection = html.match(/<h2>获奖记录<\/h2>[\s\S]*?<\/ul>/)?.[0] ?? "";
const fallbackAwards = [...awardSection.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, item]) => item.trim());
if (Array.isArray(authoritativeAwards) && authoritativeAwards.length > 0) {
  const drift = fallbackAwards.length !== authoritativeAwards.length
    || fallbackAwards.some((item, index) => item !== authoritativeAwards[index]);
  if (drift) {
    invariantFailures.push(
      `首页静态正文「获奖记录」与 /town/awards/ 口径不一致（TOWN_AWARDS 未与权威源同步）：正文 ${fallbackAwards.length} 条 / 权威 ${authoritativeAwards.length} 条`,
    );
  }
}

// 4) sitemap 必须覆盖全部与数据无关的规范页面，且无重复、无相对 URL。历史故障：
//    dist 里残留只含 4 条 URL 的旧 sitemap，提交给搜索引擎后表现为「网址数骤降」。
const sitemap = readDist("sitemap.xml");
if (sitemap === null) {
  invariantFailures.push("dist/sitemap.xml 不存在");
} else if (!sitemap.includes("<urlset")) {
  invariantFailures.push("dist/sitemap.xml 根元素不是 <urlset>");
} else {
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, location]) => location.trim());
  const nonAbsolute = locations.filter((location) => !/^https?:\/\//.test(location));
  if (nonAbsolute.length > 0) {
    invariantFailures.push(`dist/sitemap.xml 含非绝对 URL：${nonAbsolute.join("、")}`);
  }
  const paths = locations.map((location) => {
    try {
      return new URL(location).pathname;
    } catch {
      return location;
    }
  });
  const missing = REQUIRED_SITEMAP_URLS.filter((url) => !paths.includes(url));
  if (missing.length > 0) {
    invariantFailures.push(`dist/sitemap.xml 缺少规范页面：${missing.join("、")}`);
  }
  const duplicated = [...new Set(paths.filter((p, index) => paths.indexOf(p) !== index))];
  if (duplicated.length > 0) {
    invariantFailures.push(`dist/sitemap.xml 存在重复 <loc>：${duplicated.join("、")}`);
  }

  // 知识卡库首页的收录状态是二选一的，不能固定要求「必须在 sitemap 里」：
  //   · 公开态（卡片已获签核）→ 必须在 sitemap 里
  //   · 撤回态（deployment/withdraw-unapproved-knowledge-pages.mjs 把它换成 noindex
  //     「审核中」占位页）→ 必须从 sitemap 里摘掉，noindex 与 sitemap 互斥
  // 这条断言必须跟着「谁在写这个页面」走，否则撤回路径一跑就自相矛盾。
  const knowledgeHub = readDist(path.join("knowledge", "index.html"));
  const hubIsIndexable = knowledgeHub !== null && !/name="robots"[^>]*noindex/.test(knowledgeHub);
  const hubInSitemap = paths.includes("/town/knowledge/");
  if (knowledgeHub === null) {
    invariantFailures.push("dist/knowledge/index.html 不存在（知识卡库首页未生成）");
  } else if (hubIsIndexable !== hubInSitemap) {
    invariantFailures.push(hubIsIndexable
      ? "知识卡库首页可被索引（无 noindex），但 dist/sitemap.xml 里没有 /town/knowledge/"
      : "dist/sitemap.xml 收录了 /town/knowledge/，但该页带 noindex（提交一个被 noindex 的 URL）");
  }
}

// 5) /town/ 的 Markdown 孪生（Accept: text/markdown）必须留得住核心导航。它曾经只剩
//    「城市导览 / 知识卡」两个标题，Agent 拿不到任何站内去向。
const indexMarkdown = readDist("index.md");
if (indexMarkdown === null) {
  invariantFailures.push("dist/index.md 不存在");
} else {
  const requiredLinks = ["/town/entity/", "/town/founder/", "/town/awards/notice/", "/town/knowledge/method/"];
  const missingLinks = requiredLinks.filter((link) => !indexMarkdown.includes(link));
  if (missingLinks.length > 0) {
    invariantFailures.push(`dist/index.md 缺少核心导航链接：${missingLinks.join("、")}`);
  }
}

// 6) 三篇公开内容页必须挂进实体图：about / isPartOf 用 @id 引用，且带 Article 节点。
//    历史写法是内联一个匿名 Organization 对象（只有 name/url、没有 @id）—— schema.org
//    处理方把它当作独立实体，于是 #organization 上的 sameAs / award /
//    disambiguatingDescription（整套消歧资产）传不到这三页，AI 回答「这是谁」时拿到
//    的只是一个没有身份的机构名。而这三页恰好是站上（知识卡全部处于审核门禁内的
//    当下）唯一可被 AI 引用的正文。
const ENTITY_ID = "https://healgardens.com/#organization";
const WEBSITE_ID = "https://healgardens.com/#website";
const CONTENT_PAGES = [
  ["knowledge/method/index.html", "/town/knowledge/method/"],
  ["safety/index.html", "/town/safety/"],
  ["compare/index.html", "/town/compare/"],
];
const asIdRefs = (value) => (Array.isArray(value) ? value : [value])
  .map((node) => (node && typeof node === "object" ? node["@id"] : undefined));
// 深度收集节点：匿名 Organization 通常**嵌套**在 WebPage.about / isPartOf 里，
// 只扫顶层 @graph 会漏掉它（第一版断言就漏了，靠 about 的 @id 检查兜住）。
const collectNodes = (value, out = []) => {
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, out);
  } else if (value && typeof value === "object") {
    out.push(value);
    for (const item of Object.values(value)) collectNodes(item, out);
  }
  return out;
};

for (const [relativePath, publicPath] of CONTENT_PAGES) {
  const markup = readDist(relativePath);
  if (markup === null) {
    invariantFailures.push(`${publicPath} 的构建产物缺失（${relativePath}）`);
    continue;
  }
  let graph;
  try {
    const raw = markup.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    const parsed = JSON.parse(raw);
    graph = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
  } catch {
    invariantFailures.push(`${publicPath} 的 JSON-LD 无法解析`);
    continue;
  }
  const page = graph.find((node) => node["@type"] === "WebPage");
  const article = graph.find((node) => node["@type"] === "Article");

  const anonymousOrganization = collectNodes(graph).filter((node) =>
    node["@type"] === "Organization" && typeof node["@id"] !== "string");
  if (anonymousOrganization.length > 0) {
    invariantFailures.push(`${publicPath} 出现了没有 @id 的匿名 Organization 节点（schema.org 会当成独立实体，${ENTITY_ID} 上的消歧资产传不过来）`);
  }
  if (!page || !asIdRefs(page.about).includes(ENTITY_ID)) {
    invariantFailures.push(`${publicPath} 的 WebPage.about 未通过 @id 指向 ${ENTITY_ID}`);
  }
  if (!page || !asIdRefs(page.isPartOf).includes(WEBSITE_ID)) {
    invariantFailures.push(`${publicPath} 的 WebPage.isPartOf 未通过 @id 指向 ${WEBSITE_ID}`);
  }
  if (!article || typeof article["@id"] !== "string") {
    invariantFailures.push(`${publicPath} 缺少带 @id 的 Article 节点`);
    continue;
  }
  if (!asIdRefs(article.author).includes(ENTITY_ID) || !asIdRefs(article.publisher).includes(ENTITY_ID)) {
    invariantFailures.push(`${publicPath} 的 Article.author / publisher 未指向 ${ENTITY_ID}`);
  }
  if (!page || !asIdRefs(page.mainEntity).includes(article["@id"])) {
    invariantFailures.push(`${publicPath} 的 WebPage.mainEntity 未指向本页 Article`);
  }
}

// 7) /town/canvas-town/ 与 /town/canvas-town/guangxi/ 也必须挂进实体图，并各自带 .md 孪生。
//    这两页是手写静态页（不在 generate-city-pages.mjs 的产出里），于是长期漏在实体图外：
//    · 结构化数据为 0 —— 两页都被 sitemap 明确要求收录，却没有任何 WebPage / about /
//      isPartOf，AI 拿到的是两个「无身份、无归属」的页面。
//    · 没有 index.md 孪生 —— Caddy 的 try_files 会回落到 /index.md，于是带
//      Accept: text/markdown 的请求拿到的是**整站导航**而不是这一页的正文（线上实测两页
//      都返回 2598B 的根 index.md）。所以「孪生存在」必须断言，且必须确认是**本页内容**：
//      只查文件是否存在，挡不住「孪生写成了根 index.md 的副本」。
const CANVAS_PAGES = [
  {
    relativePath: "canvas-town/index.html",
    markdownPath: "canvas-town/index.md",
    publicPath: "/town/canvas-town/",
    heading: "本草药膳漫游记",
    requiredNode: "WebApplication",
  },
  {
    relativePath: "canvas-town/guangxi/index.html",
    markdownPath: "canvas-town/guangxi/index.md",
    publicPath: "/town/canvas-town/guangxi/",
    heading: "广西药膳小镇地图",
  },
];
for (const page of CANVAS_PAGES) {
  const markup = readDist(page.relativePath);
  if (markup === null) {
    invariantFailures.push(`${page.publicPath} 的构建产物缺失（${page.relativePath}）`);
    continue;
  }
  let nodes;
  try {
    const parsed = JSON.parse(markup.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1]);
    nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
  } catch {
    invariantFailures.push(`${page.publicPath} 缺少可解析的 JSON-LD（页面在 sitemap 里却没有任何结构化数据）`);
    continue;
  }
  const anonymousOrganization = collectNodes(nodes).filter((node) =>
    node["@type"] === "Organization" && typeof node["@id"] !== "string");
  if (anonymousOrganization.length > 0) {
    invariantFailures.push(`${page.publicPath} 出现了没有 @id 的匿名 Organization 节点（schema.org 会当成独立实体，${ENTITY_ID} 上的消歧资产传不过来）`);
  }
  const webpage = nodes.find((node) => node["@type"] === "WebPage");
  if (!webpage || !asIdRefs(webpage.about).includes(ENTITY_ID)) {
    invariantFailures.push(`${page.publicPath} 的 WebPage.about 未通过 @id 指向 ${ENTITY_ID}`);
  }
  if (!webpage || !asIdRefs(webpage.isPartOf).includes(WEBSITE_ID)) {
    invariantFailures.push(`${page.publicPath} 的 WebPage.isPartOf 未通过 @id 指向 ${WEBSITE_ID}`);
  }
  const breadcrumb = nodes.find((node) => node["@type"] === "BreadcrumbList");
  if (!breadcrumb || (breadcrumb.itemListElement ?? []).length < 2) {
    invariantFailures.push(`${page.publicPath} 缺少不少于两级的 BreadcrumbList`);
  }
  if (page.requiredNode) {
    const required = nodes.find((node) => node["@type"] === page.requiredNode);
    if (!required || typeof required["@id"] !== "string") {
      invariantFailures.push(`${page.publicPath} 缺少带 @id 的 ${page.requiredNode} 节点`);
    } else if (!webpage || !asIdRefs(webpage.mainEntity).includes(required["@id"])) {
      invariantFailures.push(`${page.publicPath} 的 WebPage.mainEntity 未指向本页 ${page.requiredNode}`);
    }
  }

  const markdown = readDist(page.markdownPath);
  if (markdown === null) {
    invariantFailures.push(`${page.publicPath} 缺少 Markdown 孪生（${page.markdownPath}）—— Caddy 会回落到 /index.md，把整站导航当成这一页的正文`);
  } else if (markdown === indexMarkdown || !markdown.includes(page.heading)) {
    invariantFailures.push(`${page.publicPath} 的 Markdown 孪生不是本页内容（${page.markdownPath}）`);
  }
}

// 8) IndexNow 所有权校验文件（{key}.txt）。
//
//    这是 IndexNow 协议里搜索引擎「验证你拥有该 host」的唯一凭据，规则来自官方规范：
//      · 文件必须在**站点根目录**（Option 1）；放到子目录（Option 2）会让该目录前缀
//        之外的 URL 全部被判定为「不属于此 key」而拒绝收录（422）。
//      · 文件内容必须与 key 逐字节一致（搜索引擎逐字节比对），多一个尾换行就失败。
//    所以这里断言三件事：
//      ① 产物里恰好有一个 32 位十六进制命名的 .txt（key 名从目录实扫，不硬编码 ——
//         硬编码会与「轮换 key」这个正常操作互相打架）；
//      ② 内容 === 文件名去掉 .txt，且字节长度恰好等于 key 长度（无尾换行/无 BOM）；
//      ③ Caddyfile 里有能命中它的根目录路由（没有路由 = 线上 404，验证必然失败）。
//    另外断言它**不在** sitemap 里：key 文件不是内容页，不该被当作收录目标。
const publicDir = path.resolve(distDir, "../public");
const caddyfilePath = path.join(repoRoot, "deployment", "Caddyfile.healgardens");
const indexNowKeys = fs.existsSync(publicDir)
  ? fs.readdirSync(publicDir).filter((name) => /^[0-9a-f]{32}\.txt$/.test(name))
  : [];
if (indexNowKeys.length === 0) {
  invariantFailures.push("ai-town/public 下没有 32 位十六进制命名的 IndexNow key 文件（*.txt）");
} else if (indexNowKeys.length > 1) {
  invariantFailures.push(`ai-town/public 下存在多个 IndexNow key 文件：${indexNowKeys.join("、")}（同时只应有一个生效）`);
} else {
  const keyFileName = indexNowKeys[0];
  const key = keyFileName.replace(/\.txt$/, "");
  const builtKeyFile = path.join(distDir, keyFileName);
  if (!fs.existsSync(builtKeyFile)) {
    invariantFailures.push(`构建产物缺少 IndexNow key 文件：${keyFileName}`);
  } else {
    const bytes = fs.readFileSync(builtKeyFile);
    if (bytes.length !== key.length) {
      invariantFailures.push(`IndexNow key 文件 ${keyFileName} 字节数为 ${bytes.length}，应为 ${key.length}（多出的通常是尾换行/BOM，搜索引擎逐字节比对会失败）`);
    }
    if (bytes.toString("utf8") !== key) {
      invariantFailures.push(`IndexNow key 文件 ${keyFileName} 的内容与 key 不一致`);
    }
  }
  // Caddy 侧：根目录必须有能命中该 key 路径的路由。
  // 注意 path_regexp 匹配的是**带前导斜杠**的完整路径，正则必须写成 ^/... —— 少一个斜杠
  // 线上就是 404，而 caddy validate 不会报错（这正是本项目加此断言的原因）。
  const caddyfile = fs.existsSync(caddyfilePath) ? fs.readFileSync(caddyfilePath, "utf8") : "";
  if (!caddyfile) {
    invariantFailures.push("deployment/Caddyfile.healgardens 不存在，无法核对 IndexNow 路由");
  } else {
    const matcher = caddyfile.match(/@indexnowKey\s+path_regexp\s+\S+\s+(\S+)/);
    if (!matcher) {
      invariantFailures.push("Caddyfile 缺少 @indexnowKey 路由（IndexNow key 文件会 404，搜索引擎无法验证所有权）");
    } else {
      let matched = false;
      try {
        matched = new RegExp(matcher[1]).test(`/${keyFileName}`);
      } catch {
        invariantFailures.push(`Caddyfile 的 @indexnowKey 正则无法编译：${matcher[1]}`);
      }
      if (matched === false) {
        invariantFailures.push(`Caddyfile 的 @indexnowKey 正则 ${matcher[1]} 命中不了 /${keyFileName}（key 文件在线上会 404）`);
      }
    }
  }
  if (sitemap && sitemap.includes(keyFileName)) {
    invariantFailures.push(`sitemap.xml 不应包含 IndexNow key 文件 ${keyFileName}（它不是内容页）`);
  }
}

if (invariantFailures.length > 0) {
  console.error("Site invariants failed:");
  for (const failure of invariantFailures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Verified site invariants: ${REQUIRED_SITEMAP_URLS.length} canonical URLs, homepage awards (JSON-LD + static list), sitemap shape, markdown navigation, ${CONTENT_PAGES.length} content pages + ${CANVAS_PAGES.length} canvas pages in entity graph, IndexNow key file`);
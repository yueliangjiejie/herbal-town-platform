// 给 canvas-town 静态资源打内容版本号，绕过 CDN/浏览器 24h 缓存。
//
// 背景：Caddy 对 /town/canvas-town/* 设 max-age=86400，曾出现上线后 engine.js
// 被 CDN 缓存 24h、用户仍看到"暂未开放"旧白名单的问题。用内容 hash 做 ?v=：
//   - 内容不变 → 版本号不变 → 缓存继续命中（不浪费带宽）
//   - 内容一变 → 版本号必变 → 新 URL 直接回源（无需手动清缓存）
//
// 在 npm run build 末尾、precompress 之前运行，改的是 dist 产物，不碰源码。
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const DIST_CANVAS = path.resolve(process.cwd(), 'dist/canvas-town');

async function read(rel) {
  return readFile(path.join(DIST_CANVAS, rel));
}
async function write(rel, data) {
  await writeFile(path.join(DIST_CANVAS, rel), data);
}

// 城市数据文件（json/png）+ 引擎 + 样式都参与 hash：任一变更都会换版本号。
const ENGINE = 'js/engine.js';
const STYLE = 'css/style.css';
const HTML = 'index.html';

const engineBuf = await read(ENGINE);
const engineText = engineBuf.toString('utf8');

if (!engineText.includes("const ASSET_V='__ASSET_V__'")) {
  console.error('stamp-asset-versions: engine.js 缺少 ASSET_V 占位符，跳过（源码可能未含版本化改动）');
  process.exit(0);
}

// 收集参与 hash 的资源：引擎（去掉占位符本身以免自引用）、样式、cities/ 下所有文件。
const hash = crypto.createHash('sha256');
hash.update(engineText.replace('__ASSET_V__', ''));
try {
  hash.update(await read(STYLE));
} catch {
  console.warn('stamp-asset-versions: 缺少 css/style.css，仅按引擎+城市数据计算');
}
const citiesDir = path.join(DIST_CANVAS, 'cities');
let cityFiles = [];
try {
  cityFiles = (await readdir(citiesDir)).sort();
  for (const name of cityFiles) {
    hash.update(name);
    hash.update(await read(path.join('cities', name)));
  }
} catch {
  console.warn('stamp-asset-versions: 缺少 cities/ 目录');
}
const version = hash.digest('hex').slice(0, 12);

// 1) 注入引擎常量
await write(ENGINE, engineText.replace("'__ASSET_V__'", `'${version}'`));

// 2) 改写 HTML 里 engine.js / style.css 的引用，加 ?v=
let html = (await read(HTML)).toString('utf8');
const addVersion = (src) => `${src}?v=${version}`;
const before = html;
html = html.replace(/(<script\s+src="js\/engine\.js)(\?v=[^"]*)?(")/g, (m, a, _q, c) => `${a}?v=${version}${c}`);
html = html.replace(/(<link\s+rel="stylesheet"\s+href="css\/style\.css)(\?v=[^"]*)?(")/g, (m, a, _q, c) => `${a}?v=${version}${c}`);
if (html === before) {
  console.error('stamp-asset-versions: index.html 未匹配到 engine.js/style.css 引用，构建产物结构可能已变');
  process.exit(1);
}
await write(HTML, html);

console.log(`stamp-asset-versions: v=${version} (${cityFiles.length} 个城市资源参与 hash)`);

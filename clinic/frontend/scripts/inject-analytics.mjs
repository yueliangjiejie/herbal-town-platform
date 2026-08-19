// 构建后向 dist/index.html 注入统计脚本（与 ai-town 静态页同一套环境变量）：
//   PLAUSIBLE_DOMAIN       自托管 Plausible 站点名（plausible.shipsolo.io 实例）
//   CF_WEB_ANALYTICS_TOKEN Cloudflare Web Analytics token
// 幂等：已存在同标记的标签时跳过，避免重复加载与重复计数。

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PLAUSIBLE_DOMAIN = process.env.PLAUSIBLE_DOMAIN ?? '';
const PLAUSIBLE_SRC = (process.env.PLAUSIBLE_SRC ?? 'https://plausible.shipsolo.io/js/script.js').replace(/\/$/, '');
const CF_BEACON_TOKEN = process.env.CF_WEB_ANALYTICS_TOKEN ?? '';

const file = path.resolve(process.cwd(), 'dist/index.html');
let html;
try {
  html = await readFile(file, 'utf8');
} catch {
  console.warn('[clinic-analytics] 未找到 dist/index.html，跳过注入');
  process.exit(0);
}

const injections = [];
if (PLAUSIBLE_DOMAIN && !html.includes('plausible')) {
  injections.push(`  <script defer data-domain="${PLAUSIBLE_DOMAIN}" src="${PLAUSIBLE_SRC}"></script>`);
}
if (CF_BEACON_TOKEN && !html.includes('cloudflareinsights')) {
  injections.push(`  <script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${CF_BEACON_TOKEN}"}'></script>`);
}
if (!injections.length) {
  console.log('[clinic-analytics] 无新增注入（未配置或已存在）');
  process.exit(0);
}

html = html.replace('</head>', `${injections.join('\n')}\n  </head>`);
await writeFile(file, html, 'utf8');
console.log(`[clinic-analytics] 已注入 ${injections.length} 个统计脚本`);

import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'ai-town/dist');
const knowledgeDir = path.join(dist, 'knowledge');
for (const entry of await readdir(knowledgeDir, { withFileTypes: true })) {
  if (entry.isDirectory()) await rm(path.join(knowledgeDir, entry.name), { recursive: true });
}

await writeFile(path.join(knowledgeDir, 'index.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>知识卡审核中 · 本草纲目数智中医</title><meta name="robots" content="noindex,follow">
<style>body{margin:0;background:#f6f1e4;color:#17241d;font:16px/1.8 system-ui,"PingFang SC",sans-serif}main{max-width:720px;margin:12vh auto;padding:24px}h1{font-size:28px}a{color:#2c5a3f}</style></head>
<body><main><p>HERBAL TOWN · KNOWLEDGE LIBRARY</p><h1>知识卡审核中</h1>
<p>目前没有具备完整来源和人工签核记录的公开知识卡。审核完成后会在此发布。</p>
<p>卡片仅用于文化学习，不构成诊断、处方或个体化用药建议。</p><a href="/town/">返回药膳小镇</a></main></body></html>\n`, 'utf8');
await writeFile(path.join(knowledgeDir, 'index.md'), '# 知识卡审核中\n\n目前没有具备完整来源和人工签核记录的公开知识卡。审核完成后会在此发布。\n\n仅用于文化学习，不构成诊断、处方或个体化用药建议。\n', 'utf8');

const sitemapPath = path.join(dist, 'sitemap.xml');
let sitemap = await readFile(sitemapPath, 'utf8');
sitemap = sitemap.replace(/\s*<url>[\s\S]*?<\/url>/g, (entry) => (
  entry.includes('/town/knowledge/') && !entry.includes('/town/knowledge/</loc>') ? '' : entry
));
await writeFile(sitemapPath, sitemap, 'utf8');

const indexMarkdownPath = path.join(dist, 'index.md');
let indexMarkdown = await readFile(indexMarkdownPath, 'utf8');
indexMarkdown = indexMarkdown.replace(/## 知识卡\n[\s\S]*?(?=\n## |$)/, '## 知识卡\n\n当前没有完成审核的公开知识卡。');
await writeFile(indexMarkdownPath, indexMarkdown, 'utf8');
console.log('[knowledge-withdrawal] 已从发布产物中移除全部卡片页、站点地图地址与 Markdown 索引，仅保留审核提示页。');

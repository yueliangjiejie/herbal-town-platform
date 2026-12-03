import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { sourceKnowledgeDir, staticKnowledgePageIds } from './static-knowledge-pages.mjs';

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
async function writeWithCompression(file, content) {
  await writeFile(file, content, 'utf8');
  // 必须无条件写出 .br/.gz：构建期的 precompress-dist.mjs 会跳过小于 1024 字节的
  // 文本资源，所以 index.md 这类短文件在产物里本来就没有变体；若这里再按「变体已
  // 存在才刷新」处理，服务器上从旧部署残留的 index.md.br 就永远清不掉，而 Caddy 的
  // precompressed 会优先供应它 —— 表现为「已撤回的卡片列表仍在 /town/index.md 公开」。
  const buffer = Buffer.from(content);
  await Promise.all([
    writeFile(`${file}.br`, await brotli(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: 7 } })),
    writeFile(`${file}.gz`, await gzipAsync(buffer, { level: 9 })),
  ]);
}

const dist = path.resolve(process.argv[2] ?? 'ai-town/dist');
const knowledgeDir = path.join(dist, 'knowledge');
const staticIds = new Set(await staticKnowledgePageIds());
for (const id of staticIds) {
  for (const name of ['index.html', 'index.md']) {
    const [source, built] = await Promise.all([
      readFile(path.join(sourceKnowledgeDir, id, name)),
      readFile(path.join(knowledgeDir, id, name)),
    ]);
    if (!source.equals(built)) throw new Error(`静态说明页与源码不一致，可能存在知识卡 ID 冲突：${id}/${name}`);
  }
}
for (const entry of await readdir(knowledgeDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const directory = path.join(knowledgeDir, entry.name);
  if (staticIds.has(entry.name)) continue;
  await rm(directory, { recursive: true });
}

await writeWithCompression(path.join(knowledgeDir, 'index.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>知识卡审核中 · 本草纲目数智中医</title><meta name="robots" content="noindex,follow">
<style>body{margin:0;background:#f6f1e4;color:#17241d;font:16px/1.8 system-ui,"PingFang SC",sans-serif}main{max-width:720px;margin:12vh auto;padding:24px}h1{font-size:28px}a{color:#2c5a3f}</style>
<script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "zl4ejbfzkp");
</script>
</head>
<body><main><p>HERBAL TOWN · KNOWLEDGE LIBRARY</p><h1>知识卡审核中</h1>
<p>目前没有具备完整来源和人工签核记录的公开知识卡。审核完成后会在此发布。</p>
<p>卡片仅用于文化学习，不构成诊断、处方或个体化用药建议。</p><a href="/town/">返回药膳小镇</a></main></body></html>\n`);
await writeWithCompression(path.join(knowledgeDir, 'index.md'), '# 知识卡审核中\n\n目前没有具备完整来源和人工签核记录的公开知识卡。审核完成后会在此发布。\n\n仅用于文化学习，不构成诊断、处方或个体化用药建议。\n');

const sitemapPath = path.join(dist, 'sitemap.xml');
let sitemap = await readFile(sitemapPath, 'utf8');
sitemap = sitemap.replace(/\s*<url>[\s\S]*?<\/url>/g, (entry) => {
  const location = entry.match(/<loc>[^<]*\/town\/knowledge\/([^<]*)<\/loc>/)?.[1];
  if (location === undefined) return entry; // 与知识卡无关的 URL，原样保留
  // 知识卡库首页：本脚本已把它重写成上面那个 noindex 的「审核中」占位页。
  // 把 noindex 的 URL 留在 sitemap 里是自相矛盾的信号（GSC 会报「已提交但被 noindex 排除」），
  // 所以这里连它一起摘掉。
  if (location === '') return '';
  if (staticIds.has(location.replace(/\/$/, ''))) return entry; // 静态说明页（如 method/），保留
  return ''; // 未获签核的卡片页
});
// 后置断言：noindex 占位页与 sitemap 互斥，防止以后有人把上面那行改回去
if (/<loc>[^<]*\/town\/knowledge\/<\/loc>/.test(sitemap)) {
  throw new Error('知识卡库首页仍留在 sitemap 中，但它已被本脚本重写为 noindex 占位页');
}
await writeWithCompression(sitemapPath, sitemap);

const indexMarkdownPath = path.join(dist, 'index.md');
let indexMarkdown = await readFile(indexMarkdownPath, 'utf8');
indexMarkdown = indexMarkdown.replace(/## 知识卡\n[\s\S]*?(?=\n## |$)/, '## 知识卡\n\n当前没有完成审核的公开知识卡。');
await writeWithCompression(indexMarkdownPath, indexMarkdown);
console.log(`[knowledge-withdrawal] 已撤回卡片页，保留 ${staticIds.size} 个静态说明页并刷新压缩产物。`);

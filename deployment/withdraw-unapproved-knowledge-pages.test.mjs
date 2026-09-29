import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { sourceKnowledgeDir } from './static-knowledge-pages.mjs';

const script = fileURLToPath(new URL('./withdraw-unapproved-knowledge-pages.mjs', import.meta.url));

async function fixture() {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'knowledge-withdrawal-'));
  await mkdir(path.join(dist, 'knowledge/method'), { recursive: true });
  await mkdir(path.join(dist, 'knowledge/herb-demo'));
  for (const name of ['index.html', 'index.md']) {
    await copyFile(path.join(sourceKnowledgeDir, 'method', name), path.join(dist, 'knowledge/method', name));
  }
  await writeFile(path.join(dist, 'knowledge/herb-demo/index.html'), 'unapproved card');
  await writeFile(path.join(dist, 'knowledge/index.html'), 'old hub');
  await writeFile(path.join(dist, 'knowledge/index.html.br'), 'stale compressed hub');
  await writeFile(path.join(dist, 'sitemap.xml'), '<urlset><url><loc>https://healgardens.com/town/knowledge/</loc></url><url><loc>https://healgardens.com/town/knowledge/method/</loc></url><url><loc>https://healgardens.com/town/knowledge/herb-demo/</loc></url><url><loc>https://healgardens.com/town/knowledge/stale-card/</loc></url></urlset>');
  await writeFile(path.join(dist, 'sitemap.xml.gz'), 'stale compressed sitemap');
  await writeFile(path.join(dist, 'index.md'), '# 小镇\n\n## 知识卡\n\n- [旧卡](/town/knowledge/herb-demo/)\n\n## 城市\n\n城市内容');
  return dist;
}

test('撤回卡片时保留 method，移除过期链接并更新压缩产物', async () => {
  const dist = await fixture();
  try {
    const result = spawnSync(process.execPath, [script, dist], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(path.join(dist, 'knowledge/method/index.html'), 'utf8'), await readFile(path.join(sourceKnowledgeDir, 'method/index.html'), 'utf8'));
    await assert.rejects(readFile(path.join(dist, 'knowledge/herb-demo/index.html')));
    const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
    assert.match(sitemap, /knowledge\/method\//);
    assert.doesNotMatch(sitemap, /herb-demo|stale-card/);
    assert.equal(gunzipSync(await readFile(path.join(dist, 'sitemap.xml.gz'))).toString(), sitemap);
    assert.equal(brotliDecompressSync(await readFile(path.join(dist, 'knowledge/index.html.br'))).toString(), await readFile(path.join(dist, 'knowledge/index.html'), 'utf8'));
    assert.doesNotMatch(await readFile(path.join(dist, 'index.md'), 'utf8'), /herb-demo/);
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('静态说明页被知识卡覆盖时拒绝撤回发布', async () => {
  const dist = await fixture();
  try {
    await writeFile(path.join(dist, 'knowledge/method/index.html'), 'card collision');
    const result = spawnSync(process.execPath, [script, dist], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /ID 冲突/);
    assert.equal(await readFile(path.join(dist, 'knowledge/herb-demo/index.html'), 'utf8'), 'unapproved card');
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('产物没有预压缩变体时也要补写变体，避免服务器残留旧变体被 Caddy 优先供应', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'knowledge-withdrawal-'));
  try {
    await mkdir(path.join(dist, 'knowledge/method'), { recursive: true });
    for (const name of ['index.html', 'index.md']) {
      await copyFile(path.join(sourceKnowledgeDir, 'method', name), path.join(dist, 'knowledge/method', name));
    }
    await writeFile(path.join(dist, 'knowledge/index.html'), 'old hub');
    await writeFile(path.join(dist, 'sitemap.xml'), '<urlset></urlset>');
    // 关键：index.md 做成不带 .br/.gz 的短文件，模拟 precompress-dist.mjs 跳过 <1024 字节的产物。
    await writeFile(path.join(dist, 'index.md'), '# 小镇\n\n## 知识卡\n\n- [旧卡](/town/knowledge/herb-demo/)\n\n## 城市\n');
    const result = spawnSync(process.execPath, [script, dist], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const indexMarkdown = await readFile(path.join(dist, 'index.md'), 'utf8');
    assert.doesNotMatch(indexMarkdown, /herb-demo/);
    assert.match(indexMarkdown, /当前没有完成审核的公开知识卡/);
    assert.equal(brotliDecompressSync(await readFile(path.join(dist, 'index.md.br'))).toString(), indexMarkdown);
    assert.equal(gunzipSync(await readFile(path.join(dist, 'index.md.gz'))).toString(), indexMarkdown);
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('静态资源清单覆盖 ai-town/public 的全部顶层条目', async () => {
  const publicDir = fileURLToPath(new URL('../ai-town/public', import.meta.url));
  const manifestPath = fileURLToPath(new URL('./static-town-paths.txt', import.meta.url));
  const manifest = (await readFile(manifestPath, 'utf8'))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
  // knowledge/ 由撤回逻辑单独处理；assets/ 由脚本内的独立语句同步（不打 --delete，避免误删在用哈希资源）。
  const handledElsewhere = new Set(['knowledge', 'assets']);
  const listed = new Set(manifest.map((entry) => entry.replace(/\/$/, '')));
  const entries = await readdir(publicDir, { withFileTypes: true });
  const names = new Set(entries.map((entry) => entry.name));
  const missing = [...names].filter((name) => !handledElsewhere.has(name) && !listed.has(name));
  assert.deepEqual(missing, [], `未登记到 static-town-paths.txt 的 ai-town/public 顶层条目: ${missing.join(', ')}`);
  for (const entry of listed) {
    assert.ok(names.has(entry), `static-town-paths.txt 中的条目在 ai-town/public 下不存在: ${entry}`);
  }
});

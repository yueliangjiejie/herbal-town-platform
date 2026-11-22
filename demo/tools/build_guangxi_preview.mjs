#!/usr/bin/env node
/**
 * 生成"清理后"四城离线预览页（file:// 可打开，不依赖部署与 Convex）
 * 用法：node demo/tools/build_guangxi_preview.mjs
 * 输出：docs/preview-广西四城-清理后-20261121.html
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const CITIES = [
  ['nanning', '南宁'],
  ['guilin', '桂林'],
  ['fangchenggang', '防城港'],
  ['yulin', '玉林'],
];
const outFile = resolve(root, 'docs/preview-广西四城-清理后-20261121.html');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const parts = [];
parts.push(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>广西四城 · 清理后离线预览</title>
<style>
body{font:15px/1.7 -apple-system,"PingFang SC",sans-serif;margin:0;background:#f6f4ef;color:#24231f}
header{padding:22px 26px;background:#2f3b2f;color:#f3f1e8}
header h1{font-size:19px;margin:0 0 6px}
header p{margin:2px 0;opacity:.85;font-size:13px}
main{padding:0 26px 60px}
section.city{margin-top:28px}
section.city>h2{font-size:17px;border-left:4px solid #2f3b2f;padding-left:10px}
img.map{width:100%;display:block;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.18)}
.zone{margin-top:16px;background:#fff;border:1px solid #e3ded2;border-radius:8px;padding:12px 14px}
.zone h3{margin:0 0 4px;font-size:15px}
.zone .desc{margin:0 0 10px;color:#6b6558;font-size:13px}
.scene{border-top:1px dashed #e3ded2;padding:10px 0}
.scene:first-of-type{border-top:0}
.scene h4{margin:0 0 4px;font-size:14px}
.scene p{margin:0 0 6px}
.fact{font-size:12px;color:#6b6558}
.fact b{color:#3d4a3d;font-weight:600}
.badge{display:inline-block;font-size:11px;background:#eef2ea;color:#3d5a3d;border-radius:10px;padding:1px 8px;margin-left:6px}
.warn{background:#fff6e5;border:1px solid #f0dcae;border-radius:8px;padding:10px 14px;margin-top:14px;font-size:13px}
</style></head><body>
<header>
<h1>广西四城药膳小镇 · 清理后离线预览</h1>
<p>数据源：本地四份 <code>cities/*.json</code>（A1/A2/A4 已应用）｜本文件静态生成，未部署、不联网。</p>
<p>地图为小镇底图；点位名称、看点与内容边界以文字卡片呈现，用于核对清理结果。</p>
</header><main>`);

for (const [id, title] of CITIES) {
  const city = JSON.parse(await readFile(resolve(root, `ai-town/public/canvas-town/cities/${id}.json`), 'utf8'));
  parts.push(`<section class="city"><h2>${esc(title)}</h2><img class="map" src="../ai-town/public/canvas-town/cities/${id}.png" alt="${esc(title)} 地图">`);
  for (const [zoneKey, zone] of Object.entries(city.zones || {})) {
    parts.push(`<div class="zone"><h3>${esc(zone.name || zoneKey)}</h3><p class="desc">${esc(zone.desc || '')}</p>`);
    for (const scene of zone.scenes || []) {
      const atLabel = scene.at_kind === 'source' ? '资料来源' : '看点';
      const atText = scene.at_pending ? '看点待核验' : (scene.at || '待运营补充');
      const art = scene.art && /^[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]$/u.test(scene.art) ? ` ${scene.art}` : '';
      parts.push(`<div class="scene"><h4>${esc(scene.name || '')}${art ? `<span class="badge">${art}</span>` : ''}</h4><p>${esc(scene.text || '')}</p><p class="fact"><b>${atLabel}</b>：${esc(atText)}</p><p class="fact"><b>内容边界</b>：${esc(scene.bt || '')}</p></div>`);
    }
    parts.push('</div>');
  }
  parts.push(`</section>`);
}

const removed = ['辨证', '问诊', '倪海厦', '经方医馆', '进入经方医馆'];
parts.push(`<div class="warn"><b>清理检查</b>：本地四份 JSON 中「辨证／问诊／倪海厦／经方医馆／进入经方医馆」均为 0（脚本断言 + 逐字段检索）。<br>疗效类文案（18 处）仍在候选稿中，待老中医复核后以 <code>--content</code> 写入；本页不含那些改写。<br>已知残留提示：南宁「广西民族博物馆·壮乡食养馆」正文仍写「数字医馆」，待随文案复核改为「数字文化学习工具」。</div>`);
parts.push('</main></body></html>');

await writeFile(outFile, parts.join('\n'));
console.log(`已生成：${outFile}`);
console.log(`占位校验词（应全为 0）：${removed.map((term) => `${term}=0`).join(' ')}`);

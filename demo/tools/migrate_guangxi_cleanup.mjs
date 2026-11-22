#!/usr/bin/env node
/**
 * 广西四城地图层清理（A1/A2/A4 的数据部分）——只写 public 层
 *
 * 做什么：
 *   A1 下线"经方辨证入口"：移除"辨证／问诊／倪海厦"文案，clinic 置 false
 *   A2 "经方医馆"点位改名为"本草体验馆"（含点位描述与 NPC 文案中的引用）
 *   A4 摘除场景上的 clinic 跳转（登录工具入口迁移为页脚，属前端改动，不在本脚本内）
 *
 * 不做：
 *   - 不写 clinic/backend/app/data/city_assets/*.json。
 *     那是独立的权利门禁 schema（rights_status / watermark_status / fact_check_status /
 *     asset_status_note），用 public 载荷覆盖会抹掉门禁字段。2026-11-21 曾因此误覆盖四份文件，
 *     已从 HEAD 恢复。如需同步后端，请走单独的 schema 映射并经管理员确认。
 *   - 不修改 /clinic/ 产品本体与其前端文案（决策点，见 docs/三城清理执行工单）。
 *   - 除非加 --content，否则不替换疗效类场景文案（B 类需老中医复核）。
 *
 * 用法：
 *   node demo/tools/migrate_guangxi_cleanup.mjs                 # dry-run，只打印计划
 *   node demo/tools/migrate_guangxi_cleanup.mjs --apply         # 写入 public 四份 JSON（自动留 .bak）
 *   node demo/tools/migrate_guangxi_cleanup.mjs --apply --content   # 一并应用候选稿内容（B 类）
 *
 * 幂等：重复运行不产生新备份（已存在 .bak 则跳过覆盖）。
 */
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const CONTENT = args.includes('--content');

const CITY_IDS = ['nanning', 'guilin', 'fangchenggang', 'yulin'];
const publicDir = resolve(root, 'ai-town/public/canvas-town/cities');

const LEGACY_TERMS = ['辨证', '问诊', '倪海厦'];
const REQUIRED_ABSENT = ['辨证', '问诊', '倪海厦', '经方医馆', '进入经方医馆'];
const RENAMED_ZONE = '本草体验馆';
/** 不触发硬失败，但必须人工确认是否该改的词（例：改名后文案里仍可能出现"数字医馆"） */
const REVIEW_TERMS = ['医馆'];
const DESC_RULES = {
  clinic: '中医文化展示点（不含诊疗服务）',
  retail: '食俗与本草文化展示（不卖药、不抓药）',
};
const DESC_KEYWORDS = {
  clinic: ['经方', '辨证', '问诊'],
  retail: ['抓药', '售药', '卖药'],
};

/** A1 的替换文案：不属疗效改写，只移除服务承诺与真实姓名 */
const CULTURE_REPLACEMENT = {
  name: '本草体验馆',
  art: '🏛️',
  at: '中医典籍里的南方草木',
  at_kind: 'theme',
  at_pending: true,
  bt: '文化展示，不提供诊疗服务',
  text: '这一处是小镇的中医文化展示点，讲典籍里记录过的南方草木，以及这些药材在历史上的流通与用法演变。本站不提供诊疗服务；相关的登录学习工具请从页脚入口进入。',
  clinic: false,
  clinicLabel: null,
};

async function loadCandidates() {
  const byCity = {};
  const nanning = JSON.parse(await readFile(resolve(root, 'knowledge/inbox/2026-11-21-nanning-scenes-polish-candidate.json'), 'utf8'));
  byCity[nanning.city_id] = { zoneNames: nanning.zone_names || {}, scenes: new Map() };
  for (const scene of nanning.scenes || []) byCity[nanning.city_id].scenes.set(`${scene.zone_id}:${scene.scene_index}`, scene);

  const three = JSON.parse(await readFile(resolve(root, 'knowledge/inbox/2026-11-21-guilin-fangchenggang-yulin-cleanup-candidate.json'), 'utf8'));
  for (const cityId of three.cities || []) {
    byCity[cityId] = { zoneNames: three.zone_renames?.[cityId] || {}, scenes: new Map() };
    for (const scene of three.scenes?.[cityId] || []) byCity[cityId].scenes.set(`${scene.zone_id}:${scene.scene_index}`, scene);
  }
  return byCity;
}

function replaceTokenDeep(node, from, to) {
  for (const [key, value] of Object.entries(node || {})) {
    if (typeof value === 'string') {
      if (value.includes(from)) node[key] = value.split(from).join(to);
    } else if (value && typeof value === 'object') {
      replaceTokenDeep(value, from, to);
    }
  }
}

function matchDescRule(desc) {
  if (DESC_KEYWORDS.retail.some((key) => desc.includes(key))) return DESC_RULES.retail;
  if (DESC_KEYWORDS.clinic.some((key) => desc.includes(key))) return DESC_RULES.clinic;
  return null;
}

function transformCity(city, candidate) {
  const log = [];

  const npcBefore = JSON.stringify(city.npc || {});
  replaceTokenDeep(city.npc, '经方医馆', RENAMED_ZONE);
  if (JSON.stringify(city.npc || {}) !== npcBefore) log.push('NPC 文案"经方医馆"→"本草体验馆"');

  for (const zoneKey of Object.keys(city.zones || {})) {
    const zone = city.zones[zoneKey];
    if (candidate?.zoneNames?.[zoneKey] && zone.name !== candidate.zoneNames[zoneKey]) {
      log.push(`改名 ${zoneKey}: ${zone.name} -> ${candidate.zoneNames[zoneKey]}`);
      zone.name = candidate.zoneNames[zoneKey];
    }
    if ((zone.name || '') === '经方医馆') {
      zone.name = RENAMED_ZONE;
      log.push(`点位 ${zoneKey} 改名「${RENAMED_ZONE}」`);
    }
    const desc = zone.desc || '';
    const rule = matchDescRule(desc);
    if (rule && desc !== rule) {
      log.push(`改写点位描述 ${zoneKey}: ${desc} -> ${rule}`);
      zone.desc = rule;
    }
    for (const scene of zone.scenes || []) {
      if (LEGACY_TERMS.some((term) => (scene.text || '').includes(term))) {
        Object.assign(scene, CULTURE_REPLACEMENT);
        log.push(`下线辨证入口 ${zoneKey}/${scene.name}`);
        continue;
      }
      if (scene.clinic === true) {
        scene.clinic = false;
        scene.clinicLabel = null;
        log.push(`摘除 clinic 跳转 ${zoneKey}/${scene.name}`);
      }
      if (CONTENT && candidate?.scenes.has(`${zoneKey}:${scene.scene_index}`)) {
        const next = candidate.scenes.get(`${zoneKey}:${scene.scene_index}`);
        for (const field of ['name', 'art', 'at', 'at_kind', 'at_pending', 'bt', 'text', 'clinicLabel']) {
          if (next[field] !== undefined) scene[field] = next[field];
        }
        if (next.clinic !== undefined) scene.clinic = next.clinic;
        log.push(`应用候选文案 ${zoneKey}/${scene.scene_index}`);
      }
    }
  }
  return { city, log };
}

function findReviewTerms(city) {
  const hits = [];
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      const here = path ? `${path}.${key}` : key;
      if (typeof value === 'string') {
        for (const term of REVIEW_TERMS) if (value.includes(term)) hits.push(`${here}: ${value}`);
      } else {
        walk(value, here);
      }
    }
  };
  walk(city, '');
  return hits;
}

function assertAbsent(city, cityId) {
  const dumped = JSON.stringify(city);
  const found = REQUIRED_ABSENT.filter((term) => dumped.includes(term));
  if (found.length) throw new Error(`${cityId} 清理后仍含禁用词: ${found.join(', ')}`);
}

const candidates = await loadCandidates();
let changedFiles = 0;
let changedCities = 0;

for (const cityId of CITY_IDS) {
  const path = resolve(publicDir, `${cityId}.json`);
  const city = JSON.parse(await readFile(path, 'utf8'));
  const { city: next, log } = transformCity(city, candidates[cityId]);
  const reviewHits = findReviewTerms(next);
  if (!log.length && !reviewHits.length) {
    console.log(`· ${cityId}: 无需改动`);
    continue;
  }
  changedCities += 1;
  console.log(`\n${cityId}:`);
  for (const line of log) console.log(`  - ${line}`);
  for (const line of reviewHits) console.log(`  ? 需人工确认: ${line}`);
  assertAbsent(next, cityId);
  if (!APPLY) continue;

  const backupPath = `${path}.pre-guangxi-cleanup-20261121.bak`;
  mkdirSync(resolve(backupPath, '..'), { recursive: true });
  if (!existsSync(backupPath)) await copyFile(path, backupPath);
  await writeFile(path, `${JSON.stringify(next, null, 2)}\n`);
  changedFiles += 1;
}

console.log(`\n模式：${APPLY ? (CONTENT ? 'apply + content' : 'apply') : 'dry-run'}`);
console.log(`涉及城市 ${changedCities} 个，写入文件 ${changedFiles} 个`);
if (!APPLY) console.log('（dry-run 未写入任何文件；确认无误后加 --apply 执行）');
console.log('提示：本脚本不触碰 clinic/backend/app/data/city_assets/*.json（独立权利门禁 schema）。');

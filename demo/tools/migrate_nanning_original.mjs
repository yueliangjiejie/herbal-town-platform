import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const sourceMap = resolve(root, 'demo/assets/nanning-original-v1.png');
const collisionPath = resolve(root, 'demo/assets/nanning-collision-v1.json');
const publicDir = resolve(root, 'ai-town/public/canvas-town/cities');
const publicManifestPath = resolve(publicDir, 'nanning.json');
const backendAssetPath = resolve(root, 'clinic/backend/app/data/city_assets/nanning.json');

const pointsByZone = {
  shuyuan: [
    ['三街两巷·本草书院', 290, 230, '从老南宁街巷、骑楼与饮食记忆出发，认识老友粉、药茶等地方文化。', '广西文旅厅：老南宁·三街两巷历史文化街区'],
    ['南宁孔庙·典籍廊', 340, 290, '以南宁孔庙博物馆为人文灵感，阅读典籍与地方草木故事。', '广西文旅厅：南宁孔庙博物馆'],
  ],
  baicaoyuan: [
    ['广西药用植物园·南方药圃', 620, 190, '了解药用植物资源保护、科普教育与南方特色植物；不提供个人用药建议。', '广西药用植物园公开资料'],
    ['青秀山·药香径', 690, 240, '以青秀山珍稀植物与绿城生态为灵感，观察四季草木变化。', '青秀山风景名胜旅游区公开资料'],
  ],
  jyiguan: [
    ['广西民族博物馆·壮乡食养馆', 970, 245, '从民族饮食文化进入小镇数字医馆；不代表景区设有医疗服务或合作项目。', '广西民族博物馆公开资料'],
    ['南宁园博园·八桂膳亭', 1030, 270, '从八桂园林文化进入体质学习工具；结果仅供学习并需专业人员复核。', '南宁园博园公开资料'],
  ],
  jiangbian: [
    ['邕江·水岸药膳廊', 590, 350, '沿邕江收集码头、桥梁与城市饮食记忆。', '南宁市文旅公开资料：百里秀美邕江'],
    ['民歌湖·草木听歌径', 760, 270, '把南宁民歌文化、滨水夜景与草木观察写进旅行手账。', '南宁市文旅公开资料：民歌湖'],
  ],
  yaopu: [
    ['南宁水街·百子柜', 900, 420, '从水街非遗美食与老南宁生活中认识食材名称、来源和安全边界。', '南宁市文旅公开资料：水街'],
    ['建政路·非遗食集', 980, 450, '记录传统饮食商圈与制作技艺，不展示未经审核的疗效宣传。', '南宁市文旅公开资料：建政路'],
  ],
  yaoshanguan: [
    ['五象湖·四季食养亭', 520, 620, '以五象湖公园为休憩灵感，按四季记录家常食材与餐桌故事。', '南宁市文旅公开资料：五象湖公园'],
    ['美丽南方·节气田园', 650, 690, '以特色种植、乡村休闲为灵感，建立节气食材观察手账。', '南宁市文旅公开资料：美丽南方'],
  ],
  yeshi: [
    ['扬美古镇·古埠药膳摊', 900, 650, '从古镇与古埠饮食记忆中收集家乡菜故事，不虚构历史或功效。', '南宁市江南区扬美古镇公开资料'],
    ['大明山·山野本草站', 1030, 650, '以大明山生态景观为灵感认识山野草木，只作自然与文化科普。', '南宁大明山风景旅游区公开资料'],
  ],
};

const collision = JSON.parse(await readFile(collisionPath, 'utf8'));
const manifest = JSON.parse(await readFile(publicManifestPath, 'utf8'));
manifest.walkable = collision.grid;
manifest.waters = [];
manifest.player = { startX: collision.player_start.x, startY: collision.player_start.y };
for (const [zoneId, points] of Object.entries(pointsByZone)) {
  const zone = manifest.zones[zoneId];
  zone.x = Math.round(points.reduce((sum, point) => sum + point[1], 0) / points.length);
  zone.y = Math.round(points.reduce((sum, point) => sum + point[2], 0) / points.length);
  points.forEach(([name, x, y, text, source], index) => {
    Object.assign(zone.scenes[index], { name, x, y, text, a: '资料来源', at: source, b: '内容边界', bt: '文化学习与饮食记录，不构成医疗建议' });
  });
}
await writeFile(publicManifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const backendAsset = JSON.parse(await readFile(backendAssetPath, 'utf8'));
backendAsset.walkable = collision.grid;
backendAsset.waters = [];
backendAsset.player = { startX: collision.player_start.x, startY: collision.player_start.y };
const nearestWalkable = (x, y) => {
  const originX = Math.floor(x / collision.tile_size);
  const originY = Math.floor(y / collision.tile_size);
  for (let radius = 0; radius < 12; radius += 1) {
    for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        const tileX = originX + offsetX;
        const tileY = originY + offsetY;
        if (collision.grid[tileY]?.[tileX] === 1) {
          return { x: tileX, y: tileY, pixelX: tileX * collision.tile_size + collision.tile_size / 2, pixelY: tileY * collision.tile_size + collision.tile_size / 2 };
        }
      }
    }
  }
  throw new Error(`No walkable tile near NPC position ${x},${y}`);
};
backendAsset.npcSpawns = backendAsset.npcSpawns.map((npc) => ({ ...npc, ...nearestWalkable(npc.pixelX, npc.pixelY) }));
const mapBytes = await readFile(sourceMap);
backendAsset.map_image_meta = {
  ...backendAsset.map_image_meta,
  sha256: createHash('sha256').update(mapBytes).digest('hex'),
  generator: 'Codex project original image generation',
  generation_prompt: 'Original pixel-art herbal garden town for Nanning, unified top-down view, traditional architecture, dense greenery and connected waterways',
  version: 'v2-2026-08-10',
  watermark_status: 'clear-pending-review',
};
await writeFile(backendAssetPath, `${JSON.stringify(backendAsset, null, 2)}\n`);

await copyFile(sourceMap, resolve(publicDir, 'nanning.png'));
await copyFile(sourceMap, resolve(publicDir, 'nanning_ticket.png'));
console.log('Nanning original map, collision grid and 14 collection points migrated.');

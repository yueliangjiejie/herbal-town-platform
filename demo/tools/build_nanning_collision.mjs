import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const tileSize = 32;
const width = 38;
const height = 26;
const grid = Array.from({ length: height }, () => Array(width).fill(0));

const paths = [
  [[650, 350], [590, 350], [520, 380], [440, 400], [390, 350], [340, 290], [290, 230]],
  [[440, 400], [350, 420], [260, 430]],
  [[440, 400], [400, 470], [370, 520], [300, 570]],
  [[400, 470], [460, 540], [520, 620], [580, 690], [650, 690]],
  [[650, 350], [680, 300], [690, 240], [620, 190]],
  [[680, 300], [760, 270], [850, 255], [970, 245], [1030, 270]],
  [[650, 350], [740, 370], [820, 400], [900, 420], [980, 450]],
  [[900, 420], [1000, 460], [1090, 510], [1100, 570], [1040, 620], [980, 650]],
  [[650, 690], [740, 690], [820, 665], [900, 650], [1030, 650]],
];

function carve(x, y, radius = 1) {
  const gx = Math.floor(x / tileSize);
  const gy = Math.floor(y / tileSize);
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1) grid[ny][nx] = 1;
    }
  }
}

for (const path of paths) {
  for (let index = 1; index < path.length; index += 1) {
    const [fromX, fromY] = path[index - 1];
    const [toX, toY] = path[index];
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance / 12));
    for (let step = 0; step <= steps; step += 1) {
      const ratio = step / steps;
      carve(fromX + (toX - fromX) * ratio, fromY + (toY - fromY) * ratio);
    }
  }
}

const output = resolve('demo/assets/nanning-collision-v1.json');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify({
  city_id: 'nanning',
  map_asset: 'nanning-original-v1.png',
  tile_size: tileSize,
  tiles_w: width,
  tiles_h: height,
  semantics: { 0: 'blocked', 1: 'walkable' },
  player_start: { x: 650, y: 350 },
  grid,
}, null, 2)}\n`);

console.log(`generated ${output}: ${grid.flat().filter(Boolean).length} walkable cells`);

import city from '../public/canvas-town/cities/nanning.json';

export const tilesetpath = '/town/canvas-town/cities/nanning.png';
export const tiledim = city.tileDim;
export const mapwidth = city.world.w / tiledim;
export const mapheight = city.world.h / tiledim;
export const tilesetpxw = city.world.w;
export const tilesetpxh = city.world.h;

export const bgtiles = [
  Array.from({ length: mapwidth }, (_, x) =>
    Array.from({ length: mapheight }, (_, y) => x + y * mapwidth),
  ),
];

// -1 means walkable. -2 is a collision-only cell and is not rendered.
export const objmap = [
  Array.from({ length: mapwidth }, (_, x) =>
    Array.from({ length: mapheight }, (_, y) => (city.walkable[y][x] ? -1 : -2)),
  ),
];

export const animatedsprites: never[] = [];

export const npcSpawns = [
  { name: '李时珍', x: 8, y: 6 },
  { name: '老药工', x: 18, y: 6 },
  { name: '节气食养师', x: 27, y: 14 },
  { name: '药膳掌柜', x: 19, y: 21 },
  { name: '经方医馆先生', x: 30, y: 6 },
  { name: '安全巡检官', x: 33, y: 18 },
];

export const humanSpawns = [
  { x: 20, y: 10 },
  { x: 21, y: 10 },
  { x: 22, y: 10 },
  { x: 23, y: 10 },
  { x: 20, y: 11 },
  { x: 21, y: 11 },
  { x: 22, y: 11 },
  { x: 23, y: 11 },
];

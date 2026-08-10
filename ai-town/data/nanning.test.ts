import * as map from './nanning';

describe('nanning realtime map', () => {
  test('matches the project city grid', () => {
    expect([map.mapwidth, map.mapheight, map.tiledim]).toEqual([38, 26, 32]);
    expect(map.bgtiles[0]).toHaveLength(38);
    expect(map.bgtiles[0][0]).toHaveLength(26);
    expect(map.objmap[0]).toHaveLength(38);
    expect(map.objmap[0][0]).toHaveLength(26);
  });

  test.each([...map.npcSpawns, ...map.humanSpawns])(
    'keeps spawn $x,$y inside a walkable non-water tile',
    ({ x, y }) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(map.mapwidth);
      expect(y).toBeLessThan(map.mapheight);
      expect(map.objmap[0][x][y]).toBe(-1);
    },
  );
});

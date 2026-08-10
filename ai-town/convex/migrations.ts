import { mutation } from './_generated/server';
import * as map from '../data/nanning';

export const migrateDefaultWorldToNanning = mutation({
  args: {},
  handler: async (ctx) => {
    const status = await ctx.db
      .query('worldStatus')
      .filter((q) => q.eq(q.field('isDefault'), true))
      .unique();
    if (!status) throw new Error('Default world not initialized');

    const world = await ctx.db.get(status.worldId);
    if (!world) throw new Error('Default world not found');
    const worldMap = await ctx.db
      .query('maps')
      .withIndex('worldId', (q) => q.eq('worldId', status.worldId))
      .unique();
    if (!worldMap) throw new Error('Default map not found');

    const descriptions = await ctx.db
      .query('playerDescriptions')
      .withIndex('worldId', (q) => q.eq('worldId', status.worldId))
      .collect();
    const nameByPlayer = new Map(descriptions.map((item) => [item.playerId, item.name]));
    const npcSpawnByName = new Map(map.npcSpawns.map((spawn) => [spawn.name, spawn]));
    let humanIndex = 0;
    const players = world.players.map((player) => {
      const { pathfinding: _pathfinding, ...rest } = player;
      const name = nameByPlayer.get(player.id);
      const npcSpawn = name ? npcSpawnByName.get(name) : undefined;
      const rawPosition = npcSpawn ?? map.humanSpawns[humanIndex++ % map.humanSpawns.length];
      const position = { x: rawPosition.x, y: rawPosition.y };
      return { ...rest, position, speed: 0 };
    });

    await ctx.db.patch(worldMap._id, {
      width: map.mapwidth,
      height: map.mapheight,
      tileSetUrl: map.tilesetpath,
      tileSetDimX: map.tilesetpxw,
      tileSetDimY: map.tilesetpxh,
      tileDim: map.tiledim,
      bgTiles: map.bgtiles,
      objectTiles: map.objmap,
      animatedSprites: map.animatedsprites,
    });
    await ctx.db.patch(world._id, { players });
    return { width: map.mapwidth, height: map.mapheight, players: players.length };
  },
});

import { mutation, query } from './_generated/server';
import * as map from '../data/nanning';

function isWalkable(x: number, y: number) {
  const tileX = Math.floor(x);
  const tileY = Math.floor(y);
  return tileX >= 0 && tileY >= 0 && tileX < map.mapwidth && tileY < map.mapheight && map.objmap[0][tileX][tileY] === -1;
}

export const migrateDefaultWorldToNanning = mutation({
  args: {},
  handler: async (ctx) => {
    const status = await ctx.db
      .query('worldStatus')
      .filter((q) => q.eq(q.field('isDefault'), true))
      .unique();
    if (!status) throw new Error('Default world not initialized');
    const engine = await ctx.db.get(status.engineId);
    if (!engine) throw new Error('Default engine not found');
    if (engine.running) throw new Error('Stop the world engine before migrating the map');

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
      if (!isWalkable(position.x, position.y)) {
        throw new Error(`Spawn ${position.x},${position.y} is outside the walkable non-water area`);
      }
      return { ...rest, position, speed: 0 };
    });
    const agents = world.agents.map((agent) => {
      const { inProgressOperation: _inProgressOperation, toRemember: _toRemember, ...rest } = agent;
      return rest;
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
    await ctx.db.patch(world._id, { players, agents, conversations: [] });
    return { width: map.mapwidth, height: map.mapheight, players: players.length };
  },
});

export const validateDefaultWorldOnNanning = query({
  args: {},
  handler: async (ctx) => {
    const status = await ctx.db
      .query('worldStatus')
      .filter((q) => q.eq(q.field('isDefault'), true))
      .unique();
    if (!status) throw new Error('Default world not initialized');
    const world = await ctx.db.get(status.worldId);
    if (!world) throw new Error('Default world not found');
    const descriptions = await ctx.db
      .query('playerDescriptions')
      .withIndex('worldId', (q) => q.eq('worldId', status.worldId))
      .collect();
    const nameByPlayer = new Map(descriptions.map((item) => [item.playerId, item.name]));
    const players = world.players.map((player) => ({
      id: player.id,
      name: nameByPlayer.get(player.id) ?? (player.human ? '真人游客' : '未命名 NPC'),
      human: Boolean(player.human),
      position: player.position,
      inBounds: player.position.x >= 0 && player.position.y >= 0 && player.position.x < map.mapwidth && player.position.y < map.mapheight,
      walkableNonWater: isWalkable(player.position.x, player.position.y),
    }));
    return {
      status: status.status,
      width: map.mapwidth,
      height: map.mapheight,
      valid: players.every((player) => player.inBounds && player.walkableNonWater),
      players,
    };
  },
});

import { Player, playerInputs } from './player';
import { nearestOpenNeighbor } from './movement';
import { WorldMap } from './worldMap';
import type { Game } from './game';

function openMap(width = 6, height = 6) {
  return new WorldMap({
    width,
    height,
    tileSetUrl: '',
    tileSetDimX: width,
    tileSetDimY: height,
    tileDim: 1,
    bgTiles: [],
    objectTiles: [
      Array.from({ length: width }, () => Array.from({ length: height }, () => -1)),
    ],
    animatedSprites: [],
  });
}

test('chooses an open tile next to the visitor instead of the occupied visitor tile', () => {
  const mover = new Player({
    id: 'p:1',
    position: { x: 0, y: 2 },
    facing: { dx: 1, dy: 0 },
    speed: 0,
    lastInput: 0,
  });
  const visitor = new Player({
    id: 'p:2',
    human: 'browser:visitor',
    position: { x: 2, y: 2 },
    facing: { dx: -1, dy: 0 },
    speed: 0,
    lastInput: 0,
  });
  const blocker = new Player({
    id: 'p:3',
    position: { x: 1, y: 2 },
    facing: { dx: 1, dy: 0 },
    speed: 0,
    lastInput: 0,
  });
  const game = {
    world: { players: new Map([mover, visitor, blocker].map((player) => [player.id, player])) },
    worldMap: openMap(),
  } as unknown as Game;

  const destination = nearestOpenNeighbor(game, 1000, mover, visitor);

  expect(destination).toEqual({ x: 2, y: 3 });
  if (!destination) throw new Error('expected an open conversation tile');
  expect(Math.hypot(destination.x - visitor.position.x, destination.y - visitor.position.y)).toBe(1);
});

test('a visitor movement input refreshes the active session timestamp', () => {
  const visitor = new Player({
    id: 'p:1',
    human: 'browser:visitor',
    position: { x: 2, y: 2 },
    facing: { dx: 1, dy: 0 },
    speed: 0,
    lastInput: 0,
  });
  const game = {
    world: { players: new Map([[visitor.id, visitor]]) },
    worldMap: openMap(),
  } as unknown as Game;

  playerInputs.moveTo.handler(game, 4321, { playerId: visitor.id, destination: null });

  expect(visitor.lastInput).toBe(4321);
});

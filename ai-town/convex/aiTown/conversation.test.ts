import { Conversation, conversationInputs } from './conversation';
import { Player } from './player';
import type { Game } from './game';

test.each([
  ['browser:visitor', undefined, 'walkingOver'],
  [undefined, undefined, 'walkingOver'],
  ['browser:visitor', 'browser:other', 'walkingOver'],
])('distant conversation %s / %s becomes %s', (firstHuman, secondHuman, expected) => {
  const players = [firstHuman, secondHuman].map((human, index) => new Player({
    id:`p:${index+1}`,human,position:{x:index*30,y:0},facing:{dx:1,dy:0},speed:0,lastInput:0,
  }));
  const conversation = new Conversation({
    id:'c:1',creator:'p:1',created:0,numMessages:0,
    participants:players.map(player=>({playerId:player.id,invited:0,status:{kind:'walkingOver'}})),
  });
  const game={world:{players:new Map(players.map(player=>[player.id,player]))}} as unknown as Game;
  conversation.tick(game,1000);
  expect([...conversation.participants.values()].map(member=>member.status.kind)).toEqual([expected,expected]);
  expect(players.map(player=>player.position)).toEqual([{x:0,y:0},{x:30,y:0}]);
});

test('participants face each other after walking close enough to talk', () => {
  const players = [
    new Player({
      id: 'p:1',
      human: 'browser:visitor',
      position: { x: 0, y: 0 },
      facing: { dx: 0, dy: 1 },
      speed: 0,
      lastInput: 0,
    }),
    new Player({
      id: 'p:2',
      position: { x: 1, y: 0 },
      facing: { dx: 0, dy: -1 },
      speed: 0,
      lastInput: 0,
    }),
  ];
  const conversation = new Conversation({
    id: 'c:1',
    creator: 'p:1',
    created: 0,
    numMessages: 0,
    participants: players.map((player) => ({
      playerId: player.id,
      invited: 0,
      status: { kind: 'participating', started: 1 },
    })),
  });
  const game = {
    world: { players: new Map(players.map((player) => [player.id, player])) },
  } as unknown as Game;

  conversation.tick(game, 1000);

  expect(players[0].facing.dx).toBe(1);
  expect(players[0].facing.dy).toBe(0);
  expect(players[1].facing.dx).toBe(-1);
  expect(players[1].facing.dy).toBeCloseTo(0);
});

test('ending an already-finished conversation is idempotent and refreshes visitor activity', () => {
  const visitor = new Player({
    id: 'p:1',
    human: 'browser:visitor',
    position: { x: 0, y: 0 },
    facing: { dx: 1, dy: 0 },
    speed: 0,
    lastInput: 0,
  });
  const game = {
    world: {
      players: new Map([[visitor.id, visitor]]),
      conversations: new Map(),
    },
  } as unknown as Game;

  expect(
    conversationInputs.leaveConversation.handler(game, 5678, {
      playerId: visitor.id,
      conversationId: 'c:99',
    }),
  ).toBeNull();
  expect(visitor.lastInput).toBe(5678);
});

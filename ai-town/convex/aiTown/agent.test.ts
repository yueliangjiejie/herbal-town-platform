import { Agent, shouldAgentLeaveConversation } from './agent';
import { Player } from './player';
import type { Game } from './game';
import { jest } from '@jest/globals';

test('autonomous NPC invitations do not interrupt a visitor choosing whom to talk to', () => {
  const agent = new Agent({id:'a:1',playerId:'p:1'});
  const players = [1,2,3].map(i => new Player({
    id:`p:${i}`,position:{x:i,y:1},facing:{dx:1,dy:0},speed:0,lastInput:0,
    ...(i === 3 ? {human:'browser:test'} : {}),
  }));
  const scheduleOperation = jest.fn();
  const game = {
    worldId:'test',world:{players:new Map(players.map(p=>[p.id,p])),conversations:new Map(),playerConversation:()=>undefined},
    worldMap:{serialize:()=>({})},allocId:()=> 'o:1',scheduleOperation,
  } as unknown as Game;
  agent.tick(game,1000);
  expect(scheduleOperation).toHaveBeenCalledWith('agentDoSomething',expect.objectContaining({
    otherFreePlayers:[expect.objectContaining({id:'p:2'})],
  }));
});

describe('shouldAgentLeaveConversation', () => {
  it('does not make an NPC abruptly end a visitor conversation', () => {
    expect(shouldAgentLeaveConversation(0, 20 * 60_000, 20, true)).toBe(false);
  });

  it('still bounds autonomous NPC conversations', () => {
    expect(shouldAgentLeaveConversation(0, 20 * 60_000, 2, false)).toBe(true);
    expect(shouldAgentLeaveConversation(0, 1_000, 9, false)).toBe(true);
  });
});

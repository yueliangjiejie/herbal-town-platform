import { shouldAgentLeaveConversation } from './agent';

describe('shouldAgentLeaveConversation', () => {
  it('does not make an NPC abruptly end a visitor conversation', () => {
    expect(shouldAgentLeaveConversation(0, 20 * 60_000, 20, true)).toBe(false);
  });

  it('still bounds autonomous NPC conversations', () => {
    expect(shouldAgentLeaveConversation(0, 20 * 60_000, 2, false)).toBe(true);
    expect(shouldAgentLeaveConversation(0, 1_000, 9, false)).toBe(true);
  });
});

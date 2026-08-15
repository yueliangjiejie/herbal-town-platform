import { autonomousNpcMessage, shouldUsePaidModel } from './autonomousConversation';

describe('autonomous NPC conversations', () => {
  test('only conversations with a human may use the paid model', () => {
    expect(shouldUsePaidModel(undefined)).toBe(false);
    expect(shouldUsePaidModel('visitor-token')).toBe(true);
  });

  test('NPC to NPC messages are generated locally', () => {
    expect(autonomousNpcMessage('李时珍', '老药工', 'start', 'message-1')).toContain('老药工');
    expect(autonomousNpcMessage('李时珍', '老药工', 'continue', 'message-2')).not.toHaveLength(0);
  });
});

import { autonomousNpcMessage, shouldUsePaidModel } from './autonomousConversation';

describe('autonomous NPC conversations', () => {
  test('only conversations with a human may use the paid model', () => {
    expect(shouldUsePaidModel(undefined)).toBe(false);
    expect(shouldUsePaidModel('visitor-token')).toBe(true);
  });

  test('local templates never trip the NPC safety filter', () => {
    const names = ['李时珍', '老药工'];
    for (const type of ['start', 'continue', 'leave'] as const) {
      for (const seed of ['s1', 's2', 's3', 's4', 's5']) {
        const text = autonomousNpcMessage(names[0], names[1], type, seed);
        expect(text).not.toMatch(/诊断为|处方|开方|每日服用|连续服用|治疗|治愈|替代药物/);
        expect(text).not.toMatch(/\d+(?:\.\d+)?\s*(?:克|毫克|g|mg|毫升|ml)/i);
      }
    }
  });


  test('NPC to NPC messages are generated locally', () => {
    expect(autonomousNpcMessage('李时珍', '老药工', 'start', 'message-1')).toContain('老药工');
    expect(autonomousNpcMessage('李时珍', '老药工', 'continue', 'message-2')).not.toHaveLength(0);
  });
});

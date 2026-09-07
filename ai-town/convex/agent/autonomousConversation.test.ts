import {
  autonomousNpcMessage,
  conversationGenerationMode,
  degradedHumanNpcReply,
  DEGRADED_REPLY_SUFFIX,
} from './autonomousConversation';

describe('degraded human-NPC replies', () => {
  test('template reply carries the explicit degradation marker', () => {
    const reply = degradedHumanNpcReply('李时珍', '游客小月', 'continue', 'seed-1');
    expect(reply.endsWith(DEGRADED_REPLY_SUFFIX)).toBe(true);
    expect(reply).toContain('回复暂时没能完成');
    expect(reply).not.toContain('这倒提醒了我');
    expect(reply).not.toContain('我也赞同');
  });

  test('degraded start replies still address the visitor by name', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      expect(degradedHumanNpcReply('老药工', '阿月', 'start', seed).startsWith('阿月')).toBe(true);
    }
  });

  test('degraded replies never trip the NPC safety filter', () => {
    for (const type of ['start', 'continue', 'leave'] as const) {
      for (const seed of ['s1', 's2', 's3']) {
        const text = degradedHumanNpcReply('李时珍', '游客', type, seed);
        expect(text).not.toMatch(/诊断为|处方|开方|每日服用|连续服用|治疗|治愈|替代药物/);
        expect(text).not.toMatch(/\d+(?:\.\d+)?\s*(?:克|毫克|g|mg|毫升|ml)/i);
      }
    }
  });
});

describe('autonomous NPC conversations', () => {
  test('paid model calls are reserved for conversations with a human', () => {
    expect(conversationGenerationMode(true)).toBe('model');
    expect(conversationGenerationMode(false)).toBe('local-template');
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


  test('local templates power NPC-NPC background conversations', () => {
    expect(autonomousNpcMessage('李时珍', '老药工', 'start', 'message-1')).toContain('老药工');
    expect(autonomousNpcMessage('李时珍', '老药工', 'continue', 'message-2')).not.toHaveLength(0);
  });
});

import { autonomousNpcMessage, degradedHumanNpcReply } from './autonomousConversation';

describe('conversation fallbacks', () => {
  test('human fallback is explicit and does not pretend to answer the question', () => {
    const reply = degradedHumanNpcReply('李时珍', '游客小月', 'continue', 'seed-1');
    expect(reply).toContain('NPC 智能服务暂时降级');
    expect(reply).not.toContain('网络繁忙，简答');
    expect(reply).not.toContain('这倒提醒了我');
  });

  test('fallback replies never trip the NPC safety filter', () => {
    for (const type of ['start', 'continue', 'leave'] as const) {
      const texts = [
        degradedHumanNpcReply('李时珍', '游客', type, 'seed'),
        autonomousNpcMessage('李时珍', '老药工', type, 'seed'),
      ];
      for (const text of texts) {
        expect(text).not.toMatch(/诊断为|处方|开方|每日服用|连续服用|治疗|治愈|替代药物/);
        expect(text).not.toMatch(/\d+(?:\.\d+)?\s*(?:克|毫克|g|mg|毫升|ml)/i);
      }
    }
  });

  test('local NPC templates remain available only as a failure fallback', () => {
    expect(autonomousNpcMessage('李时珍', '老药工', 'start', 'message-1')).toContain('老药工');
    expect(autonomousNpcMessage('李时珍', '老药工', 'continue', 'message-2')).not.toHaveLength(0);
  });
});

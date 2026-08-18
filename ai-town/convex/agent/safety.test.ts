import { enforceNpcSafety, sanitizeGarbledAscii } from './safety';

describe('enforceNpcSafety', () => {
  it('keeps ordinary cultural learning replies', () => {
    expect(enforceNpcSafety('山药在传统食养文化中很常见。')).toBe('山药在传统食养文化中很常见。');
  });

  it('blocks executable dosage and treatment instructions', () => {
    expect(enforceNpcSafety('加入黑芝麻25克，每日服用两次。')).toContain('不能在小镇中直接给出');
  });

  it('blocks efficacy guarantees about food therapy', () => {
    expect(enforceNpcSafety('这道药膳包治咳嗽，坚持吃就能好。')).toContain('不能在小镇中直接给出');
    expect(enforceNpcSafety('这个汤确实能治好咳嗽。')).toContain('不能在小镇中直接给出');
  });

  it('keeps hedged traditional-theory phrasing', () => {
    expect(enforceNpcSafety('传统上认为杏仁有助于润肺，适合秋季食养文化学习。')).toBe(
      '传统上认为杏仁有助于润肺，适合秋季食养文化学习。',
    );
  });
});

describe('sanitizeGarbledAscii', () => {
  it('removes long ascii runs embedded in chinese text', () => {
    expect(sanitizeGarbledAscii('需仔细甄别以免混入野 CLLocation。')).toBe('需仔细甄别以免混入野。');
    expect(sanitizeGarbledAscii('ConvexContainer 会影响鉴别')).toBe('会影响鉴别');
  });

  it('keeps short legitimate tokens', () => {
    expect(sanitizeGarbledAscii('可用 NPC 或 AI 标签检索，支持 WASD 移动。')).toBe(
      '可用 NPC 或 AI 标签检索，支持 WASD 移动。',
    );
  });
});

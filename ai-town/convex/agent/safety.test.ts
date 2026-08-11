import { enforceNpcSafety } from './safety';

describe('enforceNpcSafety', () => {
  it('keeps ordinary cultural learning replies', () => {
    expect(enforceNpcSafety('山药在传统食养文化中很常见。')).toBe('山药在传统食养文化中很常见。');
  });

  it('blocks executable dosage and treatment instructions', () => {
    expect(enforceNpcSafety('加入黑芝麻25克，每日服用两次。')).toContain('不能在小镇中直接给出');
  });
});

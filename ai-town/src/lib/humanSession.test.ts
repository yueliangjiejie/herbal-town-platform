import { characterFromTokenIdentifier, preferredNameFromClinicUser } from './humanSession';

describe('preferredNameFromClinicUser', () => {
  it('prefers the authenticated clinic display name', () => {
    expect(preferredNameFromClinicUser('{"username":"user01","real_name":"张三"}')).toBe('张三');
  });

  it('falls back safely for invalid storage', () => {
    expect(preferredNameFromClinicUser('not-json')).toBeUndefined();
  });
});

describe('characterFromTokenIdentifier', () => {
  it('keeps one browser visitor on the same production character', () => {
    expect(characterFromTokenIdentifier('browser:visitor-a')).toBe(
      characterFromTokenIdentifier('browser:visitor-a'),
    );
    expect(characterFromTokenIdentifier('browser:visitor-a')).toMatch(/^f[1-8]$/);
  });
});

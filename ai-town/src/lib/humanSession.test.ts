import { preferredNameFromClinicUser } from './humanSession';

describe('preferredNameFromClinicUser', () => {
  it('prefers the authenticated clinic display name', () => {
    expect(preferredNameFromClinicUser('{"username":"user01","real_name":"张三"}')).toBe('张三');
  });

  it('falls back safely for invalid storage', () => {
    expect(preferredNameFromClinicUser('not-json')).toBeUndefined();
  });
});

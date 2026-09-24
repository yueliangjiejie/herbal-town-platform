import { characterFromTokenIdentifier, getHumanSession } from './humanSession';

describe('getHumanSession 隐私默认', () => {
  it('默认昵称匿名，不自动带出医馆账号的 real_name', () => {
    localStorage.setItem('user', JSON.stringify({ username: 'user01', real_name: '张三' }));
    localStorage.removeItem('herbal-town-human-session');
    const session = getHumanSession();
    expect(session.name).toMatch(/^游客[0-9A-F]{4}$/);
    expect(session.name).not.toContain('张三');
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

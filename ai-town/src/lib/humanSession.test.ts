import { characterFromTokenIdentifier, getHumanSession } from './humanSession';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: new MemoryStorage(),
  });
});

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

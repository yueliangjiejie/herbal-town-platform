import { verifyAdminToken } from './llmSettings';
import { createHmac } from 'crypto';

const SECRET = 'test-jwt-secret';
const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
});

afterEach(() => {
  process.env = { ...originalEnv };
});

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signToken(payload: Record<string, unknown>, secret = SECRET): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const signature = b64url(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${signature}`;
}

test('accepts a valid admin token signed with the shared secret', async () => {
  const token = signToken({ sub: '1', role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 });
  await expect(verifyAdminToken(token)).resolves.toEqual({ role: 'admin', sub: '1' });
});

test('accepts the operator role', async () => {
  const token = signToken({ sub: '7', role: 'operator', exp: Math.floor(Date.now() / 1000) + 600 });
  await expect(verifyAdminToken(token)).resolves.toMatchObject({ role: 'operator' });
});

test('rejects an expired token', async () => {
  const token = signToken({ sub: '1', role: 'admin', exp: Math.floor(Date.now() / 1000) - 10 });
  await expect(verifyAdminToken(token)).rejects.toThrow('登录已过期');
});

test('rejects a token without an expiry', async () => {
  const token = signToken({ sub: '1', role: 'admin' });
  await expect(verifyAdminToken(token)).rejects.toThrow('缺少有效期');
});

test('rejects a token without a subject', async () => {
  const token = signToken({ role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 });
  await expect(verifyAdminToken(token)).rejects.toThrow('缺少用户身份');
});

test('rejects a regular user role', async () => {
  const token = signToken({ sub: '2', role: 'user', exp: Math.floor(Date.now() / 1000) + 600 });
  await expect(verifyAdminToken(token)).rejects.toThrow('管理员或运营角色');
});

test('rejects a tampered payload', async () => {
  const token = signToken({ sub: '2', role: 'user', exp: Math.floor(Date.now() / 1000) + 600 });
  const [, payload] = token.split('.');
  const forged = b64url(JSON.stringify({ sub: '2', role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 }));
  await expect(verifyAdminToken(`${token.split('.')[0]}.${forged}.${payload}`)).rejects.toThrow(
    '登录凭证校验失败',
  );
});

test('rejects a token signed with a different secret', async () => {
  const token = signToken(
    { sub: '1', role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 },
    'attacker-secret',
  );
  await expect(verifyAdminToken(token)).rejects.toThrow('登录凭证校验失败');
});

test('rejects malformed base64url segments', async () => {
  await expect(verifyAdminToken('bad+.payload.signature')).rejects.toThrow('无效的登录凭证');
});

test('fails clearly when JWT_SECRET is not synced to Convex', async () => {
  delete process.env.JWT_SECRET;
  const token = signToken({ sub: '1', role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 });
  await expect(verifyAdminToken(token)).rejects.toThrow('JWT_SECRET');
});

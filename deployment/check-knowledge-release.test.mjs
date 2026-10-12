import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-knowledge-release.mjs', import.meta.url));

function runGate(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { env });
    let stdout = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(JSON.parse(stdout)) : reject(new Error(stdout)));
  });
}

test('empty signed batch permits site deploy but never knowledge release', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'town-knowledge-gate-'));
  const server = createServer((_request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ data: { cards: [] } }));
  });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    await mkdir(path.join(dir, 'dist', 'knowledge'), { recursive: true });
    await writeFile(path.join(dir, 'food.json'), '{"cards":[]}');
    const env = { ...process.env,
      CITY_PAGES_API: `http://127.0.0.1:${server.address().port}`,
      CITY_PAGES_DIST: path.join(dir, 'dist'),
      CITY_PAGES_FOOD_CARDS: path.join(dir, 'food.json'),
      NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
    const empty = await runGate(env);
    assert.equal(empty.eligible, false);
    assert.equal(empty.site_safe, true);
    await mkdir(path.join(dir, 'dist', 'knowledge', 'unexpected'));
    await writeFile(path.join(dir, 'dist', 'knowledge', 'unexpected', 'index.html'), '<h1>unreviewed</h1>');
    const mismatch = await runGate(env);
    assert.equal(mismatch.eligible, false);
    assert.equal(mismatch.site_safe, false);
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

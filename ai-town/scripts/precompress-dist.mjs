import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { promisify } from 'node:util';

const DIST = path.resolve(process.cwd(), 'dist');
const TEXT_EXTENSIONS = new Set(['.css', '.html', '.js', '.json', '.md', '.svg', '.txt', '.xml']);
const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(file) : [file];
  }));
  return nested.flat();
}

const candidates = (await filesUnder(DIST)).filter((file) => TEXT_EXTENSIONS.has(path.extname(file)));
let compressed = 0;
for (const file of candidates) {
  const input = await readFile(file);
  if (input.length < 1024) continue;
  const [br, gz] = await Promise.all([
    brotli(input, { params: { [constants.BROTLI_PARAM_QUALITY]: 7 } }),
    gzipAsync(input, { level: 9 }),
  ]);
  await Promise.all([writeFile(`${file}.br`, br), writeFile(`${file}.gz`, gz)]);
  compressed += 1;
}

console.log(`[precompress] 已为 ${compressed} 个文本资源生成 br/gz，Caddy 可直接发送，无需请求时压缩。`);

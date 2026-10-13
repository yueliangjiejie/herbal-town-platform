/**
 * 发布流水线的作业顺序不变量断言。
 *
 * 背景：`deploy` 上传的是**未过滤**产物（含未签核知识卡页、含知识卡库首页的 sitemap），
 * `withdraw-unapproved-pages` 才把它过滤成合规终态；两者写同一批线上文件
 * （`ai-town/dist/knowledge/`、`sitemap.xml`、`index.md`、静态页）。一旦退化成并行，
 * 最终线上状态取决于写入交错顺序 —— 2026-10-13 实测产出过混合态（知识卡库首页 = 未过滤、
 * sitemap = 已撤回），同一写入者不可能产出该组合。
 *
 * 证据与机制：`diag-output/GEO-发布流水线竞态-知识卡库首页与sitemap状态不一致-20261013.md`
 *
 * 本文件刻意**不引入 YAML 依赖**：CI 里没有仓库级 node_modules（各作业只在自己的子目录
 * 跑 `npm ci`），bare import 解析不到。因此用一个只覆盖本仓库工作流形态的最小结构读取器
 * （2 空格缩进的作业名、4 空格的作业属性、块标量跳过），并自带一组解析器自测。
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const WORKFLOW_PATH = new URL('../.github/workflows/deploy-production.yml', import.meta.url);

/**
 * 从工作流正文里读出 `jobs.<name> -> 该作业的顶层属性`。
 * 只保留**恰好 4 空格缩进**的键，并跳过块标量（`run: |` 等）的内容行，
 * 这样 `steps` 内部的键、`env`/`environment` 的嵌套映射都不会被误读成作业属性。
 */
export function readJobs(text) {
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''));
  const jobsIndex = lines.findIndex((line) => /^jobs:\s*$/.test(line));
  assert.notEqual(jobsIndex, -1, '工作流里找不到顶层 `jobs:` 键');

  const jobs = new Map();
  let current = null;
  let blockIndent = -1;

  for (let i = jobsIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) break; // 离开 jobs 区块

    if (blockIndent >= 0) {
      if (indent > blockIndent) continue; // 块标量内容，丢弃
      blockIndent = -1;
    }

    if (indent === 2) {
      const jobName = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
      if (jobName) {
        current = jobName[1];
        jobs.set(current, new Map());
        continue;
      }
    }

    if (indent === 4 && current) {
      const property = /^ {4}([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
      if (!property) continue;
      const [, key, rawValue] = property;
      const value = rawValue.trim();
      if (/^[|>][+-]?$/.test(value)) {
        blockIndent = indent; // 块标量：其后更深的行全部丢弃
        jobs.get(current).set(key, '');
        continue;
      }
      jobs.get(current).set(key, value);
    }
  }

  return jobs;
}

/** `needs: [a, b]`（流式列表）→ ['a', 'b']；块式列表或空值会显式报错，避免静默返回空数组。 */
export function readNeeds(job, jobName) {
  const raw = job.get('needs');
  assert.ok(raw !== undefined, `作业 ${jobName} 应显式声明 needs`);
  assert.match(
    raw,
    /^\[.*\]$/,
    `作业 ${jobName} 的 needs 必须是流式列表（如 [build, deploy]），实际为 ${JSON.stringify(raw)}；` +
      '若改成块式列表，请同步扩展本测试的解析器',
  );
  return raw
    .slice(1, -1)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

test('工作流结构读取器能正确读出作业名、needs 与块标量后的属性', () => {
  const jobs = readJobs(
    [
      'name: demo',
      'on: push',
      'jobs:',
      '  first:',
      '    runs-on: ubuntu-latest',
      '    needs: [build]',
      '    steps:',
      '      - name: a',
      '        run: |',
      '          echo hello',
      '          if: not a real property',
      '    if: always()',
      '  second:',
      '    runs-on: ubuntu-latest',
      '    needs: [build, first]',
      '    environment: production',
      '',
    ].join('\n'),
  );

  assert.deepEqual([...jobs.keys()], ['first', 'second']);
  assert.deepEqual(readNeeds(jobs.get('first'), 'first'), ['build']);
  assert.deepEqual(readNeeds(jobs.get('second'), 'second'), ['build', 'first']);
  // 块标量里的 `if:` 不能被当成作业属性
  assert.equal(jobs.get('first').get('if'), 'always()');
  assert.equal(jobs.get('second').get('environment'), 'production');
  // steps 内部的键不能泄漏到作业属性层
  assert.equal(jobs.get('first').get('run'), undefined);
  assert.equal(jobs.get('first').get('name'), undefined);
});

test('撤回作业串行排在 deploy 之后，不再与 deploy 并行写同一批线上文件', async () => {
  const jobs = readJobs(await readFile(WORKFLOW_PATH, 'utf8'));
  const withdraw = jobs.get('withdraw-unapproved-pages');
  const deploy = jobs.get('deploy');

  assert.ok(withdraw, '工作流里应有 withdraw-unapproved-pages 作业');
  assert.ok(deploy, '工作流里应有 deploy 作业');

  const withdrawNeeds = readNeeds(withdraw, 'withdraw-unapproved-pages');
  assert.ok(
    withdrawNeeds.includes('deploy'),
    `withdraw-unapproved-pages 的 needs 必须包含 deploy（否则退回并行写同一批线上文件），实际为 ${JSON.stringify(withdrawNeeds)}`,
  );

  const deployNeeds = readNeeds(deploy, 'deploy');
  assert.ok(
    !deployNeeds.includes('withdraw-unapproved-pages'),
    'deploy 不能反过来依赖 withdraw（会构成环）',
  );

  // 其余依赖关系保持不变：撤回作业仍只在「构建/后端/门禁均成功」的批次里跑。
  for (const required of ['build', 'backend', 'knowledge-release-gate']) {
    assert.ok(
      withdrawNeeds.includes(required),
      `withdraw-unapproved-pages 仍应依赖 ${required}，实际为 ${JSON.stringify(withdrawNeeds)}`,
    );
  }
});

test('撤回作业的触发条件在 deploy 失败时仍然成立', async () => {
  const jobs = readJobs(await readFile(WORKFLOW_PATH, 'utf8'));
  const condition = jobs.get('withdraw-unapproved-pages').get('if') ?? '';

  assert.match(
    condition,
    /!cancelled\(\)|always\(\)/,
    'if 里必须带 !cancelled()（或 always()）：deploy 的失败可能发生在目录切换之后，' +
      '那时线上正带着未过滤产物，撤回作业必须照跑兜底',
  );

  assert.doesNotMatch(
    condition,
    /needs\.deploy\.result\s*==\s*'success'/,
    "不能把条件写成 needs.deploy.result == 'success'：site_safe == 'false' 时 deploy 会被跳过，" +
      '而撤回作业恰恰是那时唯一该跑的作业，写成 == \'success\' 会让这条安全路径失效',
  );

  // 门禁条件不能被顺序修正顺手删掉。
  assert.match(condition, /api_reachable\s*==\s*'true'/, '撤回作业仍必须要求知识卡发布 API 可达');
  assert.match(condition, /eligible\s*!=\s*'true'/, '撤回作业仍必须只在非 eligible 批次执行');
  assert.match(
    condition,
    /github\.ref\s*==\s*'refs\/heads\/main'/,
    '撤回作业仍必须限定在 main 分支',
  );

  // 显式禁止「先失败再撤回」的另一种退化写法：只加 needs 不加 always/!cancelled 时，
  // deploy 一失败（或 site_safe 为 false 被跳过）撤回作业就会静默消失。
  assert.match(
    condition,
    /needs\.build\.result\s*==\s*'success'/,
    '撤回作业应显式要求 build 成功（原行为：build 失败时不撤回）',
  );
});

// 本机生产等价预览（./dev.sh preview）的无头回归脚本。
//
// 覆盖点：
//   1. 季节挑战意向：未勾选确认时点击“登录后登记”就地提示、不跳转；勾选后带 source 参数跳登录
//   2. 家乡药膳记录：提交成功/未勾选版权时的按钮旁可见反馈（.food-memory-form-notice）
//   3. NPC 输出护栏：自动对话抽样无 ASCII 乱码、无疗效保证词
//
// 依赖：node 22+、playwright-core（npm i playwright-core，浏览器用本机
// ~/Library/Caches/ms-playwright 缓存的 Chromium）、./dev.sh preview 已启动。
// 无 GPU 环境需 SwiftShader 软渲染参数（脚本已内置）。
// 运行：node scripts/preview-regression.js（全部通过输出 7/7 passed，退出码 0）

// 修复回归验证：修复4（意向勾选前置）、修复3（药膳表单反馈）、修复5（NPC 输出护栏）
// 前置：./dev.sh preview 已启动（8088 网关 / 8000 API / 3210 Convex）
const { chromium } = require('playwright-core');
const os = require('os');
const path = require('path');
const fs = require('fs');

function findChromium() {
  const base = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  for (const dir of fs.readdirSync(base)) {
    if (!dir.startsWith('chromium-') || dir.includes('headless')) continue;
    for (const sub of ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-linux/chrome']) {
      const p = path.join(base, dir, sub);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error('no cached chromium found');
}

const SHOT = '/Users/yguyg/Codex实操案例 20260713/本草纲目药膳小镇/gui-test-screenshots';
const BASE = 'http://127.0.0.1:8088';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.setDefaultTimeout(10000);

  // ---------- 修复4：未登录、未勾选 → 就地提示，不跳转 ----------
  await page.goto(`${BASE}/town/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: '登录后登记' }).click();
  await page.waitForTimeout(800);
  const statusAfterClick = await page.getByRole('status').allTextContents();
  const urlAfterClick = page.url();
  report('fix4-no-consent-blocks-redirect',
    urlAfterClick.includes('/town/') && statusAfterClick.some((t) => t.includes('请先确认')),
    `url=${urlAfterClick}, status=${JSON.stringify(statusAfterClick)}`);

  // 勾选 + 填写联系方式后再点 → 应跳转登录（带回跳参数）
  await page.getByRole('textbox', { name: '通知联系方式' }).fill('test@example.com');
  await page.getByRole('checkbox', { name: /我理解当前不会扣款/ }).check();
  await page.getByRole('button', { name: '登录后登记' }).click();
  await page.waitForTimeout(1500);
  report('fix4-consent-then-login-redirect',
    page.url().includes('/clinic/login') && page.url().includes('source=seasonal-challenge'),
    `url=${page.url()}`);

  // ---------- 登录 guitest816 ----------
  await page.getByRole('textbox', { name: '用户名' }).fill('guitest816');
  await page.getByRole('textbox', { name: '密码', exact: true }).fill('test123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForTimeout(2000);
  report('login-ok', page.url().includes('/town/'), `url=${page.url()}`);

  // ---------- 修复3：药膳表单提交后的就地可见反馈 ----------
  await page.getByRole('textbox', { name: '家乡城市' }).fill('南宁');
  await page.getByRole('textbox', { name: '药膳名称' }).fill('回归测试·莲子百合粥');
  await page.getByRole('textbox', { name: '家乡故事' }).fill('回归测试数据：验证提交反馈可见性。');
  await page.getByRole('textbox', { name: '主要食材' }).fill('莲子、百合');
  await page.getByRole('textbox', { name: '制作步骤' }).fill('莲子百合加水同煮。');
  await page.getByRole('textbox', { name: '节气 / 场景' }).fill('处暑、家庭晚餐');
  await page.getByRole('checkbox', { name: '我拥有文字与图片的分享权，同意审核通过后公开展示' }).check();
  await page.getByRole('button', { name: '保存并提交审核' }).click();
  await page.waitForTimeout(2500);
  const formNotice = await page.locator('.food-memory-form-notice').allTextContents();
  report('fix3-visible-submit-feedback',
    formNotice.some((t) => t.includes('已提交运营审核')),
    `notice=${JSON.stringify(formNotice)}`);
  await page.screenshot({ path: `${SHOT}/fix3_food_form_notice.png`, fullPage: false });

  // 未勾选版权就提交 → 按钮旁出现提示
  await page.getByRole('textbox', { name: '家乡城市' }).fill('桂林');
  await page.getByRole('textbox', { name: '药膳名称' }).fill('回归测试·无勾选场景');
  await page.getByRole('button', { name: '保存并提交审核' }).click();
  await page.waitForTimeout(800);
  const consentNotice = await page.locator('.food-memory-form-notice').allTextContents();
  report('fix3-consent-warning-near-button',
    consentNotice.some((t) => t.includes('公开分享')),
    `notice=${JSON.stringify(consentNotice)}`);

  // ---------- 修复5：NPC 对话输出护栏（抽样最近的 NPC 间对话） ----------
  await page.getByRole('button', { name: '药膳掌柜', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.waitForTimeout(45000); // 等 NPC 自动对话产生新消息（推送后生成）
  const convoText = await page.locator('#realtime-town').innerText();
  const garbled = convoText.match(/[\u4e00-\u9fff][ \t]*[A-Za-z][A-Za-z0-9_]{4,}/g) || [];
  const guarantee = convoText.match(/包治|根治|药到病除|保证治愈|确实能治|肯定能治/g) || [];
  report('fix5-no-garbled-ascii-in-new-messages', garbled.length === 0, `garbled=${JSON.stringify(garbled)}`);
  report('fix5-no-efficacy-guarantee', guarantee.length === 0, `guarantee=${JSON.stringify(guarantee)}`);
  await page.screenshot({ path: `${SHOT}/fix5_npc_convo_sample.png`, fullPage: false });

  await browser.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n===== ${results.length - failed.length}/${results.length} passed =====`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });

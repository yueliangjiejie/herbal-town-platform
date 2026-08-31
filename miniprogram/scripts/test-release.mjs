import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = require(path.join(root, 'data/content.js'));
const foodMedicinalCatalog = require(path.join(root, 'data/food_medicinal_catalog.js'));
const catalogSummary = require(path.join(root, 'data/catalog-summary.js'));
const generatedCards = require(path.join(root, 'data/food_medicinal_cards.js'));
const config = require(path.join(root, 'config.js'));

assert.equal(foodMedicinalCatalog.length, 106, '食药物质目录必须保持 106 条');
assert.equal(catalogSummary.total, foodMedicinalCatalog.length, '首页目录数量必须与完整目录同步');
assert.equal(
  foodMedicinalCatalog.filter(item => item.review_status !== 'approved').length,
  21,
  '重点待复核目录应保持 21 条'
);
assert.ok(
  generatedCards.every(card => card.review_status === 'approved' && card.reviewed_by && card.reviewed_at),
  '派生知识卡缺少人工审核人或审核时间'
);
assert.ok(
  content.knowledgeCards.every(card => !String(card.id).startsWith('food-medicinal-') || (card.reviewed_by && card.reviewed_at)),
  '未完成审核的派生卡不得进入公开知识卡'
);
assert.equal(content.knowledgeCards.length, 5, '当前公开中文学习卡数量应为 5');

const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
for (const page of appConfig.pages) {
  for (const extension of ['.js', '.json', '.wxml']) {
    assert.ok(fs.existsSync(path.join(root, `${page}${extension}`)), `页面文件缺失：${page}${extension}`);
  }
}
assert.ok(fs.existsSync(path.join(root, 'assets/town/nanning.jpg')), '分享封面图缺失');
assert.match(config.townWebUrl, /^https:\/\/healgardens\.com\/town\/canvas-town\/$/, '实时小镇必须使用生产域名');

let pageDefinition;
globalThis.Page = definition => { pageDefinition = definition; };
globalThis.wx = {
  navigateTo() {},
  showToast() {},
  showShareMenu() {},
  onCopyUrl() {},
  offCopyUrl() {}
};
require(path.join(root, 'pages/knowledge/knowledge.js'));
assert.ok(pageDefinition, '知识馆页面未注册');

const page = {
  ...pageDefinition,
  data: JSON.parse(JSON.stringify(pageDefinition.data)),
  setData(next) { Object.assign(this.data, next); }
};
page.onLoad();
assert.ok(page.data.cards.length <= 10, '知识馆首屏不得一次渲染超过 10 张卡');

page.onSearchInput({detail: {value: '人参'}});
assert.ok(page.data.catalogMatches.some(item => item.name === '西洋参'), '“人参”应匹配目录中的“西洋参”');
page.onSearchInput({detail: {value: '桂圆'}});
assert.ok(page.data.catalogMatches.some(item => item.name.includes('桂圆')), '“桂圆”应匹配目录中的龙眼肉条目');
page.onSearchInput({detail: {value: '桂园'}});
assert.ok(page.data.catalogMatches.some(item => item.name.includes('桂圆')), '常见误写“桂园”应纠正到桂圆目录结果');
for (const item of foodMedicinalCatalog) {
  page.onSearchInput({detail: {value: item.name}});
  assert.ok(page.data.catalogMatches.some(match => match.id === item.id), `目录正名应可检索：${item.name}`);
  for (const alias of (item.query_names || [])) {
    page.onSearchInput({detail: {value: alias}});
    assert.ok(page.data.catalogMatches.some(match => match.id === item.id), `目录别名应可检索：${alias} → ${item.name}`);
  }
}
page.clearSearch();
page.toggleCatalog();
assert.equal(page.data.catalogResultCount, 106, '完整目录入口必须展示 106 条结果');
assert.ok(page.data.catalogMatches.length <= 16, '目录首批不得一次渲染超过 16 条');
assert.ok(
  page.data.catalogMatches.every(item => !Object.hasOwn(item, 'review_status') && !Object.hasOwn(item, 'review_reason')),
  '公开页面数据不得包含内部审核状态或审核原因'
);
const publicKnowledgeMarkup = fs.readFileSync(path.join(root, 'pages/knowledge/knowledge.wxml'), 'utf8');
assert.doesNotMatch(publicKnowledgeMarkup, /待审核|待人工发布|重点复核|审核状态/, '知识馆不得展示内部审核文案');
const publicHomeMarkup = fs.readFileSync(path.join(root, 'pages/home/home.wxml'), 'utf8');
assert.doesNotMatch(publicHomeMarkup, /待审核|待人工发布|重点复核|审核状态/, '首页不得展示内部审核文案');

let copyListener;
globalThis.wx = {
  showShareMenu() {},
  onCopyUrl(listener) { copyListener = listener; },
  offCopyUrl() { copyListener = null; }
};
const {enableNativeShare, disableNativeCopyLink} = require(path.join(root, 'utils/native-share.js'));
const sharePage = {};
enableNativeShare(sharePage, () => 'id=herb-gui-zhi');
assert.equal(copyListener().query, 'id=herb-gui-zhi', '复制小程序链接必须保留知识卡参数');
disableNativeCopyLink(sharePage);
assert.equal(copyListener, null, '页面隐藏后必须解绑复制链接监听');

console.log(JSON.stringify({
  status: 'ok',
  publicCards: content.knowledgeCards.length,
  catalogItems: foodMedicinalCatalog.length,
  pendingReview: 21,
  firstCardBatch: 10,
  firstCatalogBatch: 16
}, null, 2));

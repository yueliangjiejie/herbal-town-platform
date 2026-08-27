// 小镇档案：游客模式的关于页（登录与学习记录将在云函数通道就绪后随新版本回归）
const { copySiteLink } = require('../../utils/link');

Page({
  data: {version: '0.1.1'},
  copySite() {
    copySiteLink('https://healgardens.com', '本草药膳小镇网页版');
  }
});

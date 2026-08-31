// 小镇档案：游客模式的关于页（登录与学习记录将在云函数通道就绪后随新版本回归）
const { copySiteLink } = require('../../utils/link');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

Page({
  onShareAppMessage() {
    return {title: '本草药膳小镇 · 中医食养文化学习', path: '/pages/home/home', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '本草药膳小镇 · 中医食养文化学习', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShow() {
    enableNativeShare(this);
  },
  onHide() {
    disableNativeCopyLink(this);
  },
  onUnload() {
    disableNativeCopyLink(this);
  },
  data: {version: '0.1.1'},
  copySite() {
    copySiteLink('https://healgardens.com', '本草药膳小镇网页版');
  }
});

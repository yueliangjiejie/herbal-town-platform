const { copySiteLink } = require('../../utils/link');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');
const content = require('../../data/content');

Page({
  data: {
    publicCardCount: content.knowledgeCards.length,
    catalogTotal: content.foodMedicinalCatalog.length,
    pendingCount: content.foodMedicinalCatalog.filter(item => item.review_status !== 'approved').length
  },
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
  enterLiveTown() {
    wx.navigateTo({url: '/pages/townlive/townlive'});
  },
  enterTown() {
    copySiteLink(getApp().globalData.townWebUrl, '药膳小镇 · 浏览器版');
  },
  enterClinic() { wx.navigateTo({url: '/pages/clinic/clinic'}); },
  openKnowledge() { wx.navigateTo({url: '/pages/knowledge/knowledge'}); },
  openTcm() { wx.navigateTo({url: '/pages/tcm/tcm'}); },
  goProfile() { wx.switchTab({url: '/pages/profile/profile'}); }
});

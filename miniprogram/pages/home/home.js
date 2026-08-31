const { request } = require('../../utils/api');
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
  enterLiveTown() {
    const app = getApp();
    if (!app.globalData.token) return wx.navigateTo({url: '/pages/townlive/townlive'});
    wx.showLoading({title: '准备小镇入口'});
    request('/api/town/town-entry', {method: 'POST'}).then(data => {
      wx.navigateTo({url: '/pages/townlive/townlive?url=' + encodeURIComponent(data.url)});
    }).catch(() => {
      // 票据接口不可用时以游客身份进入实时小镇。
      wx.navigateTo({url: '/pages/townlive/townlive'});
    }).finally(() => wx.hideLoading());
  },
  enterTown() {
    copySiteLink(getApp().globalData.townWebUrl, '药膳小镇 · 浏览器版');
  },
  enterClinic() { wx.navigateTo({url: '/pages/clinic/clinic'}); },
  openKnowledge() { wx.navigateTo({url: '/pages/knowledge/knowledge'}); },
  openTcm() { wx.navigateTo({url: '/pages/tcm/tcm'}); },
  goProfile() { wx.switchTab({url: '/pages/profile/profile'}); }
});

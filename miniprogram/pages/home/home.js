const { request } = require('../../utils/api');
const { copySiteLink } = require('../../utils/link');

Page({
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

const { request } = require('../../utils/api');

Page({
  enterTown() {
    const app = getApp();
    if (!app.globalData.token) return wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(app.globalData.townWebUrl)});
    wx.showLoading({title:'准备小镇入口'});
    request('/api/town/town-entry', {method:'POST'}).then(data => {
      wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(data.url)});
    }).catch(err => wx.showModal({title:'小镇暂不可用', content: err.message || '请确认生产 API 已部署并可访问', showCancel:false})).finally(() => wx.hideLoading());
  },
  enterClinic() { wx.navigateTo({url: '/pages/clinic/clinic'}); },
  openKnowledge() { wx.navigateTo({url: '/pages/knowledge/knowledge'}); },
  openTcm() { wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(getApp().globalData.tcmWebUrl)}); },
  goProfile() { wx.switchTab({url: '/pages/profile/profile'}); }
});

const { copySiteLink } = require('../../utils/link');

Page({
  enterTown() {
    copySiteLink(getApp().globalData.townWebUrl, '药膳小镇 · 完整漫游');
  },
  enterClinic() { wx.navigateTo({url: '/pages/clinic/clinic'}); },
  openKnowledge() { wx.navigateTo({url: '/pages/knowledge/knowledge'}); },
  openTcm() { wx.navigateTo({url: '/pages/tcm/tcm'}); },
  goProfile() { wx.switchTab({url: '/pages/profile/profile'}); }
});

const { request } = require('../../utils/api');
Page({
  data: {user: null, records: []},
  onShow() { const app = getApp(); this.setData({user: app.globalData.user || wx.getStorageSync('user') || null}); if (this.data.user) request('/api/town/learning-records').then(data => this.setData({records: (data.items || []).map(item => ({...item, titlesText: (item.knowledge_titles || []).join('、')}))})).catch(() => {}); },
  login() { wx.navigateTo({url:'/pages/auth/auth'}); }
});

const config = require('./config');

App({
  globalData: {
    apiBaseUrl: config.apiBaseUrl,
    clinicUrl: config.clinicUrl,
    townWebUrl: config.townWebUrl,
    tcmWebUrl: config.tcmWebUrl,
    cloudEnvId: config.cloudEnvId || '',
    cloudAiModel: config.cloudAiModel || 'hy3',
    cloudAiEnabled: false,
    token: wx.getStorageSync('token') || '',
    user: wx.getStorageSync('user') || null
  },
  onLaunch() {
    wx.setStorageSync('privacyVersion', '2026-08-12');
    if (config.cloudEnvId && wx.cloud) {
      wx.cloud.init({env: config.cloudEnvId, traceUser: true});
      this.globalData.cloudAiEnabled = Boolean(wx.cloud.extend && wx.cloud.extend.AI);
    }
  }
});

Page({
  openClinic() {
    const url = getApp().globalData.clinicUrl;
    wx.navigateTo({url: `/pages/webview/webview?url=${encodeURIComponent(url)}`});
  },
  login() { wx.navigateTo({url:'/pages/auth/auth'}); }
});

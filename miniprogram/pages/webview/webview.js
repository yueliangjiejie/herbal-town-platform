// 通用 WebView 容器：业务域名未配置或加载失败时给出可操作的兜底，而不是裸错误页。
Page({
  data: {url: '', error: false},
  onLoad(options) {
    this.setData({url: decodeURIComponent(options.url || '')});
  },
  onError() {
    this.setData({error: true});
  },
  copyLink() {
    wx.setClipboardData({data: this.data.url, success: () => wx.showToast({title: '链接已复制', icon: 'success'})});
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack({delta: 1});
    else wx.switchTab({url: '/pages/home/home'});
  }
});

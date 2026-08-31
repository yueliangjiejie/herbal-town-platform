// 正式版只在小程序内嵌入已配置业务域名的生产小镇页面。
function getProductionUrl(value) {
  const fallback = getApp().globalData.townWebUrl;
  if (!value) return fallback;
  let url = value;
  try { url = decodeURIComponent(value); } catch (error) { return fallback; }
  return /^https:\/\/(www\.)?healgardens\.com\/town\/canvas-town\//.test(url) ? url : fallback;
}

const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

Page({
  onShareAppMessage() {
    return {title: '来实时小镇一起漫游本草世界', path: '/pages/townlive/townlive', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '来实时小镇一起漫游本草世界', imageUrl: '/assets/town/nanning.jpg'};
  },
  data: {url: '', status: 'loading'},
  onLoad(options) {
    // 登录用户的票据 URL 仍需保留，但只允许生产主域名，拒绝任意外部跳转。
    this.setData({url: getProductionUrl(options && options.url), status: 'loading'});
  },
  onShow() {
    // 不把一次性票据或 web-view URL 写进公开短链。
    enableNativeShare(this);
  },
  onHide() {
    disableNativeCopyLink(this);
  },
  onUnload() {
    disableNativeCopyLink(this);
  },
  onWebLoad() {
    this.setData({status: 'ready'});
  },
  onWebError() {
    this.setData({status: 'error'});
  },
  copyUrl() {
    const url = this.data.url || getApp().globalData.townWebUrl;
    wx.setClipboardData({data: url, success: () => wx.showToast({title: '网页版地址已复制', icon: 'success'})});
  },
  retry() {
    const url = this.data.url || getApp().globalData.townWebUrl;
    this.setData({status: 'loading', url: ''});
    setTimeout(() => this.setData({url}), 300);
  }
});

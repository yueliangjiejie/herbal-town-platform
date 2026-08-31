// 实时小镇 web-view：仅允许微信云开发静态托管默认域名（免业务域名、免 ICP 备案的官方通道）。
const CLOUD_HOST = 'herbal-town-ai-d6gj6i1th9e7ceb01-1466983805.tcloudbaseapp.com';
const DEFAULT_URL = `https://${CLOUD_HOST}/town/`;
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
    let url = decodeURIComponent(options.url || '');
    // 一次性票据 URL 由后端签发在 healgardens.com 域下，改写到云托管同路径打开。
    url = url.replace(/^https:\/\/(www\.)?healgardens\.com/, `https://${CLOUD_HOST}`);
    // 白名单校验：只接受云托管域名，其余一律回落默认入口。
    if (url.indexOf(`https://${CLOUD_HOST}/`) !== 0) url = DEFAULT_URL;
    // CDN 对 index.html 缓存较激进，加时间戳强制取最新构建。
    url += (url.indexOf('?') >= 0 ? '&' : '?') + '_v=' + Date.now();
    this.setData({url});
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
  retry() {
    const url = this.data.url || DEFAULT_URL;
    this.setData({status: 'loading', url: ''});
    setTimeout(() => this.setData({url}), 300);
  }
});

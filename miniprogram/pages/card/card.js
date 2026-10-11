const {request} = require('../../utils/api');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

Page({
  data: {card: null, loading: true, error: '', slug: ''},
  onLoad(options) {
    const slug = String(options.slug || '');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(slug)) {
      this.setData({loading: false, error: '名片链接无效'});
      return;
    }
    this.setData({slug});
    this.loadCard();
  },
  loadCard() {
    this.setData({loading: true, error: ''});
    request(`/town/share-cards/${encodeURIComponent(this.data.slug)}`)
      .then(card => {
        const imageUrl = card.map_image && card.map_image.startsWith('/') ? `https://healgardens.com${card.map_image}` : '';
        this.setData({card: {...card, imageUrl}, loading: false});
        wx.setNavigationBarTitle({title: `${card.hometown} · 家乡名片`});
      })
      .catch(error => this.setData({card: null, loading: false, error: error.message || '名片已撤回或原内容未通过审核'}));
  },
  onShow() { enableNativeShare(this, () => `slug=${encodeURIComponent(this.data.slug)}`); },
  onHide() { disableNativeCopyLink(this); },
  onUnload() { disableNativeCopyLink(this); },
  onShareAppMessage() {
    const card = this.data.card;
    return card ? {title: `${card.hometown} · 家乡像素名片`, path: `/pages/card/card?slug=${encodeURIComponent(card.slug)}`, imageUrl: card.imageUrl}
      : {title: '本草药膳小镇', path: '/pages/home/home'};
  },
  onShareTimeline() {
    const card = this.data.card;
    return card ? {title: `${card.hometown} · 家乡像素名片`, query: `slug=${encodeURIComponent(card.slug)}`, imageUrl: card.imageUrl}
      : {title: '本草药膳小镇'};
  },
  copyWebLink() {
    if (!this.data.card) return;
    wx.setClipboardData({data: this.data.card.url, success: () => wx.showToast({title: '网页链接已复制', icon: 'success'})});
  }
});

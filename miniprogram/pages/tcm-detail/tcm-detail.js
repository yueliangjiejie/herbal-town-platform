const content = require('../../data/content');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

Page({
  onShareAppMessage() {
    const card = this.data.card;
    const path = card ? `/pages/tcm-detail/tcm-detail?id=${encodeURIComponent(card.id)}` : '/pages/tcm/tcm';
    return {title: card ? card.title : 'TCM Study Cards', path, imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    const card = this.data.card;
    return {title: card ? card.title : 'TCM Study Cards', query: card ? `id=${encodeURIComponent(card.id)}` : '', imageUrl: '/assets/town/nanning.jpg'};
  },
  data: {card: null, notice: ''},
  onLoad(options) {
    const card = content.tcmCards.find(c => c.id === options.id);
    if (!card) return;
    wx.setNavigationBarTitle({title: card.title.slice(0, 16)});
    this.setData({card, notice: content.TCM_NOTICE});
  },
  onShow() {
    enableNativeShare(this, () => this.data.card ? `id=${encodeURIComponent(this.data.card.id)}` : '');
  },
  onHide() {
    disableNativeCopyLink(this);
  },
  onUnload() {
    disableNativeCopyLink(this);
  }
});

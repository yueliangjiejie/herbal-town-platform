const content = require('../../data/content');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

function typeLabel(type) {
  return ({herb: '药材学习', processing: '炮制与储存', 'seasonal-food': '节气食养', compatibility: '配伍安全', classic: '经典阅读'})[type] || '学习卡';
}

Page({
  data: {card: null, notice: ''},
  onLoad(options) {
    const card = content.knowledgeCards.find(item => item.id === options.id);
    if (!card) {
      wx.showToast({title: '知识卡不存在', icon: 'none'});
      return;
    }
    wx.setNavigationBarTitle({title: card.title.slice(0, 16)});
    this.setData({card: {...card, typeLabel: typeLabel(card.type)}, notice: content.KNOWLEDGE_NOTICE});
  },
  onShareAppMessage() {
    const card = this.data.card;
    return {title: card ? card.title : '本草药膳小镇知识卡', path: card ? `/pages/knowledge-detail/knowledge-detail?id=${encodeURIComponent(card.id)}` : '/pages/knowledge/knowledge', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    const card = this.data.card;
    return {title: card ? card.title : '本草药膳小镇知识卡', query: card ? `id=${encodeURIComponent(card.id)}` : '', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShow() {
    enableNativeShare(this, () => this.data.card ? `id=${encodeURIComponent(this.data.card.id)}` : '');
  },
  onHide() {
    disableNativeCopyLink(this);
  },
  onUnload() {
    disableNativeCopyLink(this);
  },
  copyWebLink() {
    const card = this.data.card;
    if (!card) return;
    const url = `https://healgardens.com/town/knowledge/${card.id}/`;
    wx.setClipboardData({data: url, success: () => wx.showToast({title: '网页链接已复制', icon: 'success'})});
  }
});

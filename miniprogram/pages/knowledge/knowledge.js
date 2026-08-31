// 零域名方案：知识卡改为内置审核白名单数据，不再请求生产 API。
const content = require('../../data/content');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

function decorateCards(cards) {
  return (cards || []).map(card => ({
    ...card,
    scopesText: (card.scopes || []).join(' · ')
  }));
}

Page({
  onShareAppMessage() {
    return {title: '知识卡 · 本草与食养文化学习', path: '/pages/knowledge/knowledge', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '知识卡 · 本草与食养文化学习', imageUrl: '/assets/town/nanning.jpg'};
  },
  data: {cards: [], notice: ''},

  onLoad() {
    this.setData({cards: decorateCards(content.knowledgeCards), notice: content.KNOWLEDGE_NOTICE});
  },

  onShow() {
    enableNativeShare(this);
  },

  onHide() {
    disableNativeCopyLink(this);
  },

  onUnload() {
    disableNativeCopyLink(this);
  },

  openEnglishCards() {
    wx.navigateTo({url: '/pages/tcm/tcm'});
  }
});

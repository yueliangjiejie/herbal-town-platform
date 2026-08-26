// 零域名方案：知识卡改为内置审核白名单数据，不再请求生产 API。
const content = require('../../data/content');

function decorateCards(cards) {
  return (cards || []).map(card => ({
    ...card,
    scopesText: (card.scopes || []).join(' · ')
  }));
}

Page({
  data: {cards: [], notice: ''},

  onLoad() {
    this.setData({cards: decorateCards(content.knowledgeCards), notice: content.KNOWLEDGE_NOTICE});
  },

  openEnglishCards() {
    wx.navigateTo({url: '/pages/tcm/tcm'});
  }
});

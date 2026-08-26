const { request } = require('../../utils/api');

function decorateCards(cards) {
  return (cards || []).map(card => ({
    ...card,
    scopesText: (card.scopes || []).join(' · ')
  }));
}

Page({
  data: {cards: [], notice: '', loading: false},

  onLoad() { this.loadCards(); },

  loadCards() {
    this.setData({loading: true, notice: ''});
    request('/api/town/public/knowledge-cards').then(data => {
      this.setData({cards: decorateCards(data.cards), notice: data.notice || ''});
    }).catch(err => {
      this.setData({notice: err.message || '知识卡暂时无法加载，请稍后重试。'});
    }).finally(() => this.setData({loading: false}));
  },

  openEnglishCards() {
    const url = 'https://healgardens.com/tcm/';
    wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(url)});
  }
});

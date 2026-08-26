const content = require('../../data/content');

Page({
  data: {card: null, notice: ''},
  onLoad(options) {
    const card = content.tcmCards.find(c => c.id === options.id);
    if (!card) return;
    wx.setNavigationBarTitle({title: card.title.slice(0, 16)});
    this.setData({card, notice: content.TCM_NOTICE});
  }
});

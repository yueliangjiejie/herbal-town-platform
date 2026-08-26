const content = require('../../data/content');

Page({
  data: {cards: [], notice: ''},
  onLoad() {
    this.setData({
      cards: content.tcmCards.map(card => ({...card, typeLabel: this.typeLabel(card.type)})),
      notice: content.TCM_NOTICE
    });
  },
  typeLabel(type) {
    const labels = {herb: 'Herb Study', processing: 'Herbal Craft', seasonal: 'Seasonal Food Culture', compatibility: 'Pairing Cautions', classic: 'Classical Reading'};
    return labels[type] || 'Study Card';
  },
  openDetail(e) {
    wx.navigateTo({url: '/pages/tcm-detail/tcm-detail?id=' + e.currentTarget.dataset.id});
  }
});

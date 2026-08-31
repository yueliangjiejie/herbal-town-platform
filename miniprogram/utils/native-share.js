function enableNativeShare(page, getCopyQuery) {
  if (typeof wx.showShareMenu === 'function') {
    wx.showShareMenu({
      withShareTicket: false,
      menus: ['shareAppMessage', 'shareTimeline'],
      fail() {}
    });
  }

  disableNativeCopyLink(page);
  if (typeof wx.onCopyUrl !== 'function') return;

  page.__copyUrlListenerActive = true;
  wx.onCopyUrl(() => ({
    query: typeof getCopyQuery === 'function' ? String(getCopyQuery() || '') : ''
  }));
}

function disableNativeCopyLink(page) {
  if (!page || !page.__copyUrlListenerActive) return;
  if (typeof wx.offCopyUrl === 'function') wx.offCopyUrl();
  page.__copyUrlListenerActive = false;
}

module.exports = {enableNativeShare, disableNativeCopyLink};

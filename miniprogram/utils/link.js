// 仅用于小程序内 WebView 失败时的浏览器备用入口。
function copySiteLink(url, title) {
  wx.showModal({
    title: title || '在浏览器中打开',
    content: `完整体验请访问：\n${url}\n\n点击“复制链接”后，粘贴到手机浏览器即可打开，功能完全一致。`,
    confirmText: '复制链接',
    cancelText: '取消',
    success: (r) => {
      if (r.confirm) {
        wx.setClipboardData({data: url, success: () => wx.showToast({title: '链接已复制', icon: 'success'})});
      }
    }
  });
}

module.exports = {copySiteLink};

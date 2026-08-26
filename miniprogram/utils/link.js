// 零域名方案：站外内容统一走“复制链接到浏览器打开”，不使用 web-view。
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

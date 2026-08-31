const { copySiteLink } = require('../../utils/link');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

Page({
  onShareAppMessage() {
    return {title: '经方医馆 · 健康问题分流与学习边界', path: '/pages/clinic/clinic', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '经方医馆 · 健康问题分流与学习边界', imageUrl: '/assets/town/nanning.jpg'};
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
  openClinic() {
    copySiteLink(getApp().globalData.clinicUrl, '经方医馆');
  },
});

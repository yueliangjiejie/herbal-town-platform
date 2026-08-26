const { copySiteLink } = require('../../utils/link');

Page({
  openClinic() {
    copySiteLink(getApp().globalData.clinicUrl, '经方医馆');
  },
  login() { wx.navigateTo({url:'/pages/auth/auth'}); }
});

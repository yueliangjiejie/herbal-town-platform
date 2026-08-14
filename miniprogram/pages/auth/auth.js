const { request } = require('../../utils/api');
Page({
  data: {mode:'login', realName:'', username:'', password:'', loading:false, error:''},
  onRealName(e) { this.setData({realName:e.detail.value}); },
  onUsername(e) { this.setData({username:e.detail.value}); },
  onPassword(e) { this.setData({password:e.detail.value}); },
  toggleMode() { this.setData({mode:this.data.mode === 'login' ? 'register' : 'login', error:''}); },
  submit() {
    if (!this.data.username || !this.data.password) return this.setData({error:'请输入用户名和密码'});
    if (this.data.mode === 'register' && !this.data.realName) return this.setData({error:'请输入您的称呼'});
    this.setData({loading:true,error:''});
    const path = this.data.mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = this.data.mode === 'login' ? {username:this.data.username,password:this.data.password} : {username:this.data.username,password:this.data.password,real_name:this.data.realName};
    request(path,{method:'POST',data:payload}).then(data => { const app=getApp(); app.globalData.token=data.token; app.globalData.user=data.user; wx.setStorageSync('token',data.token); wx.setStorageSync('user',data.user); wx.showToast({title:this.data.mode === 'login' ? '登录成功' : '注册成功'}); setTimeout(() => wx.navigateBack(), 500); }).catch(err => this.setData({error:err.message || '操作失败'})).finally(() => this.setData({loading:false}));
  }
});

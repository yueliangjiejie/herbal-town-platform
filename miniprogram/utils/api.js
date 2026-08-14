function request(path, options = {}) {
  const app = getApp();
  const token = app.globalData.token || wx.getStorageSync('token') || '';
  const header = Object.assign({'Content-Type': 'application/json'}, options.header || {});
  if (token) header.Authorization = `Bearer ${token}`;
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${app.globalData.apiBaseUrl}${path}`,
      method: options.method || 'GET',
      data: options.data,
      header,
      timeout: 10000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data && res.data.code === 200) resolve(res.data.data);
        else {
          const message = res.statusCode === 522
            ? '生产 API 暂时无法连接（522），请先完成服务器部署。'
            : ((res.data && (res.data.msg || res.data.message)) || `请求失败（${res.statusCode}）`);
          reject(new Error(message));
        }
      },
      fail(err) {
        reject(new Error(err && err.errMsg ? `网络请求失败：${err.errMsg}` : '网络请求失败，请检查 HTTPS 服务。'));
      }
    });
  });
}

module.exports = { request };

const { request } = require('../../utils/api');

const FALLBACK_NPCS = [
  {id:'li-shizhen', name:'李时珍', role:'本草源流讲解者'},
  {id:'season-chef', name:'节气食师', role:'节气与食养记录者'},
  {id:'herb-worker', name:'老药工', role:'炮制与鉴别讲解者'},
  {id:'formula-doctor', name:'经方医馆先生', role:'经方学习引导者'},
  {id:'market-keeper', name:'药膳掌柜', role:'药膳与配伍提示者'},
  {id:'garden-guide', name:'百草园引路人', role:'药用植物观察者'}
];

function decorate(npcs) { return (npcs || []).map(item => ({...item, initial: (item.name || '本').slice(0, 1)})); }

Page({
  data: {npcs: decorate(FALLBACK_NPCS), selectedNpc: '', keyword: '', items: [], answer: '', notice: '', loading: false},
  enterFullTown() {
    const app = getApp();
    if (!app.globalData.token) return wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(app.globalData.townWebUrl)});
    wx.showLoading({title:'准备小镇入口'});
    request('/api/town/town-entry', {method:'POST'}).then(data => wx.navigateTo({url: '/pages/webview/webview?url=' + encodeURIComponent(data.url)})).catch(err => wx.showModal({title:'小镇暂不可用', content: err.message || '请确认生产 API 已部署并可访问', showCancel:false})).finally(() => wx.hideLoading());
  },
  onShow() { this.refresh(); },
  refresh() {
    request('/api/town/npcs').then(npcs => this.setData({npcs: decorate(npcs), notice: ''})).catch(err => this.setData({notice: err.message || '当前未连接到生产 API，展示演示 NPC。'}));
  },
  selectNpc(e) { this.setData({selectedNpc: e.currentTarget.dataset.npc, items: [], answer: ''}); },
  onKeyword(e) { this.setData({keyword: e.detail.value}); },
  ask() {
    const keyword = (this.data.keyword || '').trim();
    if (!keyword) return wx.showToast({title:'请先输入问题', icon:'none'});
    if (!getApp().globalData.token) return wx.showModal({title:'需要登录', content:'登录后才能检索已审核知识并保存学习记录', confirmText:'去登录', success: r => { if (r.confirm) wx.navigateTo({url:'/pages/auth/auth'}); }});
    this.setData({loading: true, answer: '', items: []});
    request(`/api/town/knowledge-context?scene_id=classic-school&keyword=${encodeURIComponent(keyword)}`).then(data => {
      const risk = data.risk;
      if (risk) {
        this.setData({answer: data.notice || '该问题需要进入经方医馆处理。', items: []});
        return;
      }
      this.setData({answer: data.notice || '', items: data.items || []});
      this.askCloudAi(keyword, data);
    }).catch(err => this.setData({answer: err.message || '服务暂时不可用，请稍后重试。'})).finally(() => this.setData({loading: false}));
  },
  askCloudAi(keyword, context) {
    const app = getApp();
    if (!app.globalData.cloudAiEnabled || !wx.cloud.extend || !wx.cloud.extend.AI) return;
    const model = wx.cloud.extend.AI.createModel('cloudbase');
    const cards = (context.items || []).map(item => `${item.title}：${item.summary}（来源：${item.source || '未标注'}）`).join('\n');
    if (!cards) {
      this.setData({answer: '未找到匹配的已审核知识依据，暂不调用模型补全。'});
      return;
    }
    model.generateText({
      model: app.globalData.cloudAiModel || 'hy3',
      messages: [
        {role: 'system', content: '你是本草药膳小镇的学习 NPC。只能基于已审核知识卡回答，回答文化与学习问题，不提供诊断、处方、剂量、疗效承诺；证据不足时明确说未找到已审核依据。'},
        {role: 'user', content: `已审核知识卡：\n${cards}\n\n学习问题：${keyword}`}
      ]
    }).then(result => {
      const text = result && (result.text || result.content || result.result);
      if (text) this.setData({answer: text});
    }).catch(() => {
      // CloudBase AI 未开通或额度不足时保留 FastAPI 的审核知识结果。
    });
  }
});

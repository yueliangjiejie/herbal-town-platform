// 零域名方案：NPC 与知识检索改为内置审核白名单数据；
// 云端 AI 加持（wx.cloud）走微信通道，同样不需要域名配置。
const content = require('../../data/content');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

// 与后端安全分流一致的本地风险词：命中时提示医馆而不是检索结果。
const RISK_KEYWORDS = ['诊断', '处方', '剂量', '怎么治', '能治', '治好', '怀孕', '孕妇', '儿童用药', '急症'];

function decorate(npcs) { return (npcs || []).map(item => ({...item, initial: (item.name || '本').slice(0, 1)})); }

function searchCards(keyword) {
  const kw = keyword.toLowerCase();
  // 目录卡仍处于 pending_review，只能留在审核工作区，不能进入 NPC 公开检索。
  const pool = content.knowledgeCards.concat(content.tcmCards.map(card => ({...card, title: card.title, summary: card.summary, source: card.source})));
  return pool.filter(card => {
    const sections = (card.sections || []).map(section => `${section.heading} ${section.body}`).join(' ');
    const searchable = [card.title, card.summary, ...(card.keywords || []), sections].join(' ').toLowerCase();
    return searchable.indexOf(kw) >= 0;
  });
}

Page({
  onShareAppMessage() {
    return {title: '药膳小镇 · 与 NPC 学本草', path: '/pages/town/town', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '药膳小镇 · 与 NPC 学本草', imageUrl: '/assets/town/nanning.jpg'};
  },
  data: {npcs: decorate(content.npcs), selectedNpc: '', keyword: '', items: [], answer: '', notice: content.KNOWLEDGE_NOTICE, loading: false, nextAction: ''},
  enterFullTown() {
    wx.navigateTo({url: '/pages/townlive/townlive'});
  },
  onShow() {
    enableNativeShare(this);
    this.setData({npcs: decorate(content.npcs), notice: content.KNOWLEDGE_NOTICE});
  },
  onHide() {
    disableNativeCopyLink(this);
  },
  onUnload() {
    disableNativeCopyLink(this);
  },
  selectNpc(e) { this.setData({selectedNpc: e.currentTarget.dataset.npc, items: [], answer: '', nextAction: ''}); },
  openKnowledgeDetail(e) {
    const id = e.currentTarget.dataset.id;
    if (content.knowledgeCards.some(card => card.id === id)) {
      wx.navigateTo({url: '/pages/knowledge-detail/knowledge-detail?id=' + id});
    } else if (content.tcmCards.some(card => card.id === id)) {
      wx.navigateTo({url: '/pages/tcm-detail/tcm-detail?id=' + id});
    }
  },
  onKeyword(e) { this.setData({keyword: e.detail.value}); },
  ask() {
    const keyword = (this.data.keyword || '').trim();
    if (!keyword) return wx.showToast({title:'请先输入问题', icon:'none'});
    if (RISK_KEYWORDS.some(word => keyword.indexOf(word) >= 0)) {
      this.setData({answer: '该问题涉及个人健康与用药，已超出文化学习范围。请咨询执业医师；出现急症请立即就医。', items: [], nextAction: 'clinic'});
      return;
    }
    this.setData({loading: true, answer: '', items: [], nextAction: ''});
    const items = searchCards(keyword).map(card => ({...card, sectionCount: (card.sections || []).length}));
    if (!items.length) {
      this.setData({answer: '当前公开卡片没有匹配依据。小镇不会用模型常识补全；你可以到知识馆继续检索 106 条目录及别名。', items: [], nextAction: 'knowledge'});
      return this.setData({loading: false});
    }
    this.setData({answer: `找到 ${items.length} 张已审核学习卡，请点击卡片阅读全文。`, items, nextAction: ''});
    this.askCloudAi(keyword, items);
    this.setData({loading: false});
  },
  openKnowledgeLibrary() {
    wx.navigateTo({url: '/pages/knowledge/knowledge'});
  },
  openClinic() {
    wx.navigateTo({url: '/pages/clinic/clinic'});
  },
  askCloudAi(keyword, cards) {
    const app = getApp();
    if (!app.globalData.cloudAiEnabled || !wx.cloud.extend || !wx.cloud.extend.AI) return;
    const model = wx.cloud.extend.AI.createModel('cloudbase');
    const cardText = cards.map(item => `${item.title}：${item.summary}（来源：${item.source || '未标注'}）`).join('\n');
    model.generateText({
      model: app.globalData.cloudAiModel || 'hy3',
      messages: [
        {role: 'system', content: '你是本草药膳小镇的学习 NPC。只能基于已审核知识卡回答，回答文化与学习问题，不提供诊断、处方、剂量、疗效承诺；证据不足时明确说未找到已审核依据。'},
        {role: 'user', content: `已审核知识卡：\n${cardText}\n\n学习问题：${keyword}`}
      ]
    }).then(result => {
      const text = result && (result.text || result.content || result.result);
      if (text) this.setData({answer: text});
    }).catch(() => {
      // 云端 AI 未开通或额度不足时，保留本地审核知识检索结果。
    });
  }
});

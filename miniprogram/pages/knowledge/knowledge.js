// 离线知识馆：公开正文只读取审核白名单；106 条目录仅用于检索与审核状态说明。
const content = require('../../data/content');
const {enableNativeShare, disableNativeCopyLink} = require('../../utils/native-share');

const CARD_PAGE_SIZE = 10;
const CATALOG_PAGE_SIZE = 16;
const CATALOG_SEARCH_ALIASES = {
  '人参': ['党参', '太子参', '西洋参'],
  '桂园': ['桂圆', '龙眼肉'],
  '桂元': ['桂圆', '龙眼肉'],
  '圆肉': ['桂圆', '龙眼肉']
};

function decorateCards(cards) {
  return (cards || []).map(card => ({
    ...card,
    scopesText: (card.scopes || []).join(' · '),
    typeLabel: ({herb: '药材', processing: '炮制与储存', 'seasonal-food': '节气食养', compatibility: '配伍安全', classic: '经典阅读'})[card.type] || '学习卡'
  }));
}

function matchesFilter(card, filter) {
  if (filter === 'all') return true;
  if (filter === 'seasonal') return card.type === 'seasonal-food';
  return card.type === filter;
}

function normalizeSearch(value) {
  return String(value || '').toLowerCase().replace(/[\s\u3000·、，。；：:（）()\[\]【】/_-]/g, '');
}

function matchesQuery(card, query) {
  const text = [
    card.title,
    card.summary,
    card.source,
    card.official_entry && card.official_entry.title,
    ...(card.keywords || []),
    ...(card.sections || []).map(section => `${section.heading} ${section.body}`)
  ].join(' ');
  return !query || normalizeSearch(text).indexOf(normalizeSearch(query)) >= 0;
}

function decorateCatalog(items, cards) {
  const publishedByOfficialName = {};
  (cards || []).forEach(card => {
    if (card.official_entry && card.official_entry.title) {
      publishedByOfficialName[card.official_entry.title] = card.id;
    }
  });

  return (items || []).map(item => {
    const cardId = publishedByOfficialName[item.name] || '';
    if (cardId) {
      return {...item, cardId, statusLabel: '已审核，可阅读', statusClass: 'catalog-status-published'};
    }
    if (item.review_status === 'approved') {
      return {...item, cardId: '', statusLabel: '来源已匹配，待人工发布', statusClass: 'catalog-status-matched'};
    }
    return {...item, cardId: '', statusLabel: '名称或形态待确认', statusClass: 'catalog-status-pending'};
  });
}

function matchesCatalog(item, query) {
  const text = [item.name, item.batch_label, ...(item.query_names || [])].join(' ');
  if (!query) return true;
  const normalizedQuery = normalizeSearch(query);
  const relatedTerms = CATALOG_SEARCH_ALIASES[normalizedQuery] || [normalizedQuery];
  const normalizedText = normalizeSearch(text);
  return relatedTerms.some(term => normalizedText.indexOf(normalizeSearch(term)) >= 0);
}

function decorateFilters(filters, activeFilter) {
  return filters.map(item => ({...item, activeClass: item.id === activeFilter ? 'filter-chip-active' : ''}));
}

Page({
  onShareAppMessage() {
    return {title: '本草药膳小镇 · 已审核知识卡与食药物质目录', path: '/pages/knowledge/knowledge', imageUrl: '/assets/town/nanning.jpg'};
  },
  onShareTimeline() {
    return {title: '本草药膳小镇 · 已审核知识卡与食药物质目录', imageUrl: '/assets/town/nanning.jpg'};
  },
  data: {
    cards: [],
    catalogMatches: [],
    notice: '',
    query: '',
    emptyTitle: '没有找到匹配卡片',
    emptyHint: '可以换用目录名称、常见别名，或浏览完整目录。',
    activeFilter: 'all',
    resultCount: 0,
    catalogResultCount: 0,
    catalogTotal: 0,
    publishedCount: 0,
    matchedCount: 0,
    pendingCount: 0,
    hasMoreCards: false,
    hasMoreCatalog: false,
    showCatalog: false,
    catalogToggleLabel: '浏览完整目录',
    filters: [
      {id: 'all', label: '全部'},
      {id: 'herb', label: '药材'},
      {id: 'processing', label: '炮制与储存'},
      {id: 'seasonal', label: '节气食养'},
      {id: 'compatibility', label: '配伍安全'},
      {id: 'classic', label: '经典阅读'}
    ]
  },

  onLoad() {
    this.allCards = decorateCards(content.knowledgeCards);
    this.catalog = decorateCatalog(content.foodMedicinalCatalog, this.allCards);
    this.filteredCards = this.allCards;
    this.filteredCatalog = [];
    this.cardLimit = CARD_PAGE_SIZE;
    this.catalogLimit = CATALOG_PAGE_SIZE;
    const publishedCount = this.catalog.filter(item => item.cardId).length;
    const matchedCount = this.catalog.filter(item => !item.cardId && item.review_status === 'approved').length;
    const pendingCount = this.catalog.filter(item => item.review_status !== 'approved').length;
    this.setData({
      notice: content.KNOWLEDGE_NOTICE,
      catalogTotal: this.catalog.length,
      publishedCount,
      matchedCount,
      pendingCount,
      filters: decorateFilters(this.data.filters, 'all')
    });
    this.renderResults();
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

  renderResults() {
    const cards = this.filteredCards.slice(0, this.cardLimit);
    const catalogMatches = this.filteredCatalog.slice(0, this.catalogLimit);
    this.setData({
      cards,
      catalogMatches,
      resultCount: this.filteredCards.length,
      catalogResultCount: this.filteredCatalog.length,
      hasMoreCards: cards.length < this.filteredCards.length,
      hasMoreCatalog: catalogMatches.length < this.filteredCatalog.length
    });
  },

  applyFilters(query, filter) {
    const cleanQuery = String(query || '').trim();
    this.cardLimit = CARD_PAGE_SIZE;
    this.catalogLimit = CATALOG_PAGE_SIZE;
    this.filteredCards = this.allCards.filter(card => matchesFilter(card, filter) && matchesQuery(card, cleanQuery));
    this.filteredCatalog = cleanQuery
      ? this.catalog.filter(item => matchesCatalog(item, cleanQuery))
      : (this.data.showCatalog ? this.catalog : []);

    let emptyTitle = '没有找到匹配卡片';
    let emptyHint = '可以换用目录名称、常见别名，或浏览完整目录。';
    if (cleanQuery && !this.filteredCards.length && this.filteredCatalog.length) {
      emptyTitle = '找到目录记录';
      emptyHint = '正文是否可读，以目录结果中的审核状态为准。';
    } else if (cleanQuery && !this.filteredCards.length && !this.filteredCatalog.length) {
      emptyTitle = `暂未收录“${cleanQuery}”`;
      emptyHint = '可以尝试药材正名、常见别名，或浏览完整 106 条目录。';
    } else if (cleanQuery && !this.filteredCards.length) {
      emptyTitle = '当前分类暂无公开卡片';
      emptyHint = '可切换“全部”查看公开卡片与目录状态。';
    }
    this.setData({emptyTitle, emptyHint});
    this.renderResults();
  },

  onSearchInput(e) {
    const query = e.detail.value || '';
    this.setData({query});
    this.applyFilters(query, this.data.activeFilter);
  },

  selectFilter(e) {
    const activeFilter = e.currentTarget.dataset.filter;
    this.setData({activeFilter, filters: decorateFilters(this.data.filters, activeFilter)});
    this.applyFilters(this.data.query, activeFilter);
  },

  clearSearch() {
    this.setData({
      query: '',
      activeFilter: 'all',
      showCatalog: false,
      catalogToggleLabel: '浏览完整目录',
      filters: decorateFilters(this.data.filters, 'all')
    });
    this.applyFilters('', 'all');
  },

  toggleCatalog() {
    const showCatalog = !this.data.showCatalog;
    this.setData({showCatalog, catalogToggleLabel: showCatalog ? '收起完整目录' : '浏览完整目录'});
    this.applyFilters(this.data.query, this.data.activeFilter);
  },

  loadMoreCards() {
    this.cardLimit += CARD_PAGE_SIZE;
    this.renderResults();
  },

  loadMoreCatalog() {
    this.catalogLimit += CATALOG_PAGE_SIZE;
    this.renderResults();
  },

  openCatalogItem(e) {
    const item = this.catalog.find(entry => entry.id === e.currentTarget.dataset.id);
    if (!item) return;
    if (item.cardId) {
      wx.navigateTo({url: `/pages/knowledge-detail/knowledge-detail?id=${encodeURIComponent(item.cardId)}`});
      return;
    }
    wx.showToast({title: item.statusLabel, icon: 'none'});
  },

  openEnglishCards() {
    wx.navigateTo({url: '/pages/tcm/tcm'});
  },

  openDetail(e) {
    wx.navigateTo({url: `/pages/knowledge-detail/knowledge-detail?id=${encodeURIComponent(e.currentTarget.dataset.id)}`});
  }
});

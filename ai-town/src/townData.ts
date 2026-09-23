export type TownScene = {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  landmark: string;
  season: string;
  accent: string;
  mapPosition: { x: number; y: number };
  taskIds: string[];
};

export type TownKnowledgeCard = {
  id: string;
  type: string;
  title: string;
  summary: string;
  source: string;
  scopes: string[];
};

export type TownNpc = {
  id: string;
  name: string;
  role: string;
  sceneId: string;
  knowledgeIds: string[];
};

export type TownTask = {
  id: string;
  sceneId: string;
  kind: string;
  title: string;
  description: string;
  target: number;
  points: number;
  season: string;
};

export const TOWN_SCENES: TownScene[] = [
  { id: 'herb-garden', name: '百草园', subtitle: '识药 · 炮制 · 溯源', description: '认识药材、产地、性味与炮制，先学来源，再谈应用。', landmark: '百草门', season: '春分至夏至', accent: 'sage', mapPosition: { x: 18, y: 30 }, taskIds: ['herb-observation', 'herb-source'] },
  { id: 'food-kitchen', name: '药膳食坊', subtitle: '节气 · 食材 · 烹饪', description: '以节气和食材为主题的学习空间，不把食养宣传为治疗。', landmark: '四时灶台', season: '四时轮转', accent: 'clay', mapPosition: { x: 73, y: 28 }, taskIds: ['solar-term-card', 'recipe-reading', 'food-memory-share'] },
  { id: 'classic-school', name: '本草书院', subtitle: '本草 · 条文 · 医案', description: '阅读本草、经方条文与医案，所有内容标注来源与审核状态。', landmark: '古籍长廊', season: '晨读时分', accent: 'ink', mapPosition: { x: 47, y: 18 }, taskIds: ['classic-reading', 'source-check'] },
  { id: 'clinic', name: '经方医馆', subtitle: '问诊 · 四诊 · 审核', description: '进入结构化问诊与医生审核流程；小镇 NPC 不接收个人健康资料。', landmark: '医馆正门', season: '全年开放', accent: 'green', mapPosition: { x: 50, y: 72 }, taskIds: ['clinic-safety-tour'] },
  { id: 'herb-market', name: '药材集市', subtitle: '配伍 · 禁忌 · 运营', description: '查看溯源、配伍规则与运营审核状态，风险内容只做提示不替代复核。', landmark: '药材牌楼', season: '逢集日', accent: 'gold', mapPosition: { x: 25, y: 72 }, taskIds: ['compatibility-basics'] },
];

export const APPROVED_KNOWLEDGE: TownKnowledgeCard[] = [
  { id: 'herb-gui-zhi', type: 'herb', title: '桂枝：来源与性味学习卡', summary: '用于认识药材来源、性味与传统归经字段，不提供个人用量建议。', source: '审核本草卡片 · v1', scopes: ['herb', 'classic'] },
  { id: 'herb-ginger-processing', type: 'processing', title: '生姜炮制与储存要点', summary: '围绕鉴别、储存、炮制差异建立学习提示，遇到来源不明应停止使用。', source: '审核药材运营条目 · v1', scopes: ['processing', 'source'] },
  { id: 'seasonal-autumn', type: 'seasonal-food', title: '立秋节气食养观察', summary: '记录当季食材与饮食习惯，过敏、孕期、儿童及慢病情况请先咨询专业人员。', source: '审核节气食养卡片 · v1', scopes: ['seasonal-food', 'ingredient', 'allergy-warning'] },
  { id: 'compatibility-eighteen', type: 'compatibility', title: '十八反：风险规则导览', summary: '展示规则来源和复核入口，不自动判断处方，也不替代医师审核。', source: '配伍安全规则库 · 已审核', scopes: ['compatibility', 'review-status'] },
  { id: 'classic-safety', type: 'classic', title: '经方条文阅读方法', summary: '先区分原文、注家与后世医案，再记录证据、反证与未覆盖维度。', source: '经方学习导读 · 已审核', scopes: ['classic', 'clause', 'case'] },
];

// 场景与已审核知识卡显式绑定，避免仅依赖标签推断导致某些地标没有内容。
export const SCENE_KNOWLEDGE_IDS: Record<string, string[]> = {
  'herb-garden': ['herb-gui-zhi', 'herb-ginger-processing'],
  'food-kitchen': ['seasonal-autumn'],
  'classic-school': ['classic-safety', 'herb-gui-zhi'],
  clinic: [],
  'herb-market': ['compatibility-eighteen', 'herb-ginger-processing'],
};

export const TOWN_NPCS: TownNpc[] = [
  { id: 'li-shizhen', name: '李时珍', role: '本草整理者', sceneId: 'classic-school', knowledgeIds: ['herb-gui-zhi', 'classic-safety'] },
  { id: 'old-herbalist', name: '老药工', role: '炮制与鉴别者', sceneId: 'herb-garden', knowledgeIds: ['herb-gui-zhi', 'herb-ginger-processing'] },
  { id: 'seasonal-dietitian', name: '节气食养师', role: '食养教育者', sceneId: 'food-kitchen', knowledgeIds: ['seasonal-autumn'] },
  { id: 'diet-kitchenkeeper', name: '药膳掌柜', role: '药膳与任务引导者', sceneId: 'food-kitchen', knowledgeIds: ['seasonal-autumn'] },
  { id: 'clinic-guide', name: '经方医馆先生', role: '医馆入口引导者', sceneId: 'clinic', knowledgeIds: [] },
  { id: 'safety-inspector', name: '安全巡检官', role: '配伍风险提示者', sceneId: 'herb-market', knowledgeIds: ['compatibility-eighteen'] },
];

export const TOWN_TASKS: TownTask[] = [
  { id: 'herb-observation', sceneId: 'herb-garden', kind: 'herb', title: '观察一味药材', description: '阅读药材来源与性味学习卡。', target: 1, points: 10, season: '四时' },
  { id: 'herb-source', sceneId: 'herb-garden', kind: 'source', title: '核对药材来源', description: '完成一次产地、炮制或储存字段核对。', target: 1, points: 15, season: '四时' },
  { id: 'solar-term-card', sceneId: 'food-kitchen', kind: 'solar-term', title: '完成节气签', description: '记录当下节气与一项饮食观察。', target: 1, points: 10, season: '当前节气' },
  { id: 'recipe-reading', sceneId: 'food-kitchen', kind: 'recipe', title: '阅读药膳步骤', description: '完成一道药膳的食材与安全提示阅读。', target: 1, points: 15, season: '四时' },
  { id: 'food-memory-share', sceneId: 'food-kitchen', kind: 'memory', title: '记录一道家乡药膳', description: '填写家乡故事与做法，提交后等待运营审核。', target: 1, points: 20, season: '四时' },
  { id: 'classic-reading', sceneId: 'classic-school', kind: 'classic', title: '阅读一条经方资料', description: '区分原文、注家与医案来源。', target: 1, points: 15, season: '四时' },
  { id: 'source-check', sceneId: 'classic-school', kind: 'source', title: '完成来源标注', description: '为学习笔记补充出处与审核状态。', target: 1, points: 10, season: '四时' },
  { id: 'clinic-safety-tour', sceneId: 'clinic', kind: 'clinic', title: '完成医馆安全导览', description: '了解一次性票据与健康资料隔离规则。', target: 1, points: 20, season: '全年' },
  { id: 'compatibility-basics', sceneId: 'herb-market', kind: 'safety', title: '认识一条配伍规则', description: '阅读风险来源，并知道何时需要人工复核。', target: 1, points: 15, season: '四时' },
];

// 一季四个连续主题单元（与后端 town.py UNITS 保持一致，见 docs/学习体系规划.md）。
export const TOWN_UNITS: Array<{ id: string; title: string; description: string; taskIds: string[] }> = [
  { id: 'unit-herbs', title: '认百草', description: '从药材来源、性味到炮制核对，建立“先学来源，再谈应用”的习惯。', taskIds: ['herb-observation', 'herb-source'] },
  { id: 'unit-seasons', title: '识节气', description: '把节气变成可观察的餐桌记录，学会阅读药膳步骤与安全提示。', taskIds: ['solar-term-card', 'recipe-reading', 'food-memory-share'] },
  { id: 'unit-safety', title: '辨配伍', description: '认识配伍警示与医馆安全边界，知道何时必须交给专业复核。', taskIds: ['compatibility-basics', 'clinic-safety-tour'] },
  { id: 'unit-classics', title: '读经方', description: '用“原文—注家—医案”三栏阅读经典，并给学习笔记标注来源。', taskIds: ['classic-reading', 'source-check'] },
];

export const MAP_CONNECTIONS: Array<[string, string]> = [
  ['classic-school', 'herb-garden'],
  ['classic-school', 'food-kitchen'],
  ['herb-garden', 'herb-market'],
  ['food-kitchen', 'clinic'],
  ['herb-market', 'clinic'],
];

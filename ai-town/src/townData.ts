import { npcProfiles } from '../convex/npcAgents.generated';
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
  review_status: 'approved';
  reviewed_by: string;
  reviewed_at: string;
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

// 知识卡只从后端公开接口读取，避免前端副本绕过审核状态。

// 场景与已审核知识卡显式绑定，避免仅依赖标签推断导致某些地标没有内容。
export const SCENE_KNOWLEDGE_IDS: Record<string, string[]> = {
  'herb-garden': ['herb-gui-zhi', 'herb-ginger-processing'],
  'food-kitchen': ['seasonal-autumn'],
  'classic-school': ['classic-safety', 'herb-gui-zhi'],
  clinic: [],
  'herb-market': ['compatibility-eighteen', 'herb-ginger-processing'],
};

export const TOWN_LANDMARK_GUIDES: Record<string, { title: string; steps: string[]; notice: string }> = {
  'herb-garden': {
    title: '药材资料核对练习',
    steps: ['记录资料中的名称、来源机构、版本和页码或链接。', '把原文、整理者解释和个人观察分开记录。', '找不到出处时标记“待核实”，不要补写功效或用法。'],
    notice: '桂枝、生姜等专题卡完成审核前，不作为小镇的已审核知识提供。',
  },
  'food-kitchen': {
    title: '节气与餐桌观察',
    steps: ['查阅有出处的节气日期，并写下观察日期和地点。', '记录当地市场食材、家庭做法和地域叫法。', '把文化记录与营养、疗效或个人食用建议分开。'],
    notice: '节气食养卡与药膳步骤需完成运营和专业审核后再展示。',
  },
  'classic-school': {
    title: '经典资料阅读方法',
    steps: ['记录书名、版本、篇名及条文或页码。', '分别标注原文、注家解释和医案记录。', '写明文本未覆盖的问题；不要把个案改写成通用结论。'],
    notice: '当前没有具备完整版本与页码来源的经方专题卡。',
  },
  clinic: {
    title: '医馆安全导览',
    steps: ['小镇 NPC 用于文化学习和知识导航。', '不要在 NPC 对话中提交个人健康资料。', '个人诊疗问题应通过医馆的正式服务流程交由专业人员处理。'],
    notice: '医馆不提供小镇知识检索；进入医馆后按页面说明处理个人资料。',
  },
  'herb-market': {
    title: '配伍规则来源核对',
    steps: ['核对规则原文、书名版本和页码。', '分别记录注家解释、适用范围与争议。', '缺少原文或审核记录时标为“待核实”，不据此判断真实处方。'],
    notice: '配伍规则卡完成文献与专业复核前，不作为已审核规则提供。',
  },
};

export const TOWN_NPCS: TownNpc[] = [
  { id: 'li-shizhen', ...npcProfiles['li-shizhen'], sceneId: 'classic-school', knowledgeIds: ['herb-gui-zhi', 'classic-safety'] },
  { id: 'old-herbalist', ...npcProfiles['old-herbalist'], sceneId: 'herb-garden', knowledgeIds: ['herb-gui-zhi', 'herb-ginger-processing'] },
  { id: 'seasonal-dietitian', ...npcProfiles['seasonal-dietitian'], sceneId: 'food-kitchen', knowledgeIds: ['seasonal-autumn'] },
  { id: 'diet-kitchenkeeper', ...npcProfiles['diet-kitchenkeeper'], sceneId: 'food-kitchen', knowledgeIds: ['seasonal-autumn'] },
  { id: 'clinic-guide', ...npcProfiles['clinic-guide'], sceneId: 'clinic', knowledgeIds: [] },
  { id: 'safety-inspector', ...npcProfiles['safety-inspector'], sceneId: 'herb-market', knowledgeIds: ['compatibility-eighteen'] },
];

export const TOWN_TASKS: TownTask[] = [
  { id: 'herb-observation', sceneId: 'herb-garden', kind: 'herb', title: '观察一味药材', description: '记录名称和资料出处；没有可核对来源时标记待核实。', target: 1, points: 10, season: '四时' },
  { id: 'herb-source', sceneId: 'herb-garden', kind: 'source', title: '核对药材来源', description: '记录来源机构、版本和页码或链接，不从分类字段推断个人用法。', target: 1, points: 15, season: '四时' },
  { id: 'solar-term-card', sceneId: 'food-kitchen', kind: 'solar-term', title: '完成节气签', description: '记录节气日期、地点和一项当地餐桌观察，不写疗效结论。', target: 1, points: 10, season: '当前节气' },
  { id: 'recipe-reading', sceneId: 'food-kitchen', kind: 'recipe', title: '阅读药膳步骤', description: '核对食材来源、做法出处和安全提示；仅记录文化信息。', target: 1, points: 15, season: '四时' },
  { id: 'food-memory-share', sceneId: 'food-kitchen', kind: 'memory', title: '记录一道家乡药膳', description: '提交家乡饮食文化记录可记投稿自评点，不代表内容审核通过。', target: 1, points: 20, season: '四时' },
  { id: 'classic-reading', sceneId: 'classic-school', kind: 'classic', title: '阅读一条经方资料', description: '记录书名、版本、篇名或页码，并区分原文、注家与医案。', target: 1, points: 15, season: '四时' },
  { id: 'source-check', sceneId: 'classic-school', kind: 'source', title: '完成来源标注', description: '标注出处和审核状态；无法核对的内容明确写为待核实。', target: 1, points: 10, season: '四时' },
  { id: 'clinic-safety-tour', sceneId: 'clinic', kind: 'clinic', title: '完成医馆安全导览', description: '了解 NPC 学习边界、个人资料隔离和医馆专业服务入口。', target: 1, points: 20, season: '全年' },
  { id: 'compatibility-basics', sceneId: 'herb-market', kind: 'safety', title: '认识一条配伍规则', description: '记录原文、版本和适用范围；资料不全时标记待核实。', target: 1, points: 15, season: '四时' },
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

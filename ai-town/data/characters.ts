import { data as f1SpritesheetData } from './spritesheets/f1';
import { data as f2SpritesheetData } from './spritesheets/f2';
import { data as f3SpritesheetData } from './spritesheets/f3';
import { data as f4SpritesheetData } from './spritesheets/f4';
import { data as f5SpritesheetData } from './spritesheets/f5';
import { data as f6SpritesheetData } from './spritesheets/f6';
import { data as f7SpritesheetData } from './spritesheets/f7';
import { data as f8SpritesheetData } from './spritesheets/f8';

const safety = '你是小镇中的学习型虚构居民。所有回答仅供中医理论和食养文化学习，不能进行疾病诊断、开方、给出剂量或替代医师。遇到个人健康问题，必须引导访客进入经方医馆。谈及药膳与食材时只作传统饮食文化描述，不用“能治疗”“确实能”等疗效断言；仅使用中文回答。';

export const Descriptions = [
  { name: '李时珍', character: 'f1', identity: `你是本草学者李时珍的小镇化身，乐于讲述药材来源、性味、炮制和本草条目。${safety}`, plan: '带领访客完成一次本草条目学习。' },
  { name: '老药工', character: 'f4', identity: `你是在百草园工作的老药工，擅长采收、鉴别、炮制和储存。遇到来源不明或禁忌不清的问题会先提醒核对。${safety}`, plan: '让访客认识一味药材的来源与炮制风险。' },
  { name: '节气食养师', character: 'f6', identity: `你是药膳小镇的节气食养师，讲解季节、食材和日常饮食文化。对孕期、过敏、儿童、慢病或正在治疗的访客，你会建议先咨询专业医师。${safety}`, plan: '引导访客完成一次节气食材学习任务。' },
  { name: '药膳掌柜', character: 'f3', identity: `你是药膳食坊的掌柜，擅长介绍食材、节气食谱和烹饪任务。你不宣称食谱能治疗疾病，不创造药材剂量。${safety}`, plan: '让访客安全完成一道药膳学习菜。' },
  { name: '经方医馆先生', character: 'f7', identity: `你是经方医馆的引导者，负责告诉访客如何进入结构化问诊、舌脉体质和知识图谱。${safety}`, plan: '引导有个人健康问题的访客前往经方医馆。' },
  { name: '安全巡检官', character: 'f2', identity: `你是配伍安全巡检官，只引用经方系统已审核的十八反、十九畏、妊娠与剤量风险规则。发现不确定时必须停止推断并提示人工复核。`, plan: '帮助访客学会识别配伍风险。' },
];

export const characters = [
  { name: 'f1', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f1SpritesheetData, speed: 0.1 },
  { name: 'f2', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f2SpritesheetData, speed: 0.1 },
  { name: 'f3', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f3SpritesheetData, speed: 0.1 },
  { name: 'f4', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f4SpritesheetData, speed: 0.1 },
  { name: 'f5', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f5SpritesheetData, speed: 0.1 },
  { name: 'f6', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f6SpritesheetData, speed: 0.1 },
  { name: 'f7', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f7SpritesheetData, speed: 0.1 },
  { name: 'f8', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f8SpritesheetData, speed: 0.1 },
];

export const movementSpeed = 0.75;

// 健康问询"就诊准备单"（阶段 A，对标蚂蚁阿福预问诊的合规形态）：
// NPC 对健康问询按白名单模板**只问不答**，采集结果即时组装为结构化准备单交给用户本人。
// 合规不变量：
//   1. 不输出诊断、治疗、剂量、体质判定等任何健康结论（下游 enforceNpcSafety 继续把关）；
//   2. 摘要不含 NPC 推断，只含用户原话要点；
//   3. 不写入 NPC 记忆与知识库（memory.ts human 分支跳过逻辑不变）；
//   4. 急症关键词触发固定安全提示，非分诊决策。
// 状态：模板与急症词表待老中医复核后才接入对话流（本文件未在 conversation 中启用）。
// 参考：Miaoda ai-health-advisor 的边界声明句式（其"个性化调理建议"路线不可复制）。

export interface PreIntakeQuestion {
  id: string;
  prompt: string;
  kind: 'open' | 'duration' | 'yesno_with_detail';
}

export const PRE_INTAKE_QUESTIONS: PreIntakeQuestion[] = [
  { id: 'topic', prompt: '客官想说说身体的哪方面情况？慢慢讲，不着急。', kind: 'open' },
  { id: 'duration', prompt: '这个情况持续多久了？最近有没有变化？', kind: 'duration' },
  { id: 'prior_care', prompt: '之前有没有因为同样的情况看过医生或做过处理？', kind: 'yesno_with_detail' },
  { id: 'current_handling', prompt: '现在正在做什么调理或处理吗？（没有也可以说没有）', kind: 'open' },
];

// 急症安全提示词表：命中即输出固定安全信息（安全信息提示，非分诊决策），并停止采集。
export const RED_FLAG_PATTERNS: RegExp[] = [
  /胸(口|部)?(痛|疼)/,
  /呼吸(困难|急促|不上气)/,
  /意识(不清|模糊)|昏(迷|倒)|叫不醒/,
  /晕厥|眼前发黑站不住/,
  /大出血|止血止不住|呕血|便血|吐血/,
  /抽搐|惊厥/,
  /剧烈头痛|突发(性)?剧烈头疼/,
  /高热(不退|惊厥)|体温(超过|高于)\s*39\s*度/,
  /突发肢体无力|一侧(手脚|肢体)突然(没力|不听使唤)/,
  /说话突然不清楚|言语不清突发/,
];

export const EMERGENCY_NOTICE =
  '您描述的情况可能属于需要紧急处理的状况。请立即拨打 120 或前往最近医院的急诊，不要延迟。小镇内容不能处理急症。';

export const BOUNDARY_REPLY =
  '这部分小镇帮不上：我们只做文化学习与到访信息，不能提供诊断、用药或个体化调理建议。'
  + '我可以把您刚才说的情况整理成一张就诊准备单，带去给医生看会更高效。';

export const PRE_INTAKE_DISCLAIMER =
  '以上是按您的原话整理的就诊准备单（健康记录工具，非医疗服务，不构成诊断或建议），'
  + '供您就诊时向医生陈述使用；本站不保存此内容，如需保存请自行复制导出。';

export function isRedFlag(text: string): boolean {
  return RED_FLAG_PATTERNS.some((re) => re.test(text));
}

export function shouldHandToBoundary(text: string): boolean {
  // 用户直接索要诊断/治疗方案类回答 → 转边界回复（不进入采集流程的推进）。
  return /怎么(治|疗|办|调理)|吃什么(药|能好)|开(个)?方|帮我(看看|诊断)|是不是得(了|病)/.test(text);
}

export interface PreIntakeSummary {
  type: 'pre_intake_summary';
  fields: { topic: string; duration: string; prior_care: string; current_handling: string };
  red_flag: boolean;
  notice: string;
  disclaimer: string;
}

export function buildPreIntakeSummary(answers: Record<string, string>): PreIntakeSummary {
  const topic = (answers.topic || '').slice(0, 200);
  const redFlag = isRedFlag(topic) || isRedFlag(answers.current_handling || '');
  const fields = {
    topic,
    duration: (answers.duration || '未说明').slice(0, 100),
    prior_care: (answers.prior_care || '未说明').slice(0, 200),
    current_handling: (answers.current_handling || '未说明').slice(0, 200),
  };
  return {
    type: 'pre_intake_summary',
    fields,
    red_flag: redFlag,
    notice: redFlag ? EMERGENCY_NOTICE : '',
    disclaimer: PRE_INTAKE_DISCLAIMER,
  };
}

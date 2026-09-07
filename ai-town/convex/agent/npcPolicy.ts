import type { GroundedEvidence } from './groundedKnowledge';

const NAVIGATION_OR_SOCIAL =
  /(?:怎么玩|怎么聊|怎么操作|怎么开始|如何开始|能做什么|可以聊什么|介绍(?:一下)?小镇|小镇玩法|你是谁|你叫什么)/;

const EVIDENCE_REQUIRED =
  /(?:功效|作用|主治|疗效|治疗|治愈|处方|开方|剂量|用量|多少克|多少毫克|每日服用|怎么吃|如何吃|一起吃|同食|做法|食谱|菜谱|烹饪步骤|煮多久|储存|保存|怎么挑|药膳|方剂|经方|配伍|禁忌|归经|性味|炮制|减肥|孕期|孕妇|儿童|婴幼儿|过敏|症状|病情|能不能吃|可不可以吃|适不适合吃)/;

/**
 * 只在用户明确索要药膳、药材或医疗事实时要求已审核证据。
 * 问候、玩法、导航和开放式闲聊可由角色自然回应，但仍不得补写事实。
 */
export function requiresApprovedEvidence(message: string): boolean {
  const normalized = message.normalize('NFKC').trim();
  if (!normalized || NAVIGATION_OR_SOCIAL.test(normalized)) return false;
  return EVIDENCE_REQUIRED.test(normalized);
}

export function npcKnowledgePolicy(evidence: GroundedEvidence[]): string[] {
  const common = [
    '你是药膳小镇的虚构学习型 NPC，不是真实历史人物或医师。',
    '问候、玩法、导航和普通交流要自然回答；不复述用户整句问题，不每轮重复自我介绍。',
    '不诊断、不开方、不给具体剂量或个体化用药建议；涉及个人健康时引导进入经方医馆。',
    '使用简洁自然的中文，通常 80至180 字，并给出一个可选的下一步问题。',
  ];
  if (evidence.length) {
    return [
      ...common,
      '药材、方剂、药膳做法、地方习俗和医疗相关事实只能使用本轮已审核证据。',
      '证据没有写出的名称、属性、步骤、数值和疗效不得补写，不伪造引用。',
    ];
  }
  return [
    ...common,
    '本轮没有匹配的已审核证据。可以自然闲聊、导航或询问用户想了解的方向，但不得补写药材功效、药膳做法、地方习俗或医疗事实。',
  ];
}

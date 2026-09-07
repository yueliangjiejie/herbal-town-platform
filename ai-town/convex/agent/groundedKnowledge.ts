export type GroundedEvidence = {
  title: string;
  summary: string;
  source: string;
  version?: string;
  evidence_complete?: boolean;
};

export const NPC_SCENE_BY_NAME: Record<string, string> = {
  李时珍: 'classic-school',
  老药工: 'herb-garden',
  节气食养师: 'food-kitchen',
  食养师: 'food-kitchen',
  药膳掌柜: 'food-kitchen',
  经方医馆先生: 'classic-school',
  经方先生: 'classic-school',
  安全巡检官: 'herb-market',
};

const CASUAL_MESSAGES = new Set([
  '你好',
  '您好',
  '嗨',
  'hello',
  'hi',
  '在吗',
  '谢谢',
  '感谢',
]);

export function isCasualMessage(message: string): boolean {
  const normalized = message
    .toLowerCase()
    .trim()
    .replace(/[ \t\r\n，,。.!！?？呀啊哦呢嘛～~]+$/g, '');
  return CASUAL_MESSAGES.has(normalized);
}

export function casualReply(npcName: string, message: string): string | undefined {
  const normalized = message.toLowerCase().trim().replace(/[\s，,。.!！?？呀啊哦呢嘛～~]+$/g, '');
  if (/^(谢谢|感谢|多谢|谢谢你|谢谢您|thanks|thank you)$/.test(normalized)) {
    return '不客气！还有什么想聊的，接着问就好。';
  }
  if (/^(你是谁|你叫什么|怎么称呼你|介绍一下自己)$/.test(normalized)) {
    return `我是小镇里的${npcName}，一位陪你学习本草文化的虚构居民。你想先了解哪个主题？`;
  }
  if (/^(怎么玩|怎么聊天|怎么操作|怎么开始|如何开始|你能做什么|可以聊什么)$/.test(normalized)) {
    return '在这里输入内容，点“发送”就能聊天。你可以说一个感兴趣的食材或本草主题；想换位居民聊，可以先结束交谈，再从居民列表选择。';
  }
  if (/^(你好|您好|嗨|hello|hi|在吗|在不在|早上好|晚上好|下午好)([，,\s]*(李时珍|老药工|老师))?$/.test(normalized)) {
    return '你好，我在！你想随便聊聊，还是有想了解的本草主题？';
  }
  return undefined;
}

export function buildGroundedEvidence(evidence: GroundedEvidence[]): string {
  return evidence.length
    ? evidence
        .map(
          (item, index) =>
            `[${index + 1}] ${item.title}\n内容：${item.summary}\n来源：${item.source}\n版本：${item.version ?? '未标注'}`,
        )
        .join('\n\n')
    : '未检索到已审核证据。';
}

export function noEvidenceReply(npcName: string): string {
  if (npcName === '经方医馆先生' || npcName === '经方先生') {
    return '我暂时没有检索到可供本轮回答的已审核资料。这里先不根据模型常识判断病情或方药；如涉及个人健康，请进入经方医馆，并由专业人员复核。你也可以换问经方条文、药材来源或学习方法。';
  }
  if (npcName === '老药工') {
    return '我暂时没有检索到这味药材的已审核卡片，所以不先补写结论。你可以换问药材正名、常见别名、来源鉴别、家庭储存，或鲜品与炮制品的差异。';
  }
  if (npcName === '节气食养师' || npcName === '食养师' || npcName === '药膳掌柜') {
    return '我暂时没有检索到这道食材或药膳的已审核资料，所以不先补写功效和做法。你可以换问食材正名、节气饮食文化、处理方法或食用安全边界。';
  }
  if (npcName === '安全巡检官') {
    return '我暂时没有检索到这条安全问题的已审核依据，所以不先猜测。你可以换问来源追溯、配伍规则、食用边界，或为什么某条内容需要人工复核。';
  }
  return '我暂时没有检索到可支撑回答的已审核资料，因此不使用模型常识补写。你可以换问本草来源、经典原文、药材鉴别或学习方法。';
}

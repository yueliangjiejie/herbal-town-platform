import { npcKnowledgePolicy, requiresApprovedEvidence } from './npcPolicy';

test('navigation and ordinary conversation do not require evidence', () => {
  expect(requiresApprovedEvidence('你好，请介绍一下小镇怎么玩')).toBe(false);
  expect(requiresApprovedEvidence('今天心情不错，陪我聊聊')).toBe(false);
});

test('recipes efficacy and medical requests require approved evidence', () => {
  for (const message of [
    '这道药膳怎么做',
    '桂枝有什么功效',
    '孕期能不能吃',
    '荷叶和决明子可以一起吃吗',
  ]) {
    expect(requiresApprovedEvidence(message)).toBe(true);
  }
});

test('no-evidence prompt permits conversation but forbids factual completion', () => {
  const prompt = npcKnowledgePolicy([]).join('\n');
  expect(prompt).toContain('可以自然闲聊');
  expect(prompt).toContain('不得补写药材功效');
});

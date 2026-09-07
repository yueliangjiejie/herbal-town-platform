import { casualReply } from './groundedKnowledge';

test('greetings, thanks and navigation get distinct relevant replies', () => {
  expect(casualReply('李时珍', '你好！')).toContain('你好，我在');
  expect(casualReply('李时珍', '谢谢你')).toContain('不客气');
  expect(casualReply('李时珍', '你是谁？')).toContain('虚构居民');
  expect(casualReply('李时珍', '怎么聊天')).toContain('发送');
});

test('mixed greetings and medical or knowledge requests still require controlled retrieval', () => {
  for (const question of ['你好，孕期能吃生姜吗', '谢谢，请给我开药', '生姜怎么储存', '你能做什么？能治疗咳嗽吗']) {
    expect(casualReply('李时珍', question)).toBeUndefined();
  }
});

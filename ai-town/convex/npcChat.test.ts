import { buildNpcMessages } from './npcChat';

test('builds a role-specific grounded prompt without inventing evidence', () => {
  const messages = buildNpcMessages('diet-kitchenkeeper', '绿豆怎么吃？', [], []);
  expect(messages[0].content).toContain('你是药膳掌柜');
  expect(messages[0].content).toContain('未检索到已审核证据');
  expect(messages.at(-1)).toEqual({ role: 'user', content: '绿豆怎么吃？' });
});

test('includes approved evidence and only recent history', () => {
  const history = Array.from({ length: 8 }, (_, index) => ({ role: index % 2 ? 'assistant' as const : 'user' as const, text: `m${index}` }));
  const messages = buildNpcMessages('li-shizhen', '说说桂枝', [{ title: '桂枝卡', summary: '学习摘要', source: '已审核来源', version: 'v1' }], history);
  expect(messages[0].content).toContain('桂枝卡');
  expect(messages[0].content).toContain('已审核来源');
  expect(messages).toHaveLength(8);
});

test('safety inspector asks a clarifying question for a single herb instead of refusing', () => {
  const messages = buildNpcMessages('safety-inspector', '白芨', [], []);
  expect(messages[0].content).toContain('用户只说一味药名时，不要拒答');
  expect(messages[0].content).toContain('不要只回复“无法确认”');
});

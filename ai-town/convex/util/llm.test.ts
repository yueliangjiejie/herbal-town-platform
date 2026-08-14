import { getLLMConfig, localHashEmbedding } from './llm';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

test('uses DeepSeek V4 Flash with a local conversational-memory embedding', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  process.env.LLM_PROVIDER = 'deepseek';
  process.env.DEEPSEEK_API_KEY = 'test-key';

  expect(getLLMConfig()).toMatchObject({
    provider: 'deepseek',
    url: 'https://api.deepseek.com',
    chatModel: 'deepseek-v4-flash',
    embeddingModel: 'local-hash-1024',
    apiKey: 'test-key',
  });
});

test('fails clearly when DeepSeek is selected without a key', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  delete process.env.DEEPSEEK_API_KEY;
  process.env.LLM_PROVIDER = 'deepseek';

  expect(() => getLLMConfig()).toThrow('DEEPSEEK_API_KEY is required');
});

test('uses Zhipu OpenAI-compatible chat with local conversational-memory embeddings', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  process.env.DEEPSEEK_API_KEY = 'old-provider-key';
  process.env.LLM_PROVIDER = 'zhipu';
  process.env.ZHIPU_API_KEY = 'test-key';

  expect(getLLMConfig()).toMatchObject({
    provider: 'zhipu',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    chatPath: '/chat/completions',
    chatModel: 'glm-4.7-flash',
    embeddingModel: 'local-hash-1024',
    apiKey: 'test-key',
  });
});

test('fails clearly when Zhipu is selected without a key', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  delete process.env.ZHIPU_API_KEY;
  process.env.LLM_PROVIDER = 'zhipu';

  expect(() => getLLMConfig()).toThrow('ZHIPU_API_KEY is required');
});

test('local conversational-memory embedding is deterministic and normalized', () => {
  const first = localHashEmbedding('桂枝 生姜 药膳');
  const second = localHashEmbedding('桂枝 生姜 药膳');

  expect(first).toHaveLength(1024);
  expect(second).toEqual(first);
  expect(Math.sqrt(first.reduce((sum, value) => sum + value * value, 0))).toBeCloseTo(1);
});

import { getLLMConfig, getLLMRuntimeOverride, localHashEmbedding, setLLMRuntimeOverride } from './llm';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  setLLMRuntimeOverride(null);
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

describe('runtime model override (一键换模型)', () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.TOGETHER_API_KEY;
    delete process.env.LLM_API_URL;
    delete process.env.LLM_PROVIDER;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.ZHIPU_API_KEY;
  });

  test('overrides base provider when the matching key exists', () => {
    process.env.ZHIPU_API_KEY = 'zhipu-key';
    setLLMRuntimeOverride({ provider: 'zhipu', chatModel: 'glm-5.3-flash' });

    expect(getLLMConfig()).toMatchObject({
      provider: 'zhipu',
      chatModel: 'glm-5.3-flash',
      embeddingModel: 'local-hash-1024',
      apiKey: 'zhipu-key',
    });
    expect(getLLMRuntimeOverride()).toEqual({ provider: 'zhipu', chatModel: 'glm-5.3-flash' });
  });

  test('falls back to base config when the override key is missing', () => {
    process.env.DEEPSEEK_API_KEY = 'deepseek-key';
    process.env.LLM_PROVIDER = 'deepseek';
    setLLMRuntimeOverride({ provider: 'zhipu', chatModel: 'glm-4.7-flash' });

    expect(getLLMConfig()).toMatchObject({
      provider: 'deepseek',
      chatModel: 'deepseek-v4-flash',
      apiKey: 'deepseek-key',
    });
  });

  test('custom (OpenCode Zen) override uses the deployed gateway env', () => {
    process.env.LLM_API_KEY = 'zen-key';
    process.env.LLM_API_URL = 'https://opencode.ai/zen';
    setLLMRuntimeOverride({ provider: 'custom', chatModel: 'nemotron-3-ultra-free' });

    expect(getLLMConfig()).toMatchObject({
      provider: 'custom',
      url: 'https://opencode.ai/zen',
      chatModel: 'nemotron-3-ultra-free',
      embeddingModel: 'local-hash-1024',
      apiKey: 'zen-key',
    });
  });
});

test('runtime override switches provider/model when the key exists', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  process.env.LLM_PROVIDER = 'deepseek';
  process.env.DEEPSEEK_API_KEY = 'test-key';

  setLLMRuntimeOverride({ provider: 'deepseek', chatModel: 'deepseek-chat' });
  expect(getLLMConfig()).toMatchObject({
    provider: 'deepseek',
    chatModel: 'deepseek-chat',
    apiKey: 'test-key',
    embeddingModel: 'local-hash-1024',
  });
  expect(getLLMRuntimeOverride()).toEqual({ provider: 'deepseek', chatModel: 'deepseek-chat' });
});

test('runtime override falls back to base config when the target key is missing', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  delete process.env.LLM_API_URL;
  delete process.env.ZHIPU_API_KEY;
  process.env.LLM_PROVIDER = 'deepseek';
  process.env.DEEPSEEK_API_KEY = 'test-key';

  setLLMRuntimeOverride({ provider: 'zhipu', chatModel: 'glm-4.7-flash' });
  expect(getLLMConfig()).toMatchObject({ provider: 'deepseek', chatModel: 'deepseek-v4-flash' });
});

test('runtime override builds OpenCode Zen config from LLM_API_KEY/LLM_API_URL', () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.TOGETHER_API_KEY;
  process.env.LLM_PROVIDER = 'deepseek';
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.LLM_API_KEY = 'zen-key';
  process.env.LLM_API_URL = 'https://opencode.ai/zen';

  setLLMRuntimeOverride({ provider: 'custom', chatModel: 'deepseek-v4-flash-free' });
  expect(getLLMConfig()).toMatchObject({
    provider: 'custom',
    url: 'https://opencode.ai/zen',
    chatModel: 'deepseek-v4-flash-free',
    embeddingModel: 'local-hash-1024',
    apiKey: 'zen-key',
  });
});

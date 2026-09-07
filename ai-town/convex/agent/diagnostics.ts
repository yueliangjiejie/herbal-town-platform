import { internalAction } from '../_generated/server';
import { chatCompletion, getLLMConfig } from '../util/llm';
import { loadLLMOverride } from '../llmSettings';

// 生产 LLM 链路自检：部署后由 CI 调用，直接暴露模型配置问题
// （密钥缺失、Key 失效、余额不足、供应商不可达），避免线上只能看到降级话术。
export const llmPing = internalAction({
  args: {},
  handler: async (ctx) => {
    await loadLLMOverride(ctx);
    const config = getLLMConfig();
    const started = Date.now();
    try {
      const { content } = await chatCompletion({
        messages: [{ role: 'user', content: '请只回复两个字：在线' }],
        max_tokens: 16,
      });
      return {
        ok: true,
        provider: config.provider,
        model: config.chatModel,
        ms: Date.now() - started,
        sample: content.slice(0, 40),
      };
    } catch (error) {
      return {
        ok: false,
        provider: config.provider,
        model: config.chatModel,
        ms: Date.now() - started,
        error: String((error as Error)?.message ?? error).slice(0, 400),
      };
    }
  },
});

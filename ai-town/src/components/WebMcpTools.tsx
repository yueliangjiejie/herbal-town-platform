import { useEffect } from 'react';

// WebMCP（实验性浏览器 API）：把小镇的只读检索与导航能力注册给页面内的 AI Agent。
// 浏览器不支持时静默跳过；组件卸载时通过 AbortSignal 注销全部工具。
interface WebMcpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
  signal?: AbortSignal;
}

const apiBase = (import.meta.env.VITE_TCM_API_URL as string | undefined) ?? '/api';
const SAFETY_NOTICE = '仅用于文化学习，不构成诊断、处方或个体化用药建议。';

export function WebMcpTools() {
  useEffect(() => {
    const modelContext = (navigator as unknown as {
      modelContext?: { registerTool: (spec: WebMcpToolSpec) => unknown };
    }).modelContext;
    if (!modelContext?.registerTool) return;

    const controller = new AbortController();
    const register = (spec: Omit<WebMcpToolSpec, 'signal'>) => modelContext.registerTool({ ...spec, signal: controller.signal });

    register({
      name: 'search_knowledge_cards',
      description: '检索本草药膳小镇已审核的经方知识卡，返回标题、摘要与来源；未命中返回空列表，不猜测。',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string', description: '关键词，匹配标题或摘要' } },
        required: ['query'],
      },
      execute: async (args) => {
        const query = String((args as { query?: string }).query ?? '').trim().toLowerCase();
        const resp = await fetch(`${apiBase}/town/public/knowledge-cards`);
        const payload = await resp.json();
        const cards = ((payload?.data?.cards ?? []) as Array<Record<string, string>>).filter(
          (c) => !query || (c.title ?? '').toLowerCase().includes(query) || (c.summary ?? '').toLowerCase().includes(query),
        );
        return {
          count: cards.length,
          cards: cards.map((c) => ({ id: c.id, title: c.title, summary: c.summary, source: c.source })),
          notice: SAFETY_NOTICE,
        };
      },
    });

    register({
      name: 'open_city_guide',
      description: '打开城市的药膳文化导览页；不传参数时返回可选城市列表。',
      inputSchema: {
        type: 'object',
        properties: { city_id: { type: 'string', description: '城市标识（如 nanning）或城市名' } },
      },
      execute: async (args) => {
        const resp = await fetch(`${apiBase}/town/public/city-assets`);
        const payload = await resp.json();
        const items = (payload?.data?.items ?? []) as Array<Record<string, string>>;
        const cityId = String((args as { city_id?: string }).city_id ?? '').trim();
        if (!cityId) {
          return { cities: items.map((i) => ({ city_id: i.city_id, hometown: i.hometown, province: i.province })) };
        }
        const hit = items.find((i) => i.city_id === cityId || (i.hometown ?? '').includes(cityId));
        if (!hit) return { error: `未找到城市：${cityId}` };
        window.location.assign(`/town/city/${hit.city_id}/`);
        return { navigating: true, city: hit.hometown, notice: SAFETY_NOTICE };
      },
    });

    return () => controller.abort();
  }, []);
  return null;
}

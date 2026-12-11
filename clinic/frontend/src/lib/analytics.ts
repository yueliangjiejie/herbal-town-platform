// 经方医馆前端 · 漏斗事件出口（strat-2026-12-03-fbf21bec · 构建修复）
//
// 与 ai-town/src/lib/funnelEvents.ts 保持同一事件契约，只记两个漏斗事件：
// - 'use'（用了工具）：访客真实使用工具的动作，按会话去重，同一会话只上报一次；
// - 'fun:result'（拿到结果）：产出可见结果的时刻，按结果标识去重。
// 统一经 window.plausible 队列上报（脚本由构建期 scripts/inject-analytics.mjs 注入，
// 脚本加载完成前的事件先入队，不会丢失）；不新建第二套采集端点，不新增其它事件名；
// 空/空白 action 一律拒发；props 只含 action 与匿名 sessionId 等非敏感字段，
// 不含账号、健康或问诊信息。本文件零依赖、自包含，可在 vue-tsc 严格模式下编译。

type PlausibleProps = Record<string, string | number | boolean>;

type PlausibleFunction = (eventName: string, options?: { props?: PlausibleProps }) => void;

type PlausibleQueueFunction = PlausibleFunction & { q?: unknown[] };

declare global {
  interface Window {
    plausible?: PlausibleFunction;
  }
}

export type FunnelEventName = 'use' | 'fun:result';

const USE_SENT_KEY = 'clinic-funnel-use-sent';
const SESSION_ID_KEY = 'clinic-funnel-session-id';
const OBSERVER_EVENT = 'town:funnel-event';

const seenResultIds = new Set<string>();

// 复用 Plausible 官方 snippet 的队列模式：脚本未就绪时先把调用挂到 window.plausible.q，
// 正式脚本加载后消费该队列，脚本加载完成前的事件不丢。
export function plausibleQueue(): void {
  if (typeof window === 'undefined') return;
  if (typeof window.plausible === 'function') return;
  const queue: unknown[] = [];
  // strict 的 vue-tsc -b 不接受把裸函数字面量直接赋给「函数 & 可选属性」交叉类型；
  // 与 ai-town/src/lib/funnelEvents.ts 相同：先按纯函数签名定义，再经类型断言挂上 q 队列。
  const enqueue: PlausibleFunction = (eventName, options) => {
    queue.push([eventName, options]);
  };
  (enqueue as PlausibleQueueFunction).q = queue;
  window.plausible = enqueue;
}

function readSessionId(): string {
  if (typeof window === 'undefined') return 'anonymous';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_ID_KEY, id);
    return id;
  } catch {
    // sessionStorage 不可用（如隐私模式）时退化为匿名会话标识。
    return 'anonymous';
  }
}

function send(name: FunnelEventName, props: PlausibleProps): void {
  if (typeof window === 'undefined') return;
  plausibleQueue();
  const plausible = window.plausible;
  if (typeof plausible !== 'function') return;
  plausible(name, { props });
  // 本地观测口：与 ai-town 相同的 town:funnel-event CustomEvent，便于控制台直接核对
  // 这两条事件；这是页面内部事件，不产生任何新增网络埋点。
  window.dispatchEvent(new CustomEvent(OBSERVER_EVENT, { detail: { name, props } }));
}

// 用了工具（use）：同一访客会话只上报一次。
export function trackUse(options: { action: string } & PlausibleProps): void {
  const { action, ...rest } = options;
  if (!action || !action.trim()) return;
  if (typeof window === 'undefined') return;
  try {
    if (window.sessionStorage.getItem(USE_SENT_KEY)) return;
    window.sessionStorage.setItem(USE_SENT_KEY, '1');
  } catch {
    // sessionStorage 不可用时跳过会话去重，事件仍会经 send 正常上报一次。
  }
  send('use', { action, ...rest, sessionId: readSessionId() });
}

// 拿到结果（fun:result）：同一结果标识只上报一次；未提供 resultId 时按 action 去重。
export function trackResult(options: { action: string; resultId?: string } & PlausibleProps): void {
  const { action, resultId, ...rest } = options;
  if (!action || !action.trim()) return;
  const dedupeKey = resultId ?? action;
  if (seenResultIds.has(dedupeKey)) return;
  seenResultIds.add(dedupeKey);
  const props: PlausibleProps = { ...rest };
  if (resultId) props.resultId = resultId;
  send('fun:result', { action, ...props, sessionId: readSessionId() });
}

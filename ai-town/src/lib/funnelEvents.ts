// 小镇漏斗事件唯一出口：use（用了工具）与 fun:result（拿到结果）。
//
// 上报通道复用 Analytics.tsx 注入的自托管 Plausible 脚本（plausible.shipsolo.io）：
// 这里只调用 window.plausible(name, { props })，不新建第二套采集端点或脚本。
// 脚本尚未加载完成时，按 Plausible 官方 snippet 的约定先写入 window.plausible.q，
// 脚本加载后会按顺序补发，因此页面刚打开时的真实交互不会丢事件。

export type FunnelEventName = 'use' | 'fun:result';

export type FunnelEventInput = {
  /** 真实交互的语义标签，例如 open-resident-panel / send-message / npc-reply。 */
  action: string;
  conversationId?: string;
  messageId?: string;
  playerId?: string;
  cardId?: string;
};

type FunnelEventProps = Record<string, string>;
type FunnelEventSink = (name: FunnelEventName, props: FunnelEventProps) => void;

type PlausibleOptions = { props?: Record<string, string | number | boolean> };
type PlausibleFunction = ((name: string, options?: PlausibleOptions) => void) & { q?: unknown[] };

declare global {
  interface Window {
    plausible?: PlausibleFunction;
  }
}

const SESSION_STORAGE_KEY = 'herbal-town-funnel-session';
const SENT_STORAGE_PREFIX = 'herbal-town-funnel-sent:';
const USE_FLAG = `${SENT_STORAGE_PREFIX}use`;
const RESULT_FLAG_PREFIX = `${SENT_STORAGE_PREFIX}fun:result:`;

// sessionStorage 不可用（隐私模式、SSR、单元测试）时的内存兜底：同一次运行内照样去重。
const memorySent = new Set<string>();
let memorySessionId: string | undefined;
let testSink: FunnelEventSink | undefined;

function sessionStorageSafe(): Storage | undefined {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

function randomId(): string {
  const cryptoApi = typeof globalThis.crypto === 'undefined' ? undefined : globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  return `funnel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 匿名会话标识：只用于把同一会话的漏斗事件串起来，不含账号、健康或问诊信息。 */
export function funnelSessionId(): string {
  const storage = sessionStorageSafe();
  if (storage) {
    try {
      const saved = storage.getItem(SESSION_STORAGE_KEY);
      if (saved) return saved;
      const created = randomId();
      storage.setItem(SESSION_STORAGE_KEY, created);
      return created;
    } catch {
      // 存储被拒绝时退回内存会话
    }
  }
  if (!memorySessionId) memorySessionId = randomId();
  return memorySessionId;
}

/** 与 Plausible 官方 snippet 等价的事件队列，由 Analytics.tsx 注入的同一份脚本消费。 */
export function plausibleQueue(): PlausibleFunction | undefined {
  if (typeof window === 'undefined') return undefined;
  if (window.plausible) return window.plausible;
  const queue: unknown[] = [];
  const enqueue = ((name: string, options?: PlausibleOptions) => {
    queue.push([name, options]);
  }) as PlausibleFunction;
  enqueue.q = queue;
  window.plausible = enqueue;
  return enqueue;
}

function flagSent(flag: string): boolean {
  if (memorySent.has(flag)) return true;
  const storage = sessionStorageSafe();
  if (!storage) return false;
  try {
    return storage.getItem(flag) === '1';
  } catch {
    return false;
  }
}

function markFlag(flag: string) {
  memorySent.add(flag);
  const storage = sessionStorageSafe();
  if (!storage) return;
  try {
    storage.setItem(flag, '1');
  } catch {
    // 忽略：内存标记已经生效
  }
}

// 纯本地观测事件：方便在浏览器里核对漏斗，不产生任何额外上报请求。
function notifyLocalObservers(name: FunnelEventName, props: FunnelEventProps) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  if (typeof CustomEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent('town:funnel-event', { detail: { name, props } }));
  } catch {
    // 观测失败不影响已排队的上报
  }
}

function deliver(name: FunnelEventName, props: FunnelEventProps): boolean {
  if (testSink) {
    testSink(name, props);
    return true;
  }
  const plausible = plausibleQueue();
  if (!plausible) return false;
  plausible(name, { props });
  notifyLocalObservers(name, props);
  return true;
}

function buildProps(input: FunnelEventInput): FunnelEventProps | undefined {
  const action = input.action?.trim();
  // 没有语义标签就不上报：两个事件都必须带非空 payload。
  if (!action) return undefined;
  const props: FunnelEventProps = { action, sessionId: funnelSessionId() };
  const passthrough = ['conversationId', 'messageId', 'playerId', 'cardId'] as const;
  for (const key of passthrough) {
    const value = input[key];
    if (typeof value === 'string' && value.trim()) props[key] = value.trim();
  }
  return props;
}

// fun:result 按“这一次结果”去重：同一条回复/同一张卡重复渲染不会重复上报。
function resultFlag(input: FunnelEventInput): string {
  const identity = (input.messageId ?? input.cardId ?? input.conversationId ?? input.action).trim();
  return `${RESULT_FLAG_PREFIX}${identity}`;
}

function send(name: FunnelEventName, flag: string, input: FunnelEventInput): boolean {
  const props = buildProps(input);
  if (!props) return false;
  if (flagSent(flag)) return false;
  if (!deliver(name, props)) return false;
  markFlag(flag);
  return true;
}

/** 用了工具：同一会话内只记录一次（首个真实交互胜出）。 */
export function trackUse(input: FunnelEventInput): boolean {
  return send('use', USE_FLAG, input);
}

/** 拿到结果：结果真正可见时记录，同一结果不重复记录。 */
export function trackResult(input: FunnelEventInput): boolean {
  return send('fun:result', resultFlag(input), input);
}

/** 仅用于单元测试：替换投递目标，避免测试触发真实上报。 */
export function setFunnelEventSink(next?: FunnelEventSink) {
  testSink = next;
}

/** 仅用于单元测试：清空会话 id 与去重标记。 */
export function resetFunnelEventsForTests() {
  testSink = undefined;
  memorySent.clear();
  memorySessionId = undefined;
  const storage = sessionStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
    storage.removeItem(USE_FLAG);
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key) keys.push(key);
    }
    for (const key of keys) {
      if (key.startsWith(RESULT_FLAG_PREFIX)) storage.removeItem(key);
    }
  } catch {
    // 忽略：内存标记已清理
  }
}

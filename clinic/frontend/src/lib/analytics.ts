/**
 * 前端事件上报的唯一出口。
 *
 * 通道：自托管 Plausible 自定义事件 `window.plausible(name, { props })`，与仓库既有链路一致
 * （生产构建时由 clinic/frontend/scripts/inject-analytics.mjs 注入脚本）。本模块不自建
 * <script>，不做重试，也不承担任何加载职责。
 *
 * 约束：
 * - 只发送白名单事件名（'use' / 'fun:result'），其余事件名直接丢弃，不发送任何数据；
 * - 无 window（SSR / 构建期）、通道未配置、调用异常时静默降级；
 * - 同步返回，不抛错到调用方，不阻塞交互。
 */

export type TrackedEventName = 'use' | 'fun:result'

export type TrackedEventProps = Record<string, string | number | boolean>

type PlausibleReporter = ((name: string, options?: { props?: TrackedEventProps }) => void) & {
  q?: unknown[]
}

type PlausibleHost = { plausible?: PlausibleReporter }

const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']

// Plausible 官方队列形态：脚本尚未加载（defer 中或未配置）时先入队，脚本加载后自动冲刷。
function resolveReporter(host: PlausibleHost): PlausibleReporter | null {
  const existing = host.plausible
  if (typeof existing === 'function') return existing

  const previousQueue: unknown[] = existing && Array.isArray(existing.q) ? existing.q : []

  const queued = function (this: unknown): void {
    const queue = (queued.q = queued.q ?? [])
    queue.push(arguments)
  } as unknown as PlausibleReporter

  queued.q = previousQueue
  host.plausible = queued
  return queued
}

export function trackEvent(name: string, props?: TrackedEventProps): void {
  if (!ALLOWED_EVENTS.includes(name)) return
  if (typeof window === 'undefined') return

  try {
    const reporter = resolveReporter(window as unknown as PlausibleHost)
    if (!reporter) return
    reporter(name, props ? { props: { ...props } } : undefined)
  } catch {
    // 静默降级：埋点永不阻塞页面交互，也永不向调用方抛错。
  }
}

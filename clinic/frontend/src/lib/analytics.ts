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

type PlausibleOptions = { props?: TrackedEventProps }

type PlausibleReporter = ((name: string, options?: PlausibleOptions) => void) & {
  q?: unknown[]
}

type PlausibleHost = { plausible?: PlausibleReporter }

const ALLOWED_EVENTS: readonly string[] = ['use', 'fun:result']

// Plausible 官方队列形态：脚本尚未加载（defer 中或未配置）时先入队，脚本加载后自动冲刷。
function resolveReporter(host: PlausibleHost): PlausibleReporter | null {
  const existing = host.plausible

  // 未冲刷队列：必须在 typeof 判断之前读取。若先做 typeof 判断并提前返回，existing 会被
  // 收窄为 undefined，之后再访问 q（无论直接读 existing.q 还是经可选链 existing?.q）都会
  // 触发 TS2339；在收窄前读取，q 是 PlausibleReporter 的可选属性，可安全编译。同一数组
  // 引用被保留，脚本加载后的冲刷仍能带走这些事件。
  const pendingArgs: unknown[] | undefined = existing?.q
  if (typeof existing === 'function') return existing

  const queue: unknown[] = Array.isArray(pendingArgs) ? pendingArgs : []

  // 队列桩：闭包持有同一个队列数组；不在自身初始化表达式里引用自身，也不使用 arguments，
  // 保证 vue-tsc 严格模式可编译；入队/冲刷行为与 Plausible 官方入队桩一致。
  const stub = ((...args: unknown[]) => {
    queue.push(args)
  }) as unknown as PlausibleReporter

  stub.q = queue
  host.plausible = stub
  return stub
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

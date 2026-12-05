import { useEffect } from 'react';

// 自托管 Plausible 统计（实例在 plausible.shipsolo.io）。
// 静态页与 dist/index.html 已在构建期注入同样的标签；此组件兜底覆盖
// 开发模式与未跑静态页后处理的构建，并通过查重保证不重复加载、不重复计数。
const PLAUSIBLE_DOMAIN = (import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined) ?? 'healgardens.com';
const PLAUSIBLE_SRC = (import.meta.env.VITE_PLAUSIBLE_SRC as string | undefined) ?? 'https://plausible.shipsolo.io/js/script.js';

export function AnalyticsScripts() {
  useEffect(() => {
    if (!PLAUSIBLE_DOMAIN) return;
    if (document.querySelector(`script[data-domain="${PLAUSIBLE_DOMAIN}"]`)) return;
    const script = document.createElement('script');
    script.defer = true;
    script.dataset.domain = PLAUSIBLE_DOMAIN;
    script.src = PLAUSIBLE_SRC;
    document.head.appendChild(script);
  }, []);
  return null;
}

// 增长事件名与运营侧 Plausible 目标保持一致，避免调用处拼写漂移。
export const USE_EVENT = 'use';
export const FUN_RESULT_EVENT = 'fun:result';

type PlausibleTracker = (
  event: string,
  options?: { props?: Record<string, string | number | boolean> },
) => void;

// 复用页面已加载的 Plausible 脚本上报自定义事件。
// 脚本尚未就绪或转交抛错时返回 false 并静默跳过：不排队补发，避免失败/中断路径被事后误报，
// 也保证埋点异常永不阻塞调用处的交互（如进入小镇的点击）。
export function trackPlausibleEvent(
  event: string,
  props?: Record<string, string | number | boolean>,
) {
  if (typeof window === 'undefined') return false;
  const plausible = (window as unknown as { plausible?: PlausibleTracker }).plausible;
  if (typeof plausible !== 'function') return false;
  try {
    plausible(event, props ? { props } : undefined);
  } catch {
    return false;
  }
  return true;
}

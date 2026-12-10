import { useEffect } from 'react';
import { plausibleQueue } from '../lib/funnelEvents';

// 自托管 Plausible 统计（实例在 plausible.shipsolo.io）。
// 静态页与 dist/index.html 已在构建期注入同样的标签；此组件兜底覆盖
// 开发模式与未跑静态页后处理的构建，并通过查重保证不重复加载、不重复计数。
const PLAUSIBLE_DOMAIN = (import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined) ?? 'healgardens.com';
const PLAUSIBLE_SRC = (import.meta.env.VITE_PLAUSIBLE_SRC as string | undefined) ?? 'https://plausible.shipsolo.io/js/script.js';

export function AnalyticsScripts() {
  useEffect(() => {
    // 漏斗自定义事件（use / fun:result）必须复用这一套上报通道：
    // 先按 Plausible 官方 snippet 建立队列，脚本加载完成前的事件也不会丢。
    plausibleQueue();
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

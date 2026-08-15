import { ReactNode } from 'react';
import { ConvexReactClient, ConvexProvider } from 'convex/react';
// import { ConvexProviderWithClerk } from 'convex/react-clerk';
// import { ClerkProvider, useAuth } from '@clerk/clerk-react';

/**
 * Determines the Convex deployment to use.
 *
 * We perform load balancing on the frontend, by randomly selecting one of the available instances.
 * We use localStorage so that individual users stay on the same instance.
 */
function convexUrl(): string {
  const url = import.meta.env.VITE_CONVEX_URL as string;
  if (!url) {
    throw new Error('Couldn’t find the Convex deployment URL.');
  }
  return url;
}

const convex = new ConvexReactClient(convexUrl(), {
  unsavedChangesWarning: false,
  // 观测异常 WebSocket 关闭（多为网络/SSL 握手波动，Convex 会自动重连）
  onServerDisconnectError: (message: string) => {
    console.warn('[convex] 服务端异常关闭 WebSocket 连接：', message, '（多为网络/SSL 握手波动，Convex 会自动重连）');
  },
});

// 轻量连接健康监控：仅在重连次数/连接数变化时记录，避免刷屏
let lastSeenRetries = 0;
let lastSeenCount = 0;
const healthTimer = setInterval(() => {
  try {
    const state = convex.connectionState();
    if (state.connectionRetries > lastSeenRetries || state.connectionCount > lastSeenCount) {
      console.info('[convex] 连接状态变化', {
        retries: state.connectionRetries,
        count: state.connectionCount,
        wsConnected: state.isWebSocketConnected,
      });
      lastSeenRetries = state.connectionRetries;
      lastSeenCount = state.connectionCount;
    }
  } catch {
    /* 采样失败忽略 */
  }
}, 30000);
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => clearInterval(healthTimer));
}

export default function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    // <ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string}>
    // <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
    <ConvexProvider client={convex}>{children}</ConvexProvider>
    // </ConvexProviderWithClerk>
    // </ClerkProvider>
  );
}

import { useConvex } from 'convex/react';
import { useEffect, useState } from 'react';

export function useConvexConnectionState() {
  const convex = useConvex();
  const [connectionState, setConnectionState] = useState(() => convex.connectionState());

  useEffect(() => convex.subscribeToConnectionState(setConnectionState), [convex]);

  return connectionState;
}

export function reloadConvexConnection() {
  window.location.reload();
}

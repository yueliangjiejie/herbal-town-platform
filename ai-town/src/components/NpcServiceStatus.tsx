import { useEffect, useState } from 'react';

export default function NpcServiceStatus() {
  const [degraded, setDegraded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    // This endpoint reads recorded status; it never pings the model.
    fetch('/api/town/npc-status', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((body) => { if (!controller.signal.aborted) setDegraded(body?.data?.status === 'degraded'); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return degraded ? <p role="status" className="bg-amber-100 px-3 py-2 text-sm text-amber-950">NPC 智能服务暂时降级，地图、音乐和知识卡仍可使用。</p> : null;
}

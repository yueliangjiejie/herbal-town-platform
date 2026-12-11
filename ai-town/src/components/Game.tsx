import { useEffect, useRef, useState } from 'react';
import PixiGame from './PixiGame.tsx';

import { useElementSize } from 'usehooks-ts';
import { Stage } from '@pixi/react';
import { ConvexProvider, useConvex, useQuery } from 'convex/react';
import type { Viewport } from 'pixi-viewport';
import PlayerDetails from './PlayerDetails.tsx';
import InteractButton from './buttons/InteractButton.tsx';
import { api } from '../../convex/_generated/api';
import { useWorldHeartbeat } from '../hooks/useWorldHeartbeat.ts';
import { useHistoricalTime } from '../hooks/useHistoricalTime.ts';
import { DebugTimeManager } from './DebugTimeManager.tsx';
import { GameId } from '../../convex/aiTown/ids.ts';
import { useServerGame } from '../hooks/serverGame.ts';
import { reloadConvexConnection, useConvexConnectionState } from '../hooks/useConvexConnectionState.ts';

export const SHOW_DEBUG_UI = !!import.meta.env.VITE_SHOW_DEBUG_UI;

export default function Game() {
  const convex = useConvex();
  const [selectedElement, setSelectedElement] = useState<{
    kind: 'player';
    id: GameId<'players'>;
  }>();
  const [gameWrapperRef, { width, height }] = useElementSize();

  const worldStatus = useQuery(api.world.defaultWorldStatus);
  const worldId = worldStatus?.worldId;
  const engineId = worldStatus?.engineId;

  const game = useServerGame(worldId);

  // Send a periodic heartbeat to our world to keep it alive.
  useWorldHeartbeat();

  const worldState = useQuery(api.world.worldState, worldId ? { worldId } : 'skip');
  const { historicalTime, timeManager } = useHistoricalTime(worldState?.engine);
  const connectionState = useConvexConnectionState();
  const [connectionTimedOut, setConnectionTimedOut] = useState(false);

  const mapViewportRef = useRef<Viewport | undefined>(undefined);

  const realtimeReady = !!worldId && !!engineId && !!game;

  // 地图缩放控制：默认 contain 缩放已见全貌；＋/− 以当前比例乘系数，clampZoom 负责上下限。
  const worldMap = game?.worldMap;
  const fitScale =
    worldMap && width > 0 && height > 0
      ? Math.min(width / (worldMap.width * worldMap.tileDim), height / (worldMap.height * worldMap.tileDim)) || 1
      : 1;
  const zoomMap = (factor: number) => mapViewportRef.current?.zoom(factor);
  const resetMapView = () => {
    const viewport = mapViewportRef.current;
    if (!viewport || !worldMap) return;
    viewport.zoom(fitScale / (viewport.scale.x || 1));
    viewport.moveCenter((worldMap.width * worldMap.tileDim) / 2, (worldMap.height * worldMap.tileDim) / 2);
  };

  useEffect(() => {
    if (realtimeReady) {
      setConnectionTimedOut(false);
      return undefined;
    }
    const timeout = window.setTimeout(() => setConnectionTimedOut(true), 8000);
    return () => window.clearTimeout(timeout);
  }, [realtimeReady]);

  // 直接对 worldId / engineId / game 三个值做非空判断，而不是只看 realtimeReady 布尔别名：
  // TypeScript 不会沿布尔别名传递收窄，仅以 if (!realtimeReady) 早退时，下方 JSX 中的
  // worldId / engineId / game 仍被视为可能 undefined，传入 <PixiGame> / <PlayerDetails>
  // 的必选 props 会报 TS2322。运行时条件与 !!worldId && !!engineId && !!game 完全一致。
  if (worldId === undefined || engineId === undefined || game === undefined) {
    const hasConnectionFailure = connectionTimedOut || connectionState.connectionRetries > 0;
    return (
      <section id="realtime-town" className="town-realtime-status" aria-live="polite" aria-label="实时小镇连接状态">
        <span className="town-kicker">REALTIME TOWN · 实时互动</span>
        <h2>进入实时小镇</h2>
        <p>{hasConnectionFailure ? '实时小镇暂时无法连接，可能是实时服务或网络连接异常。' : '正在连接实时小镇，马上就可以与 NPC 互动。'}</p>
        {hasConnectionFailure && (
          <button type="button" onClick={reloadConvexConnection}>重新连接</button>
        )}
      </section>
    );
  }
  return (
    <>
      <section className="town-realtime-status" aria-label="实时互动入口">
        <span className="town-kicker">REALTIME TOWN · 实时小镇</span>
        <h2>与小镇居民聊一聊</h2>
        <p>从右侧选择一位居民；进入互动后，就能在地图里走近并发起交谈。</p>
      </section>
      {SHOW_DEBUG_UI && <DebugTimeManager timeManager={timeManager} width={200} height={100} />}
      <div
        id="realtime-town"
        tabIndex={-1}
        aria-label="实时小镇地图"
        className="realtime-town-game game-frame focus:outline-none focus:ring-4 focus:ring-amber-300/70"
      >
        {/* Game area */}
        <div className="realtime-town-map" ref={gameWrapperRef}>
          <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-24px)] flex-wrap items-start gap-2">
            <div className="pointer-events-none border border-amber-300/70 bg-emerald-950/90 px-3 py-2 text-sm font-bold text-amber-100 shadow-lg">
              实时小镇 · {game.world.agents.size} 位 NPC
              <span className="ml-2 font-normal text-white/80">拖动地图寻找，或从右侧居民列表选择
              </span>
            </div>
          </div>
          <div className="absolute right-3 top-3 z-10 flex gap-1">
            <button type="button" aria-label="放大地图" title="放大地图" className="pointer-events-auto border border-amber-300/70 bg-emerald-950/90 px-3 py-1.5 text-base font-bold text-amber-100 shadow-lg hover:bg-emerald-800" onClick={() => zoomMap(1.25)}>＋</button>
            <button type="button" aria-label="缩小地图" title="缩小地图" className="pointer-events-auto border border-amber-300/70 bg-emerald-950/90 px-3 py-1.5 text-base font-bold text-amber-100 shadow-lg hover:bg-emerald-800" onClick={() => zoomMap(0.8)}>－</button>
            <button type="button" aria-label="查看地图全貌" title="查看地图全貌" className="pointer-events-auto border border-amber-300/70 bg-emerald-950/90 px-3 py-1.5 text-sm font-bold text-amber-100 shadow-lg hover:bg-emerald-800" onClick={resetMapView}>全貌</button>
          </div>
          <div className="absolute inset-0">
            <div className="container">
              <Stage width={width} height={height} options={{ backgroundColor: 0x183d38 }}>
                {/* Re-propagate context because contexts are not shared between renderers.
https://github.com/michalochman/react-pixi-fiber/issues/145#issuecomment-531549215 */}
                <ConvexProvider client={convex}>
                  <PixiGame
                    game={game}
                    worldId={worldId}
                    engineId={engineId}
                    width={width}
                    height={height}
                    historicalTime={historicalTime}
                    setSelectedElement={setSelectedElement}
                    mapViewportRef={mapViewportRef}
                  />
                </ConvexProvider>
              </Stage>
            </div>
          </div>
        </div>
        {/* Right column area */}
        <div className="realtime-town-sidebar">
          <PlayerDetails
            worldId={worldId}
            engineId={engineId}
            game={game}
            playerId={selectedElement?.id}
            setSelectedElement={setSelectedElement}
          />
          <div className="realtime-town-actions" aria-label="实时互动操作">
            <p>进入后点击地图移动，再从上方居民列表选择 NPC。</p>
            <InteractButton inline />
          </div>
        </div>
      </div>
    </>
  );
}

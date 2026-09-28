import NpcServiceStatus from './NpcServiceStatus';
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

  const scrollViewRef = useRef<HTMLDivElement>(null);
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

  if (!realtimeReady) {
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
      <NpcServiceStatus />
      <section className="town-realtime-status" aria-label="实时互动入口">
        <span className="town-kicker">REALTIME TOWN · 实时小镇</span>
        <h2>与小镇居民聊一聊</h2>
        <p>先进入互动，再选择一位居民发起交谈。可以打个招呼，或聊聊你想了解的本草文化。</p>
        <InteractButton inline />
      </section>
      {SHOW_DEBUG_UI && <DebugTimeManager timeManager={timeManager} width={200} height={100} />}
      <div
        id="realtime-town"
        tabIndex={-1}
        aria-label="实时小镇地图"
        className="mx-auto w-full grid scroll-mt-6 grid-rows-[240px_1fr] lg:grid-rows-[1fr] lg:grid-cols-[1fr_auto] h-[600px] lg:h-[640px] max-w-[1400px] game-frame focus:outline-none focus:ring-4 focus:ring-amber-300/70"
      >
        {/* Game area */}
        <div className="relative overflow-hidden bg-brown-900" ref={gameWrapperRef}>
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
        <div
          className="flex flex-col overflow-y-auto shrink-0 px-4 py-6 sm:px-6 lg:w-96 xl:pr-6 border-t-8 sm:border-t-0 sm:border-l-8 border-brown-900  bg-brown-800 text-brown-100"
          ref={scrollViewRef}
        >
          <PlayerDetails
            worldId={worldId}
            engineId={engineId}
            game={game}
            playerId={selectedElement?.id}
            setSelectedElement={setSelectedElement}
            scrollViewRef={scrollViewRef}
          />
        </div>
      </div>
    </>
  );
}

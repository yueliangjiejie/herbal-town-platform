import Button from './Button';
import { toast } from 'react-toastify';
import interactImg from '../../../assets/interact.svg';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
// import { SignInButton } from '@clerk/clerk-react';
import { ConvexError } from 'convex/values';
import { Id } from '../../../convex/_generated/dataModel';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { waitForInput } from '../../hooks/sendInput';
import { useServerGame } from '../../hooks/serverGame';
import { reloadConvexConnection, useConvexConnectionState } from '../../hooks/useConvexConnectionState';
import {
  getHumanSession,
  HumanSession,
  updateHumanSessionCharacter,
  updateHumanSessionName,
} from '../../lib/humanSession';

export default function InteractButton({ inline = false }: { inline?: boolean }) {
  const [session, setSession] = useState(getHumanSession);
  const [pending, setPending] = useState(false);
  const [nameDialogOpen, setNameDialogOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCharacter, setDraftCharacter] = useState(session.character);
  const nameDialogRef = useRef<HTMLFormElement>(null);
  // const { isAuthenticated } = useConvexAuth();
  const worldStatus = useQuery(api.world.defaultWorldStatus);
  const worldId = worldStatus?.worldId;
  const game = useServerGame(worldId);
  const connectionState = useConvexConnectionState();
  const humanTokenIdentifier = useQuery(
    api.world.userStatus,
    worldId ? { worldId, tokenIdentifier: session.tokenIdentifier } : 'skip',
  );
  const userPlayerId =
    game && [...game.world.players.values()].find((p) => p.human === humanTokenIdentifier)?.id;
  const assignedCharacter =
    userPlayerId && game ? game.playerDescriptions.get(userPlayerId)?.character : undefined;
  const activeName = userPlayerId && game ? game.playerDescriptions.get(userPlayerId)?.name : session.name;
  const join = useMutation(api.world.joinWorld);
  const leave = useMutation(api.world.leaveWorld);
  const isPlaying = !!userPlayerId;
  const realtimeReady = !!worldId && game !== undefined;
  const [connectionTimedOut, setConnectionTimedOut] = useState(false);
  const realtimeConnectionFailed = connectionTimedOut || connectionState.connectionRetries > 0;

  useEffect(() => {
    if (realtimeReady) {
      setConnectionTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => setConnectionTimedOut(true), 8000);
    return () => window.clearTimeout(timer);
  }, [realtimeReady]);

  useEffect(() => {
    if (assignedCharacter && assignedCharacter !== session.character) {
      setSession(updateHumanSessionCharacter(assignedCharacter));
    }
  }, [assignedCharacter, session.character]);

  // 键盘可达性：Escape 关闭弹窗；Tab 在弹窗内循环（焦点陷阱），关闭后归还焦点
  useEffect(() => {
    if (!nameDialogOpen) return undefined;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setNameDialogOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = nameDialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, [href], select, textarea'))
        .filter((element) => !element.hasAttribute('disabled'));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [nameDialogOpen]);

  const convex = useConvex();
  const joinInput = useCallback(
    async (worldId: Id<'worlds'>, activeSession: HumanSession) => {
      let inputId;
      try {
        inputId = await join({
          worldId,
          tokenIdentifier: activeSession.tokenIdentifier,
          name: activeSession.name,
          character: activeSession.character,
        });
      } catch (e: any) {
        if (e instanceof ConvexError) {
          toast.error(e.data);
          throw e;
        }
        throw e;
      }
      await waitForInput(convex, inputId);
    },
    [convex, join],
  );

  const joinWithName = async () => {
    const name = draftName.trim();
    if (!name || name.length > 32) {
      toast.error('显示名称需为1至32个字符');
      return;
    }
    if (!worldId || game === undefined) {
      toast.info('实时世界正在连接，请稍候');
      return;
    }
    if (pending) return;
    setPending(true);
    setNameDialogOpen(false);
    try {
      updateHumanSessionCharacter(draftCharacter);
      const activeSession = updateHumanSessionName(name);
      setSession(activeSession);
      await joinInput(worldId, activeSession);
      toast.success(`已以“${activeSession.name}”加入小镇`);
      const realtimeTown = document.getElementById('realtime-town');
      realtimeTown?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      realtimeTown?.focus({ preventScroll: true });
      toast.info('三步上手：点击地图移动 → 点击 NPC → 发起交谈', {
        autoClose: 6000,
      });
    } catch (e: any) {
      toast.error(e instanceof ConvexError ? e.data : e.message ?? '互动操作失败');
    } finally {
      setPending(false);
    }
  };

  const joinOrLeaveGame = async () => {
    if (pending) return;
    if (!isPlaying) {
      // 隐私默认：预填匿名游客昵称，不自动带出医馆账号实名；用户可自行修改
      setDraftName(session.name);
      setDraftCharacter(session.character);
      setNameDialogOpen(true);
      return;
    }
    if (!worldId || game === undefined) {
      toast.info('实时世界正在连接，请稍候');
      return;
    }
    setPending(true);
    try {
      await leave({ worldId, tokenIdentifier: session.tokenIdentifier });
      toast.success('已离开小镇互动');
    } catch (e: any) {
      toast.error(e instanceof ConvexError ? e.data : e.message ?? '互动操作失败');
    } finally {
      setPending(false);
    }
  };
  // if (!isAuthenticated || game === undefined) {
  //   return (
  //     <SignInButton>
  //       <Button imgUrl={interactImg}>Interact</Button>
  //     </SignInButton>
  //   );
  // }
  return (
    <>
      {inline ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => void joinOrLeaveGame()}
          className="rounded border border-amber-300 bg-emerald-800 px-5 py-3 font-bold text-white disabled:opacity-50"
        >
          {pending ? '正在处理…' : isPlaying ? '退出实时互动' : '进入实时互动'}
        </button>
      ) : <Button
        plain
        imgUrl={interactImg}
        onClick={() => void joinOrLeaveGame()}
        title={isPlaying ? '离开当前小镇互动角色' : '进入实时小镇，与地图中的 NPC 交流'}
      >
        <span className="town-footer-label town-footer-label-wide">
          {pending ? '连接中…' : isPlaying ? `离开·${activeName}` : '实时互动'}
        </span>
        <span className="town-footer-label town-footer-label-compact">
          {pending ? '连接中' : isPlaying ? '离开' : '互动'}
        </span>
      </Button>}
      {nameDialogOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <form
            ref={nameDialogRef}
            className="w-full max-w-md border-4 border-brown-900 bg-amber-50 p-6 text-brown-900 shadow-[10px_10px_0_rgba(0,0,0,.45)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="town-name-title"
            onSubmit={(event) => {
              event.preventDefault();
              void joinWithName();
            }}
          >
            <h2 id="town-name-title" className="mb-2 text-2xl font-bold">进入实时小镇</h2>
            <p className="mb-4 text-sm">请设置其他游客和 NPC 能看到的名字（1至32个字符）。</p>
            {!realtimeReady && (
              <p className="mb-4 border-l-4 border-amber-500 bg-amber-100 px-3 py-2 text-sm">
                {realtimeConnectionFailed ? '实时世界连接失败，请重新连接后再进入。' : '实时世界正在连接，连接完成后即可确认进入。'}
              </p>
            )}
            <label className="mb-2 block font-bold" htmlFor="realtime-player-name">小镇名称</label>
            <input
              id="realtime-player-name"
              autoFocus
              maxLength={32}
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              className="w-full border-3 border-brown-900 bg-white px-3 py-2 text-lg outline-none focus:ring-4 focus:ring-amber-300"
            />
            <fieldset className="mt-4">
              <legend className="mb-2 font-bold">选择小镇形象</legend>
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 8 }, (_, index) => {
                  const character = `f${index + 1}`;
                  return (
                    <button
                      key={character}
                      type="button"
                      aria-label={`选择形象 ${index + 1}`}
                      aria-pressed={draftCharacter === character}
                      onClick={() => setDraftCharacter(character)}
                      className={`flex h-16 items-center justify-center border-3 bg-amber-100 ${draftCharacter === character ? 'border-emerald-800 ring-4 ring-amber-300' : 'border-brown-900'}`}
                    >
                      <span
                        aria-hidden="true"
                        className="block h-8 w-8 scale-150 bg-no-repeat [image-rendering:pixelated]"
                        style={{
                          backgroundImage: `url(${import.meta.env.BASE_URL}assets/chinese-town-characters.png)`,
                          backgroundPosition: `${-(index % 4) * 96}px ${-Math.floor(index / 4) * 128}px`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="border-3 border-brown-900 bg-white px-4 py-2 font-bold" onClick={() => setNameDialogOpen(false)}>取消</button>
              <button
                type="button"
                disabled={(!realtimeReady && !realtimeConnectionFailed) || pending}
                className="border-3 border-brown-900 bg-emerald-800 px-4 py-2 font-bold text-white disabled:cursor-wait disabled:opacity-50"
                onClick={() => {
                  if (realtimeConnectionFailed && !realtimeReady) {
                    reloadConvexConnection();
                    return;
                  }
                  void joinWithName();
                }}
              >
                {realtimeReady ? '确认进入' : realtimeConnectionFailed ? '重新连接' : '正在连接…'}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </>
  );
}

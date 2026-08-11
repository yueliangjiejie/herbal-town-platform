import Button from './Button';
import { toast } from 'react-toastify';
import interactImg from '../../../assets/interact.svg';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
// import { SignInButton } from '@clerk/clerk-react';
import { ConvexError } from 'convex/values';
import { Id } from '../../../convex/_generated/dataModel';
import { useCallback, useEffect, useState } from 'react';
import { waitForInput } from '../../hooks/sendInput';
import { useServerGame } from '../../hooks/serverGame';
import {
  getHumanSession,
  getPreferredHumanName,
  HumanSession,
  updateHumanSessionCharacter,
  updateHumanSessionName,
} from '../../lib/humanSession';

export default function InteractButton() {
  const [session, setSession] = useState(getHumanSession);
  const [pending, setPending] = useState(false);
  const [nameDialogOpen, setNameDialogOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  // const { isAuthenticated } = useConvexAuth();
  const worldStatus = useQuery(api.world.defaultWorldStatus);
  const worldId = worldStatus?.worldId;
  const game = useServerGame(worldId);
  const humanTokenIdentifier = useQuery(
    api.world.userStatus,
    worldId ? { worldId, tokenIdentifier: session.tokenIdentifier } : 'skip',
  );
  const userPlayerId =
    game && [...game.world.players.values()].find((p) => p.human === humanTokenIdentifier)?.id;
  const assignedCharacter =
    userPlayerId && game ? game.playerDescriptions.get(userPlayerId)?.character : undefined;
  const join = useMutation(api.world.joinWorld);
  const leave = useMutation(api.world.leaveWorld);
  const isPlaying = !!userPlayerId;

  useEffect(() => {
    if (assignedCharacter && assignedCharacter !== session.character) {
      setSession(updateHumanSessionCharacter(assignedCharacter));
    }
  }, [assignedCharacter, session.character]);

  const convex = useConvex();
  const joinInput = useCallback(
    async (worldId: Id<'worlds'>, activeSession: HumanSession) => {
      let inputId;
      try {
        inputId = await join({
          worldId,
          tokenIdentifier: activeSession.tokenIdentifier,
          name: activeSession.name,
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
    if (!worldId || game === undefined || pending) return;
    setPending(true);
    setNameDialogOpen(false);
    try {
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
    if (!worldId || game === undefined || pending) {
      if (!pending) toast.info('实时世界正在连接，请稍候');
      return;
    }
    if (!isPlaying) {
      setDraftName(getPreferredHumanName() ?? session.name);
      setNameDialogOpen(true);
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
      <Button
        imgUrl={interactImg}
        onClick={() => void joinOrLeaveGame()}
        title={isPlaying ? '离开当前小镇互动角色' : '进入实时小镇，与地图中的 NPC 交流'}
      >
        {pending ? '正在进入…' : isPlaying ? `离开小镇·${session.name}` : '进入实时小镇'}
      </Button>
      {nameDialogOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <form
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
            <label className="mb-2 block font-bold" htmlFor="realtime-player-name">小镇名称</label>
            <input
              id="realtime-player-name"
              autoFocus
              maxLength={32}
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              className="w-full border-3 border-brown-900 bg-white px-3 py-2 text-lg outline-none focus:ring-4 focus:ring-amber-300"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="border-3 border-brown-900 bg-white px-4 py-2 font-bold" onClick={() => setNameDialogOpen(false)}>取消</button>
              <button
                type="button"
                className="border-3 border-brown-900 bg-emerald-800 px-4 py-2 font-bold text-white"
                onClick={() => void joinWithName()}
              >
                确认进入
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

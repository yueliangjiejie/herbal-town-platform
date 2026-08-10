import Button from './Button';
import { toast } from 'react-toastify';
import interactImg from '../../../assets/interact.svg';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
// import { SignInButton } from '@clerk/clerk-react';
import { ConvexError } from 'convex/values';
import { Id } from '../../../convex/_generated/dataModel';
import { useCallback, useState } from 'react';
import { waitForInput } from '../../hooks/sendInput';
import { useServerGame } from '../../hooks/serverGame';
import { getHumanSession } from '../../lib/humanSession';

export default function InteractButton() {
  const [session] = useState(getHumanSession);
  const [pending, setPending] = useState(false);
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
  const join = useMutation(api.world.joinWorld);
  const leave = useMutation(api.world.leaveWorld);
  const isPlaying = !!userPlayerId;

  const convex = useConvex();
  const joinInput = useCallback(
    async (worldId: Id<'worlds'>) => {
      let inputId;
      try {
        inputId = await join({ worldId, ...session });
      } catch (e: any) {
        if (e instanceof ConvexError) {
          toast.error(e.data);
          throw e;
        }
        throw e;
      }
      await waitForInput(convex, inputId);
    },
    [convex, join, session],
  );

  const joinOrLeaveGame = async () => {
    if (!worldId || game === undefined || pending) {
      if (!pending) toast.info('实时世界正在连接，请稍候');
      return;
    }
    setPending(true);
    try {
      if (isPlaying) {
        await leave({ worldId, tokenIdentifier: session.tokenIdentifier });
        toast.success('已离开小镇互动');
      } else {
        await joinInput(worldId);
        toast.success(`已以“${session.name}”加入小镇`);
        const realtimeTown = document.getElementById('realtime-town');
        realtimeTown?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        realtimeTown?.focus({ preventScroll: true });
        toast.info('三步上手：点击地图移动 → 点击 NPC → 发起交谈', {
          autoClose: 6000,
        });
      }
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
    <Button
      imgUrl={interactImg}
      onClick={() => void joinOrLeaveGame()}
      title={isPlaying ? '离开当前小镇互动角色' : '进入实时小镇，与地图中的 NPC 交流'}
    >
      {pending ? '正在进入…' : isPlaying ? `离开小镇·${session.name}` : '进入实时小镇'}
    </Button>
  );
}

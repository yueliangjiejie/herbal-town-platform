import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import closeImg from '../../assets/close.svg';
import { SelectElement } from './Player';
import { Messages } from './Messages';
import { toastOnError } from '../toasts';
import { useSendInput } from '../hooks/sendInput';
import { getHumanSession } from '../lib/humanSession';
import type { Player } from '../../convex/aiTown/player';
import type { GameId } from '../../convex/aiTown/ids';
import { ServerGame } from '../hooks/serverGame';
import { toast } from 'react-toastify';
import { TownDestination } from '../lib/townDestinations';
import { useEffect, useRef, useState } from 'react';

function readableError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function PlayerDetails({
  worldId,
  engineId,
  game,
  playerId,
  setSelectedElement,
}: {
  worldId: Id<'worlds'>;
  engineId: Id<'engines'>;
  game: ServerGame;
  playerId?: GameId<'players'>;
  setSelectedElement: SelectElement;
}) {
  const humanTokenIdentifier = useQuery(api.world.userStatus, {
    worldId,
    tokenIdentifier: getHumanSession().tokenIdentifier,
  });

  const players = [...game.world.players.values()];
  const npcPlayers = [...game.world.agents.values()]
    .map((agent) => game.world.players.get(agent.playerId))
    .filter((player): player is Player => !!player);
  const humanPlayer = players.find((p) => p.human === humanTokenIdentifier);
  const humanConversation = humanPlayer ? game.world.playerConversation(humanPlayer) : undefined;
  // Always select the other player if we're in a conversation with them.
  if (humanPlayer && humanConversation) {
    const otherPlayerIds = [...humanConversation.participants.keys()].filter(
      (p) => p !== humanPlayer.id,
    );
    playerId = otherPlayerIds[0];
  }

  const player = playerId && game.world.players.get(playerId);
  const playerConversation = player && game.world.playerConversation(player);

  const previousConversation = useQuery(
    api.world.previousConversation,
    playerId ? { worldId, playerId } : 'skip',
  );

  const playerDescription = playerId && game.playerDescriptions.get(playerId);

  const startConversation = useSendInput(engineId, 'startConversation');
  const acceptInvite = useSendInput(engineId, 'acceptInvite');
  const rejectInvite = useSendInput(engineId, 'rejectInvite');
  const leaveConversation = useSendInput(engineId, 'leaveConversation');
  const moveTo = useSendInput(engineId, 'moveTo');
  const [endingConversation, setEndingConversation] = useState(false);
  const [navigatingTo, setNavigatingTo] = useState<string>();
  const detailsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!humanConversation) return;
    detailsRef.current?.parentElement?.scrollTo({ top: 0 });
  }, [humanConversation?.id]);

  if (!playerId) {
    return (
      <div className="p-4">
        <h2 className="text-center text-xl font-bold">小镇居民·{npcPlayers.length} 位 NPC</h2>
        <p className="mt-2 text-center text-sm text-brown-200">
          点击姓名查看资料，加入实时小镇后可发起交谈。
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-1">
          {npcPlayers.map((npc) => (
            <button
              key={npc.id}
              type="button"
              className="border border-amber-300/50 bg-brown-700 px-3 py-2 text-left text-amber-100 hover:bg-clay-700 focus:outline-none focus:ring-2 focus:ring-amber-300"
              onClick={() => setSelectedElement({ kind: 'player', id: npc.id })}
            >
              {game.playerDescriptions.get(npc.id)?.name ?? '未命名居民'}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!player) {
    return null;
  }
  const isMe = humanPlayer && player.id === humanPlayer.id;
  const playerConversationHasHuman =
    playerConversation &&
    [...playerConversation.participants.keys()].some(
      (participantId) => Boolean(game.world.players.get(participantId)?.human),
    );
  const canInvite =
    !isMe && humanPlayer && !humanConversation && (!playerConversation || !playerConversationHasHuman);
  const sameConversation =
    !isMe &&
    humanPlayer &&
    humanConversation &&
    playerConversation &&
    humanConversation.id === playerConversation.id;

  const humanStatus =
    humanPlayer && humanConversation && humanConversation.participants.get(humanPlayer.id)?.status;
  const playerStatus = playerConversation && playerConversation.participants.get(playerId)?.status;

  const haveInvite = sameConversation && humanStatus?.kind === 'invited';
  const waitingForAccept =
    sameConversation && playerConversation.participants.get(playerId)?.status.kind === 'invited';
  const waitingForNearby =
    sameConversation && playerStatus?.kind === 'walkingOver' && humanStatus?.kind === 'walkingOver';

  const inConversationWithMe =
    sameConversation &&
    playerStatus?.kind === 'participating' &&
    humanStatus?.kind === 'participating';

  const onStartConversation = async () => {
    if (!humanPlayer || !playerId) {
      return;
    }
    console.log(`Starting conversation`);
    try {
      await toastOnError(startConversation({ playerId: humanPlayer.id, invitee: playerId }));
    } catch {
      // The toast explains a concurrent invitation; keep the current conversation controls usable.
    }
  };
  const onAcceptInvite = async () => {
    if (!humanPlayer || !humanConversation || !playerId) {
      return;
    }
    await toastOnError(
      acceptInvite({
        playerId: humanPlayer.id,
        conversationId: humanConversation.id,
      }),
    );
  };
  const onRejectInvite = async () => {
    if (!humanPlayer || !humanConversation) {
      return;
    }
    await toastOnError(
      rejectInvite({
        playerId: humanPlayer.id,
        conversationId: humanConversation.id,
      }),
    );
  };
  const onLeaveConversation = async () => {
    if (!humanPlayer || !humanConversation || endingConversation) return;
    setEndingConversation(true);
    try {
      await leaveConversation({
        playerId: humanPlayer.id,
        conversationId: humanConversation.id,
      });
      setSelectedElement(undefined);
    } catch (error: unknown) {
      toast.error(readableError(error, '结束交谈失败，请重试'));
    } finally {
      setEndingConversation(false);
    }
  };
  const onNavigate = async (destination: TownDestination) => {
    if (!humanPlayer || !humanConversation || navigatingTo) return;
    setNavigatingTo(destination.id);
    try {
      await leaveConversation({
        playerId: humanPlayer.id,
        conversationId: humanConversation.id,
      });
      await moveTo({ playerId: humanPlayer.id, destination: destination.position });
      setSelectedElement(undefined);
      toast.info(`正在前往${destination.name}`);
    } catch (error: unknown) {
      toast.error(readableError(error, `暂时无法前往${destination.name}`));
    } finally {
      setNavigatingTo(undefined);
    }
  };
  // const pendingSuffix = (inputName: string) =>
  //   [...inflightInputs.values()].find((i) => i.name === inputName) ? ' opacity-50' : '';

  const pendingSuffix = (_s: string) => '';
  return (
    <div
      ref={detailsRef}
      className={`realtime-player-details${inConversationWithMe ? ' is-conversation-active' : ''}`}
    >
      <div className={`realtime-player-header flex gap-4${inConversationWithMe ? ' is-active' : ''}`}>
        <div className="box w-3/4 sm:w-full mr-auto">
          <h2 className="bg-brown-700 p-2 font-display text-2xl sm:text-4xl tracking-wider shadow-solid text-center">
            {playerDescription?.name}
          </h2>
        </div>
        {inConversationWithMe ? (
          <button
            type="button"
            aria-label="结束交谈"
            title="结束当前交谈"
            className="conversation-end-button text-white cursor-pointer pointer-events-auto disabled:cursor-wait disabled:opacity-60"
            onClick={() => void onLeaveConversation()}
            disabled={endingConversation || !!navigatingTo}
          >
            {endingConversation ? '结束中…' : navigatingTo ? '前往中…' : '结束'}
          </button>
        ) : (
          <button
            type="button"
            aria-label="返回居民列表"
            className="button text-white shadow-solid text-2xl cursor-pointer pointer-events-auto"
            onClick={() => setSelectedElement(undefined)}
          >
            <h2 className="h-full bg-clay-700">
              <img className="w-4 h-4 sm:w-5 sm:h-5" src={closeImg} />
            </h2>
          </button>
        )}
      </div>
      {!isMe && !sameConversation && playerConversationHasHuman && (
        <p role="status" className="mt-4 text-amber-100">这位居民正在与其他游客交谈，请返回居民列表选择其他居民。</p>
      )}
      {canInvite && (
        <a
          className={
            'mt-6 button text-white shadow-solid text-xl cursor-pointer pointer-events-auto' +
            pendingSuffix('startConversation')
          }
          onClick={() => void onStartConversation()}
        >
          <div className="h-full bg-clay-700 text-center">
            <span>发起交谈</span>
          </div>
        </a>
      )}
      {waitingForAccept && (
        <a className="conversation-wait-status mt-6 button text-white shadow-solid text-xl cursor-pointer pointer-events-auto opacity-50">
          <div className="h-full bg-clay-700 text-center">
            <span>等待对方接受…</span>
          </div>
        </a>
      )}
      {waitingForNearby && (
        <a className="conversation-wait-status mt-6 button text-white shadow-solid text-xl cursor-pointer pointer-events-auto opacity-50">
          <div className="h-full bg-clay-700 text-center">
            <span>NPC 正在向你走来，靠近后自动开始交谈…</span>
          </div>
        </a>
      )}
      {(waitingForAccept || waitingForNearby) && (
        <button type="button" className="conversation-cancel-button mt-3 rounded border border-amber-300 px-3 py-2" onClick={() => void onLeaveConversation()}>
          取消等待
        </button>
      )}
      {haveInvite && (
        <>
          <a
            className={
              'mt-6 button text-white shadow-solid text-xl cursor-pointer pointer-events-auto' +
              pendingSuffix('acceptInvite')
            }
            onClick={() => void onAcceptInvite()}
          >
            <div className="h-full bg-clay-700 text-center">
              <span>接受</span>
            </div>
          </a>
          <a
            className={
              'mt-6 button text-white shadow-solid text-xl cursor-pointer pointer-events-auto' +
              pendingSuffix('rejectInvite')
            }
            onClick={() => void onRejectInvite()}
          >
            <div className="h-full bg-clay-700 text-center">
              <span>拒绝</span>
            </div>
          </a>
        </>
      )}
      {!playerConversation && player.activity && player.activity.until > Date.now() && (
        <div className="box flex-grow mt-6">
          <h2 className="bg-brown-700 text-base sm:text-lg text-center">
            {player.activity.description}
          </h2>
        </div>
      )}
      {inConversationWithMe ? (
        <p className="conversation-presence" role="status">
          你们已经走到彼此面前，正在实时交谈。
        </p>
      ) : (
        <div className="desc my-6">
          <p className="leading-tight -m-4 bg-brown-700 text-base sm:text-sm">
            {!isMe && playerDescription?.description}
            {isMe && <i>这是你的实时角色。</i>}
          </p>
        </div>
      )}
      {!isMe && inConversationWithMe && playerConversation && (
        <Messages
          worldId={worldId}
          engineId={engineId}
          inConversationWithMe={inConversationWithMe ?? false}
          conversation={{ kind: 'active', doc: playerConversation }}
          humanPlayer={humanPlayer}
          onNavigate={onNavigate}
        />
      )}
      {!playerConversation && previousConversation && (
        <>
          <div className="box flex-grow">
            <h2 className="bg-brown-700 text-lg text-center">上次交谈</h2>
          </div>
          <Messages
            worldId={worldId}
            engineId={engineId}
            inConversationWithMe={false}
            conversation={{ kind: 'archived', doc: previousConversation }}
            humanPlayer={humanPlayer}
          />
        </>
      )}
    </div>
  );
}

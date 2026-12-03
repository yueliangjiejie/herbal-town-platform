import clsx from 'clsx';
import type { Doc, Id } from '../../convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { MessageInput } from './MessageInput';
import type { Player } from '../../convex/aiTown/player';
import type { Conversation } from '../../convex/aiTown/conversation';
import { useEffect, useMemo, useRef } from 'react';
import { mentionedTownDestinations, TownDestination } from '../lib/townDestinations';
import { FUN_RESULT_EVENT, trackPlausibleEvent } from './Analytics';

export function Messages({
  worldId,
  engineId,
  conversation,
  inConversationWithMe,
  humanPlayer,
  onNavigate,
}: {
  worldId: Id<'worlds'>;
  engineId: Id<'engines'>;
  conversation:
    | { kind: 'active'; doc: Conversation }
    | { kind: 'archived'; doc: Doc<'archivedConversations'> };
  inConversationWithMe: boolean;
  humanPlayer?: Player;
  onNavigate?: (destination: TownDestination) => Promise<void>;
}) {
  const humanPlayerId = humanPlayer?.id;
  const descriptions = useQuery(api.world.gameDescriptions, { worldId });
  const messages = useQuery(api.messages.listMessages, {
    worldId,
    conversationId: conversation.doc.id,
  });
  let currentlyTyping = conversation.kind === 'active' ? conversation.doc.isTyping : undefined;
  if (messages !== undefined && currentlyTyping) {
    if (messages.find((m) => m.messageUuid === currentlyTyping!.messageUuid)) {
      currentlyTyping = undefined;
    }
  }
  const currentlyTypingName =
    currentlyTyping &&
    descriptions?.playerDescriptions.find((p) => p.playerId === currentlyTyping?.playerId)?.name;

  const messageNodes = (messages ?? []).map((m) => {
    const node = (
      <article key={`text-${m._id}`} className="conversation-message">
        <div className="flex gap-4">
          <span className="uppercase flex-grow">{m.authorName}</span>
          <time dateTime={m._creationTime.toString()}>
            {new Date(m._creationTime).toLocaleString()}
          </time>
        </div>
        <div className={clsx('bubble', m.author === humanPlayerId && 'bubble-mine')}>
          <p className="bg-white -mx-3 -my-1">{m.text}</p>
        </div>
      </article>
    );
    return { node, time: m._creationTime };
  });
  messageNodes.sort((a, b) => a.time - b.time);
  const feedRef = useRef<HTMLDivElement>(null);
  const destinations = useMemo(
    () => mentionedTownDestinations((messages ?? []).map((message) => message.text)),
    [messages],
  );

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
  }, [messageNodes.length, currentlyTyping?.messageUuid]);

  // 「拿到结果」只在用户真正收到一条 NPC/系统回复时上报一次：
  // 切换/挂载时已存在的消息记为历史基线；去重集合保证同一条回复不会重复计数；
  // 空文本、以及流式失败没有落库消息的路径都不会触发。
  const seenReplyIds = useRef<Set<string>>(new Set());
  const replyBaselineConversationId = useRef<string | null>(null);
  useEffect(() => {
    if (messages === undefined) return;
    const conversationId = conversation.doc.id;
    if (replyBaselineConversationId.current !== conversationId) {
      seenReplyIds.current = new Set(messages.map((m) => m._id));
      replyBaselineConversationId.current = conversationId;
      return;
    }
    if (!humanPlayerId) return;
    for (const message of messages) {
      if (seenReplyIds.current.has(message._id)) continue;
      seenReplyIds.current.add(message._id);
      if (message.author === humanPlayerId) continue;
      if (!message.text || !message.text.trim()) continue;
      trackPlausibleEvent(FUN_RESULT_EVENT);
    }
  }, [messages, humanPlayerId, conversation.doc.id]);

  if (messages === undefined) return null;
  if (messages.length === 0 && !inConversationWithMe) return null;

  return (
    <section className="conversation-stream text-base sm:text-sm" aria-label="实时对话">
      <div className="conversation-stream-toolbar">
        <strong>{conversation.kind === 'active' ? '当前交谈' : '上次交谈'}</strong>
        <span aria-live="polite">{messageNodes.length === 0 ? '尚无消息' : `${messageNodes.length} 条消息`}</span>
      </div>
      <div
        ref={feedRef}
        className="conversation-stream-log bg-brown-200 text-black"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {messageNodes.length ? messageNodes.map(({ node }) => node) : <p className="conversation-empty">交谈已开始，可以发送第一条消息。</p>}
        {currentlyTyping && currentlyTyping.playerId !== humanPlayerId && (
          <div key="typing" className="conversation-typing">
            <div className="flex gap-4">
              <span className="uppercase flex-grow">{currentlyTypingName}</span>
              <time dateTime={currentlyTyping.since.toString()}>
                {new Date(currentlyTyping.since).toLocaleString()}
              </time>
            </div>
            <div className={clsx('bubble')}>
              <p className="bg-white -mx-3 -my-1">
                <i>正在输入…</i>
              </p>
            </div>
          </div>
        )}
        {destinations.length > 0 && onNavigate && conversation.kind === 'active' && (
          <div className="conversation-destinations" aria-label="对话提到的场景">
            <span>对话提到了：</span>
            {destinations.map((destination) => (
              <button key={destination.id} type="button" onClick={() => void onNavigate(destination)}>
                结束交谈并前往{destination.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {humanPlayer && inConversationWithMe && conversation.kind === 'active' && (
        <div className="conversation-composer">
          <MessageInput
            worldId={worldId}
            engineId={engineId}
            conversation={conversation.doc}
            humanPlayer={humanPlayer}
          />
        </div>
      )}
    </section>
  );
}

import clsx from 'clsx';
import type { Doc, Id } from '../../convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { MessageInput } from './MessageInput';
import type { Player } from '../../convex/aiTown/player';
import type { Conversation } from '../../convex/aiTown/conversation';
import { useEffect, useRef, useState } from 'react';

export function Messages({
  worldId,
  engineId,
  conversation,
  inConversationWithMe,
  humanPlayer,
}: {
  worldId: Id<'worlds'>;
  engineId: Id<'engines'>;
  conversation:
    | { kind: 'active'; doc: Conversation }
    | { kind: 'archived'; doc: Doc<'archivedConversations'> };
  inConversationWithMe: boolean;
  humanPlayer?: Player;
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
  const [activeIndex, setActiveIndex] = useState(0);
  const previousMessageCount = useRef(0);

  useEffect(() => {
    if (messageNodes.length > previousMessageCount.current) {
      setActiveIndex(Math.max(0, messageNodes.length - 1));
    } else {
      setActiveIndex((current) => Math.min(current, Math.max(0, messageNodes.length - 1)));
    }
    previousMessageCount.current = messageNodes.length;
  }, [messageNodes.length]);

  if (messages === undefined) return null;
  if (messages.length === 0 && !inConversationWithMe) return null;

  const activeMessage = messageNodes[activeIndex]?.node;
  return (
    <section className="conversation-carousel text-base sm:text-sm" aria-label="对话消息轮播">
      <div className="conversation-carousel-toolbar">
        <strong>{conversation.kind === 'active' ? '当前交谈' : '上次交谈'}</strong>
        <span aria-live="polite">{messageNodes.length === 0 ? '尚无消息' : `${activeIndex + 1} / ${messageNodes.length}`}</span>
        <div>
          <button type="button" aria-label="查看上一条消息" disabled={activeIndex === 0} onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}>‹</button>
          <button type="button" aria-label="查看下一条消息" disabled={activeIndex >= messageNodes.length - 1} onClick={() => setActiveIndex((index) => Math.min(messageNodes.length - 1, index + 1))}>›</button>
        </div>
      </div>
      <div className="conversation-carousel-slide bg-brown-200 text-black" aria-live="polite">
        {activeMessage ?? <p className="conversation-empty">交谈已开始，可以发送第一条消息。</p>}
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

import clsx from 'clsx';
import { useMutation, useQuery } from 'convex/react';
import { KeyboardEvent, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { useSendInput } from '../hooks/sendInput';
import type { Player } from '../../convex/aiTown/player';
import type { Conversation } from '../../convex/aiTown/conversation';
import { trackUse } from '../lib/funnelEvents';

export function MessageInput({
  worldId,
  engineId,
  humanPlayer,
  conversation,
}: {
  worldId: Id<'worlds'>;
  engineId: Id<'engines'>;
  humanPlayer: Player;
  conversation: Conversation;
}) {
  const descriptions = useQuery(api.world.gameDescriptions, { worldId });
  const humanName = descriptions?.playerDescriptions.find((p) => p.playerId === humanPlayer.id)
    ?.name;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [error, setError] = useState('');
  const inflightUuid = useRef<string | undefined>();
  const writeMessage = useMutation(api.messages.writeMessage);
  const startTyping = useSendInput(engineId, 'startTyping');
  const currentlyTyping = conversation.isTyping;

  const onKeyDown = async (e: KeyboardEvent) => {
    e.stopPropagation();

    // Set the typing indicator if we're not submitting.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key !== 'Enter' || e.shiftKey) {
      if (currentlyTyping || inflightUuid.current !== undefined) {
        return;
      }
      inflightUuid.current = crypto.randomUUID();
      try {
        // Don't show a toast on error.
        await startTyping({
          playerId: humanPlayer.id,
          conversationId: conversation.id,
          messageUuid: inflightUuid.current,
        });
      } catch {
        // A typing-indicator failure must not prevent sending the message.
      } finally {
        inflightUuid.current = undefined;
      }
      return;
    }

    // Send the current message.
    e.preventDefault();
    await sendMessage();
  };

  const sendMessage = async () => {
    if (!text.trim() || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError('');
    let messageUuid = inflightUuid.current;
    if (currentlyTyping && currentlyTyping.playerId === humanPlayer.id) {
      messageUuid = currentlyTyping.messageUuid;
    }
    messageUuid = messageUuid || crypto.randomUUID();
    try {
      await writeMessage({
        worldId,
        playerId: humanPlayer.id,
        conversationId: conversation.id,
        text: text.trim(),
        messageUuid,
      });
      setText('');
      // 用了工具：第一条消息成功写入会话，说明访客真的用上了小镇。
      trackUse({ action: 'send-message', conversationId: conversation.id });
    } catch {
      setError('消息未发送成功，内容已保留，请重试。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };
  return (
    <div className="conversation-input leading-tight">
      <div className="flex gap-4">
        <span className="uppercase flex-grow">{humanName}</span>
      </div>
      <div className={clsx('bubble', 'bubble-mine')}>
        <textarea
          className="w-full resize-none rounded border border-emerald-800 bg-white p-2 text-base text-slate-900"
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={sending}
          maxLength={500}
          rows={2}
          aria-label="输入交谈内容"
          placeholder="输入想聊的内容…"
          onKeyDown={(e) => void onKeyDown(e)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="hidden text-xs sm:block sm:mr-auto">回车发送 · Shift + 回车换行</span>
        <button type="button" onClick={() => void sendMessage()} disabled={sending || !text.trim()} className="shrink-0 whitespace-nowrap rounded bg-emerald-800 px-4 py-2 font-bold text-white disabled:opacity-50">
          {sending ? '发送中…' : '发送'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
    </div>
  );
}

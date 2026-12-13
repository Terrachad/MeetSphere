'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ChatMessage } from '@/features/call/useCallRoom';
import { CHAT_MAX } from '@/features/call/signals';
import { ArrowRightIcon } from '@/components/icons';
import { isSurfaceLink } from '@/lib/board-links';
import styles from './ChatPanel.module.css';

const LINK = /(https?:\/\/[^\s<>"]+)/g;
// A link at the end of a sentence keeps its full stop out of the address.
const TRAILING = /[.,!?;:)\]]+$/;

type BoardOffer = { origin: string; open: (link: string) => void };

/**
 * The text with its web addresses made into links that open in a new tab. Everything else stays text. A link
 * to a page or board in xDocs can be opened in the call's big frame, for everyone.
 */
function Linked({ text, board }: { text: string; board: BoardOffer | null }) {
  return text.split(LINK).map((part, index) => {
    if (index % 2 === 0) return part;
    const href = part.replace(TRAILING, '');
    return (
      <span key={index}>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {href}
        </a>
        {part.slice(href.length)}
        {board && isSurfaceLink(href, board.origin) && (
          <button type="button" className={styles.openBoard} onClick={() => board.open(href)}>
            Open for everyone
          </button>
        )}
      </span>
    );
  });
}

const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

type ChatPanelProps = {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onClose: () => void;
  /** Set when an xDocs link in the chat can be opened in the big frame for everyone. */
  board?: BoardOffer | null;
};

/**
 * The call's chat, drawn at the top of the page like the reaction tray, so your own camera frame never
 * covers it. Messages last only as long as the call.
 */
export function ChatPanel({ messages, onSend, onClose, board = null }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => field.current?.focus(), []);

  // New messages scroll into view, unless you have scrolled up to read.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
    if (nearBottom || messages.at(-1)?.from === null) element.scrollTop = element.scrollHeight;
  }, [messages]);

  const send = () => {
    if (!draft.trim()) return;
    onSend(draft);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return createPortal(
    <aside
      className={styles.panel}
      aria-label="Chat"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className={styles.head}>
        <h2>Chat</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </header>
      {messages.length === 0 ? (
        <p className={styles.empty}>Messages here are seen by everyone in the call, and go when it ends.</p>
      ) : (
        <ol ref={list} className={styles.list} aria-live="polite">
          {messages.map((message) => (
            <li key={message.id} data-mine={message.from === null}>
              <p className={styles.meta}>
                <b>{message.name}</b>
                <time>{clock(message.at)}</time>
              </p>
              <p className={styles.text}>
                <Linked text={message.text} board={board} />
              </p>
            </li>
          ))}
        </ol>
      )}
      <form
        className={styles.compose}
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <textarea
          ref={field}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={CHAT_MAX}
          rows={1}
          placeholder="Message everyone"
          aria-label="Message everyone"
        />
        <button type="submit" aria-label="Send" disabled={!draft.trim()}>
          <ArrowRightIcon />
        </button>
      </form>
    </aside>,
    document.body,
  );
}

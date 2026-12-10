'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ChatMessage } from '@/features/call/useCallRoom';
import { CHAT_MAX } from '@/features/call/signals';
import styles from './ChatPanel.module.css';

const LINK = /(https?:\/\/[^\s<>"]+)/g;
// A link at the end of a sentence keeps its full stop out of the address.
const TRAILING = /[.,!?;:)\]]+$/;

/** The text with its web addresses made into links that open in a new tab. Everything else stays text. */
function Linked({ text }: { text: string }) {
  return text.split(LINK).map((part, index) => {
    if (index % 2 === 0) return part;
    const href = part.replace(TRAILING, '');
    return (
      <span key={index}>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {href}
        </a>
        {part.slice(href.length)}
      </span>
    );
  });
}

const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

type ChatPanelProps = { messages: ChatMessage[]; onSend: (text: string) => void; onClose: () => void };

/**
 * The call's chat, drawn at the top of the page like the reaction tray, so your own camera frame never
 * covers it. Messages last only as long as the call.
 */
export function ChatPanel({ messages, onSend, onClose }: ChatPanelProps) {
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
                <Linked text={message.text} />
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
          rows={2}
          placeholder="Message everyone"
          aria-label="Message everyone"
        />
        <button type="submit" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </aside>,
    document.body,
  );
}

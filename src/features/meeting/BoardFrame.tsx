'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Rect } from '@/features/call/tile-layout';
import { getBoardPass, noteBoardOpened } from '@/server/meeting-actions';
import { useFullScreenOf } from './useFullScreen';
import styles from './BoardFrame.module.css';

/** How often everyone's voice level goes to the board, for the bars on their pointers. */
const VOICES_EVERY_MS = 100;

type BoardFrameProps = {
  rect: Rect;
  /** xDocs' address. */
  origin: string;
  code: string;
  label: string;
  /** You are the one opening it: the meeting's own board, yours in xDocs, or the link you pasted. */
  opening: boolean;
  link: string | null;
  /** xDocs has the board open in this frame. */
  onOpen: () => void;
  /** Everyone's voice level now, by their id in the call; yours included once your id is known. */
  levels: (you: string | null) => Record<string, number>;
  /** Who else is speaking, held through pauses as the big frame holds them, by id in the call; null for nobody. */
  speaker: string | null;
};

/**
 * The meeting's board from xDocs, in the big frame. The frame asks for a pass when it is ready, and gets it
 * by message, only from and to xDocs' own address; nothing secret goes in the frame's address.
 */
export function BoardFrame({ rect, origin, code, label, opening, link, onOpen, levels, speaker }: BoardFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLElement>(null);
  const full = useFullScreenOf(box);
  const you = useRef<string | null>(null);
  const latest = useRef({ opening, link, onOpen, levels, speaker });
  useEffect(() => {
    latest.current = { opening, link, onOpen, levels, speaker };
  });
  // The board can follow whoever is speaking: it hears of each change, and of the speaker at once with its pass.
  const passed = useRef(false);
  const tellSpeaker = useCallback(
    (to: Window | null | undefined) => to?.postMessage({ type: 'meetsphere:speaker', identity: latest.current.speaker }, origin),
    [origin],
  );
  useEffect(() => {
    if (passed.current) tellSpeaker(frame.current?.contentWindow);
  }, [speaker, tellSpeaker]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (event.origin !== origin || !target || event.source !== target) return;
      const type = (event.data as { type?: unknown })?.type;
      if (type === 'xdocs:ready') {
        void getBoardPass(code, latest.current.opening).then((result) => {
          if (!('pass' in result)) return;
          you.current = result.identity;
          const link = latest.current.opening ? latest.current.link : null;
          target.postMessage({ type: 'meetsphere:pass', pass: result.pass, identity: result.identity, link }, origin);
          passed.current = true;
          tellSpeaker(target);
        });
      } else if (type === 'xdocs:board-open') {
        latest.current.onOpen();
        // Open on your pass, so xDocs lets you back in: Home links to it among your earlier meetings, for good or,
        // when xDocs gives a time, until then.
        const until = (event.data as { until?: unknown }).until;
        if (passed.current) void noteBoardOpened(code, typeof until === 'string' ? until : null).catch(() => undefined);
      }
    };
    window.addEventListener('message', onMessage);
    const voices = window.setInterval(() => {
      frame.current?.contentWindow?.postMessage({ type: 'meetsphere:voices', levels: latest.current.levels(you.current) }, origin);
    }, VOICES_EVERY_MS);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(voices);
    };
  }, [origin, code, tellSpeaker]);

  return (
    // Whose board it is and its full screen sit in a line above it, never on it: every corner of the frame
    // is xDocs' to use.
    <figure ref={box} className={styles.board} style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      <figcaption className={styles.head}>
        <span className={styles.label}>{label}</span>
        {full.supported && (
          <button type="button" className={styles.full} aria-pressed={full.on} onClick={full.toggle}>
            {full.on ? 'Exit full screen' : 'Full screen'}
          </button>
        )}
      </figcaption>
      <div className={styles.surface}>
        <iframe
          ref={frame}
          className={styles.frame}
          src={`${origin}/call-board`}
          title={label}
          allow="clipboard-read; clipboard-write; fullscreen"
        />
      </div>
    </figure>
  );
}

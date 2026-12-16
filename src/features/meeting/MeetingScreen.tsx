'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCall } from '@/features/call/CallProvider';
import type { GuestStep } from '@/lib/guests';
import { Lobby } from './Lobby';
import { MeetingOver, type Over } from './MeetingOver';
import { Room, type MeetingRules } from './Room';
import styles from './MeetingScreen.module.css';

type MeetingScreenProps = {
  code: string;
  title: [string, string];
  /** What the lobby asks for first: an account made with a name, only a name, or nothing. */
  guest: GuestStep;
  isHost: boolean;
  rules: MeetingRules;
  /** xDocs' address, when a board can be opened in the call. */
  board: string | null;
  /** A board to open for everyone once you join, when the call was started from it. */
  startBoard: string | null;
};

export function MeetingScreen({ code, title, guest, isHost, rules, board, startBoard }: MeetingScreenProps) {
  const asGuest = guest !== null;
  const { phase, meeting, open, join, leave, media } = useCall();
  const [over, setOver] = useState<Over | null>(null);

  // Arriving straight from a link opens the camera here. Once per visit, so leaving does not reopen it.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (openedFor.current === code) return;
    openedFor.current = code;
    void open({ code, title });
  }, [code, title, open]);

  // One listener for the whole visit, reading what is current: a key pressed the moment the lobby
  // appears still counts, instead of falling between one listener and the next.
  const current = useRef({ phase, join, leave, media, asGuest });
  useLayoutEffect(() => {
    current.current = { phase, join, leave, media, asGuest };
  });
  // Listening from before the lobby is painted, so no key pressed once it shows can come too early.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { phase, join, leave, media, asGuest } = current.current;
      const typing = event.target instanceof HTMLInputElement;
      // A guest's Enter belongs to the name field, which joins once a name is there.
      if (event.key === 'Enter' && phase === 'lobby' && !typing && !asGuest) {
        event.preventDefault();
        void join();
      } else if (event.key === 'Escape' && phase === 'lobby') {
        void leave();
      } else if (event.ctrlKey && event.key.toLowerCase() === 'd' && phase !== 'idle') {
        event.preventDefault();
        media.setMic(!media.micOn);
      } else if (event.ctrlKey && event.key.toLowerCase() === 'e' && phase !== 'idle') {
        event.preventDefault();
        media.setCam(!media.camOn);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (over && phase === 'idle') return <MeetingOver over={over} />;
  if (phase === 'opening' && !meeting) return null;
  if (phase === 'opening') {
    return <p className={styles.waiting}>Allow your camera and microphone to continue.</p>;
  }
  if (phase === 'lobby') return <Lobby code={code} guest={guest} />;
  if (phase === 'joining' || phase === 'room' || phase === 'leaving') return <Room code={code} isHost={isHost} rules={rules} board={board} startBoard={startBoard} onOver={setOver} />;
  return null;
}

'use client';

import { useEffect, useRef } from 'react';
import { useCall } from '@/features/call/CallProvider';
import { Lobby } from './Lobby';
import { Room } from './Room';
import styles from './MeetingScreen.module.css';

export function MeetingScreen({ code, title }: { code: string; title: [string, string] }) {
  const { phase, meeting, open, join, leave, media } = useCall();

  // Arriving straight from a link opens the camera here. Once per visit, so leaving does not reopen it.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (openedFor.current === code) return;
    openedFor.current = code;
    void open({ code, title });
  }, [code, title, open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === 'Enter' && phase === 'lobby' && !typing) {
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
  }, [phase, join, leave, media]);

  if (phase === 'opening' && !meeting) return null;
  if (phase === 'opening') {
    return <p className={styles.waiting}>Allow your camera and microphone to continue.</p>;
  }
  if (phase === 'lobby') return <Lobby />;
  if (phase === 'joining' || phase === 'room' || phase === 'leaving') return <Room />;
  return null;
}

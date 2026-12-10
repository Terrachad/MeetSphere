'use client';

import { createPortal } from 'react-dom';
import { useMounted } from '@/components/useMounted';
import type { Rect } from '@/features/call/tile-layout';
import type { ShownReaction } from '@/features/call/useCallRoom';
import styles from './RoomOverlay.module.css';

export type OverlaySeat = { rect: Rect; cameraOn: boolean };

/** Where a reaction starts: just above the name, which sits low on a picture and centred without one. */
function launchPoint({ rect, cameraOn }: OverlaySeat, key: number) {
  const jitter = ((key * 37) % 37) - 18; // a burst of reactions spreads a little instead of stacking
  const x = cameraOn ? rect.x + 24 + jitter : rect.x + rect.width / 2 - 22 + jitter;
  const y = cameraOn ? rect.y + rect.height - 112 : rect.y + rect.height / 2 - 96;
  return { x, y: Math.max(rect.y + 8, y) };
}

type RoomOverlayProps = {
  origin: { x: number; y: number };
  reactions: ShownReaction[];
  /** The seat of whoever sent a reaction: an id, or null for you. */
  seatOf: (from: string | null) => OverlaySeat | null;
  yourHandRaised: boolean;
  /** Your place among raised hands, when more than one is up. */
  yourHandPlace?: number;
};

/**
 * Drawn above every tile, including your own camera frame, which sits over the room: reactions rising
 * from whoever sent them, and your raised hand. It only shows; nothing here takes a click.
 */
export function RoomOverlay({ origin, reactions, seatOf, yourHandRaised, yourHandPlace }: RoomOverlayProps) {
  const mounted = useMounted();
  if (!mounted) return null;
  const yours = seatOf(null);
  return createPortal(
    <div className={styles.overlay} style={{ left: origin.x, top: origin.y }} aria-hidden="true">
      {reactions.map(({ key, from, reaction }) => {
        const seat = seatOf(from);
        if (!seat) return null;
        const { x, y } = launchPoint(seat, key);
        return (
          <span key={key} className={styles.reaction} style={{ left: x, top: y }} data-reaction-from={from ?? 'you'}>
            {reaction}
          </span>
        );
      })}
      {yourHandRaised && yours && (
        <span className={styles.hand} style={{ left: yours.rect.x + yours.rect.width - 18, top: yours.rect.y + 14 }}>
          Hand raised{yourHandPlace ? ` · ${yourHandPlace}` : ''}
        </span>
      )}
    </div>,
    document.body,
  );
}

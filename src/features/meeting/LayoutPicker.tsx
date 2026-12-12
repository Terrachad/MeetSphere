'use client';

import type { ReactNode } from 'react';
import type { Layout, SelfView } from '@/features/call/room-layout';
import type { RoomLayoutChoice } from './useRoomLayout';
import styles from './LayoutPicker.module.css';

/** Each layout drawn small, as the room would look in it. */
const DRAWN: Record<Layout, ReactNode> = {
  auto: (
    <>
      <rect x="1" y="1" width="42" height="16" rx="1.5" />
      <rect x="1" y="20" width="13" height="7" rx="1.5" />
      <rect x="15.5" y="20" width="13" height="7" rx="1.5" />
      <rect x="30" y="20" width="13" height="7" rx="1.5" />
    </>
  ),
  tiles: (
    <>
      <rect x="1" y="1" width="20" height="12" rx="1.5" />
      <rect x="23" y="1" width="20" height="12" rx="1.5" />
      <rect x="1" y="15" width="20" height="12" rx="1.5" />
      <rect x="23" y="15" width="20" height="12" rx="1.5" />
    </>
  ),
  speaker: (
    <>
      <rect x="1" y="1" width="30" height="26" rx="1.5" />
      <rect x="33" y="1" width="10" height="8" rx="1.5" />
      <rect x="33" y="10" width="10" height="8" rx="1.5" />
      <rect x="33" y="19" width="10" height="8" rx="1.5" />
    </>
  ),
  spotlight: (
    <>
      <rect x="1" y="1" width="42" height="26" rx="1.5" />
      <rect x="31" y="18" width="9" height="6" rx="1" />
    </>
  ),
};

const NAMES: Record<Layout, string> = { auto: 'Auto', tiles: 'Tiles', speaker: 'Speaker', spotlight: 'Spotlight' };

const SAYS: Record<Layout, string> = {
  auto: 'A shared screen, a board or whoever you pin gets the big frame.',
  tiles: 'Everyone the same size. Only a screen or a board gets bigger.',
  speaker: 'Whoever is talking gets the big frame.',
  spotlight: 'Only the big frame. Everyone is still heard.',
};

const SELF: { value: SelfView; name: string }[] = [
  { value: 'auto', name: 'As fits' },
  { value: 'grid', name: 'With everyone' },
  { value: 'float', name: 'Floating' },
];

type LayoutPickerProps = { choice: RoomLayoutChoice; onChoose: (change: Partial<RoomLayoutChoice>) => void };

/** How the room is laid out: the arrangement, where your own tile goes, and who gets a tile. */
export function LayoutPicker({ choice, onChoose }: LayoutPickerProps) {
  return (
    <div className={styles.picker}>
      <p className={styles.heading} id="layout-heading">
        Layout
      </p>
      <div className={styles.layouts} role="radiogroup" aria-labelledby="layout-heading">
        {(Object.keys(NAMES) as Layout[]).map((layout) => (
          <button
            key={layout}
            type="button"
            role="radio"
            aria-checked={choice.layout === layout}
            title={SAYS[layout]}
            className={styles.layout}
            onClick={() => onChoose({ layout })}
          >
            <svg viewBox="0 0 44 28" width="44" height="28" aria-hidden="true">
              {DRAWN[layout]}
            </svg>
            {NAMES[layout]}
          </button>
        ))}
      </div>
      <p className={styles.says} aria-live="polite">
        {SAYS[choice.layout]}
      </p>
      <p className={styles.heading} id="self-heading">
        Your tile
      </p>
      <div className={styles.segments} role="radiogroup" aria-labelledby="self-heading">
        {SELF.map(({ value, name }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={choice.self === value}
            className={styles.segment}
            onClick={() => onChoose({ self: value })}
          >
            {name}
          </button>
        ))}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={choice.camerasOnly}
        className={styles.switch}
        onClick={() => onChoose({ camerasOnly: !choice.camerasOnly })}
      >
        Only people with cameras on <span>{choice.camerasOnly ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

'use client';

import { useCallback, useState } from 'react';
import { LAYOUTS, type Corner, type Layout, type SelfView } from '@/features/call/room-layout';

const KEY = 'meetsphere:layout';
const CORNERS: Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const SELF_VIEWS: SelfView[] = ['auto', 'grid', 'float'];

export type RoomLayoutChoice = {
  layout: Layout;
  self: SelfView;
  /** Only people with their camera on get a tile; everyone else is counted. */
  camerasOnly: boolean;
  corner: Corner;
};

const DEFAULT: RoomLayoutChoice = { layout: 'auto', self: 'auto', camerasOnly: false, corner: 'bottom-right' };

/** What was chosen last time, checked field by field: anything unknown falls back to the default. */
function remembered(): RoomLayoutChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof RoomLayoutChoice, unknown>>;
    return {
      layout: LAYOUTS.includes(saved.layout as Layout) ? (saved.layout as Layout) : DEFAULT.layout,
      self: SELF_VIEWS.includes(saved.self as SelfView) ? (saved.self as SelfView) : DEFAULT.self,
      camerasOnly: saved.camerasOnly === true,
      corner: CORNERS.includes(saved.corner as Corner) ? (saved.corner as Corner) : DEFAULT.corner,
    };
  } catch {
    return DEFAULT;
  }
}

/** The room's layout as you chose it, remembered on this device for every call. */
export function useRoomLayout() {
  const [choice, setChoice] = useState<RoomLayoutChoice>(() => (typeof window === 'undefined' ? DEFAULT : remembered()));
  const choose = useCallback((change: Partial<RoomLayoutChoice>) => {
    setChoice((before) => {
      const next = { ...before, ...change };
      window.localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return [choice, choose] as const;
}

'use client';

import { useSyncExternalStore } from 'react';

const neverChanges = () => () => {};

/** False during the server render and hydration; true after. For values that depend on the reader's clock or time zone. */
export function useMounted(): boolean {
  return useSyncExternalStore(neverChanges, () => true, () => false);
}

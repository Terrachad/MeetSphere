'use client';

import { useEffect } from 'react';

/** Hands the browser the offline page to show when MeetSphere can't be reached, in the built app only. */
export function OfflinePage() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);
  return null;
}

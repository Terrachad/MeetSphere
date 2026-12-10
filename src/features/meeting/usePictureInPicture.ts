'use client';

import { useCallback, useEffect, useState } from 'react';

// Chrome and Edge's Document Picture-in-Picture; TypeScript's own types don't cover it yet.
type DocumentPictureInPicture = { requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>; window: Window | null };
type WithPictureInPicture = Window & { documentPictureInPicture?: DocumentPictureInPicture };

const SIZE = { width: 420, height: 300 };

export const pictureInPictureSupported = () =>
  typeof window !== 'undefined' && Boolean((window as WithPictureInPicture).documentPictureInPicture);

/** The page's styles, fonts and colour carried into the floating window, so what is drawn there is set the same. */
function dress(floating: Window) {
  for (const node of document.head.querySelectorAll('style, link[rel="stylesheet"]')) {
    floating.document.head.append(node.cloneNode(true));
  }
  floating.document.documentElement.className = document.documentElement.className;
  floating.document.documentElement.dataset.focus = document.documentElement.dataset.focus;
}

/**
 * A small always-on-top window for the call, in Chrome and Edge on a computer. Chrome may open it by
 * itself when you switch away from a tab with your camera on; the button opens it any time.
 */
export function usePictureInPicture() {
  const [floating, setFloating] = useState<Window | null>(null);

  const open = useCallback(async () => {
    const api = (window as WithPictureInPicture).documentPictureInPicture;
    if (!api || api.window) return;
    const opened = await api.requestWindow(SIZE);
    dress(opened);
    opened.addEventListener('pagehide', () => setFloating(null), { once: true });
    setFloating(opened);
  }, []);

  useEffect(() => {
    const session = navigator.mediaSession as MediaSession & {
      setActionHandler: (action: string, handler: (() => void) | null) => void;
    };
    try {
      session.setActionHandler('enterpictureinpicture', () => void open());
    } catch {
      return; // this browser doesn't offer it
    }
    return () => session.setActionHandler('enterpictureinpicture', null);
  }, [open]);

  // Leaving the room closes the floating window with it.
  useEffect(() => () => floating?.close(), [floating]);

  return { floating, open };
}

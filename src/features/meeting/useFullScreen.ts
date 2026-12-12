'use client';

import { useCallback, useSyncExternalStore, type RefObject } from 'react';

type WebKitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const onChange = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed);
  return () => document.removeEventListener('fullscreenchange', changed);
};
const never = () => () => undefined;
const notOnServer = () => false;
const pageCanGoFullScreen = () => Boolean(document.fullscreenEnabled);
// An iPhone can't put a page in full screen, but it can show a video alone in its own player.
const videoCanGoFullScreen = () => pageCanGoFullScreen() || 'webkitEnterFullscreen' in HTMLVideoElement.prototype;

const leave = () => void document.exitFullscreen().catch(() => undefined);

/**
 * The whole page in full screen: your own camera frame and the point sit outside the room, so only the
 * page itself, never a part of it, keeps them on screen. Esc is the browser's own way out; the state
 * follows it. iPhones can't put a page in full screen, so they get no button for it.
 */
export function useFullScreen() {
  const on = useSyncExternalStore(onChange, () => document.fullscreenElement === document.documentElement, notOnServer);
  const supported = useSyncExternalStore(never, pageCanGoFullScreen, notOnServer);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) leave();
    else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
  }, []);
  return { on, supported, toggle };
}

type Turnable = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

/** A wide screen alone on a phone turns the phone on its side, where it can; Android Chrome can. */
const turnSideways = () => void (screen.orientation as Turnable | undefined)?.lock?.('landscape').catch(() => undefined);

/**
 * One thing alone in full screen, such as a shared screen or a board: everything else, the people
 * included, steps aside until Esc. On an iPhone a shared screen still gets there, through its picture.
 * `wide` says the thing is wider than tall, so a phone shows it on its side.
 */
export function useFullScreenOf(
  element: RefObject<HTMLElement | null>,
  video?: RefObject<HTMLVideoElement | null>,
  wide = true,
) {
  const on = useSyncExternalStore(
    onChange,
    () => document.fullscreenElement !== null && document.fullscreenElement === element.current,
    notOnServer,
  );
  const supported = useSyncExternalStore(never, video ? videoCanGoFullScreen : pageCanGoFullScreen, notOnServer);
  const toggle = () => {
    const target = element.current;
    if (!target) return;
    if (document.fullscreenElement) leave();
    else if (document.fullscreenEnabled) {
      void target
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => wide && turnSideways())
        .catch(() => undefined);
    }
    else (video?.current as WebKitVideo | null | undefined)?.webkitEnterFullscreen?.();
  };
  return { on, supported, toggle };
}

'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NameTag } from '@/components/NameTag';
import { splitName } from '@/lib/names';
import type { Viewer } from '@/server/session';
import { WORDMARK } from '@/components/wordmark-geometry';
import { EASE, POINT_LIFT, TIMING, type Point } from './motion';
import { flyAlongArc } from './point-flight';
import { tileVars } from './tile-scale';
import { loadLiveKit, useCallRoom, type CallRoom } from './useCallRoom';
import { useLocalMedia, type CameraIssue, type LocalMedia } from './useLocalMedia';
import { useVoiceLevel } from './useVoiceLevel';
import styles from './Stage.module.css';

export type Phase = 'idle' | 'opening' | 'lobby' | 'joining' | 'room' | 'leaving';
export type Meeting = { title: [string, string] };
/** The code may still be on its way from the server while the camera opens. */
export type MeetingRequest = Meeting & { code: string | Promise<string> };

type CallContextValue = {
  phase: Phase;
  meeting: Meeting | null;
  media: LocalMedia;
  open: (request: MeetingRequest) => Promise<void>;
  /** For a guest, `identity` settles once their temporary account exists; the call waits for it. */
  join: (identity?: Promise<unknown>) => Promise<void>;
  /** The call itself; joining and leaving go through `join` and `leave`. */
  call: Omit<CallRoom, 'connect' | 'disconnect'> & { mutedByHost: boolean };
  /** Moves your frame and the point to your seat after the room's layout changes. */
  reseat: () => void;
  /**
   * Your frame and the point follow a drag by `by` pixels; null lets go, leaving them where they were
   * dropped for the room's next layout to move.
   */
  dragSeat: (by: Point | null) => void;
  leave: (options?: { goHome?: boolean }) => Promise<void>;
  bindVoice: (element: HTMLElement | null) => void;
  seatRef: (element: HTMLElement | null) => void;
  wordmarkRef: (element: HTMLImageElement | null) => void;
  /** A guest's name, shown on their tag before their temporary account exists. */
  setGuestName: (name: string | null) => void;
  /** The camera picture and the name on your tag, for drawing the room into a recording. */
  yourVideo: () => HTMLVideoElement | null;
  yourNameLines: [string, string];
};

const CallContext = createContext<CallContextValue | null>(null);

export function useCall(): CallContextValue {
  const value = useContext(CallContext);
  if (!value) throw new Error('useCall must be used inside <CallProvider>');
  return value;
}

export const meetingPath = (code: string) => `/m/${code}`;

export const CAMERA_NOTE: Record<Exclude<CameraIssue, null> | 'off', string> = {
  blocked: 'Camera blocked. Allow it from the address bar, or join with your camera off.',
  missing: 'No camera found. You can still join with your microphone.',
  off: 'Camera is off. People see your name.',
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Box = { x: number; y: number; width: number; height: number };
const fullScreen = (): Box => ({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });
const boxStyle = (box: Box, radius: number) => ({
  left: `${box.x}px`,
  top: `${box.y}px`,
  width: `${box.width}px`,
  height: `${box.height}px`,
  borderRadius: `${radius}px`,
});
const TILE_RADIUS = 6;
/** Your frame's name and inset, stepped for the seat it is on, as everyone's tile is. */
const setTileVars = (element: HTMLElement, box: Box) => {
  for (const [name, value] of Object.entries(tileVars(box))) element.style.setProperty(name, value);
};

export function CallProvider({ viewer, children }: { viewer: Viewer | null; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const media = useLocalMedia();
  const [mutedByHost, setMutedByHost] = useState(false);
  // Turning your mic back on clears the host's notice.
  const setMicAndNotice = useCallback(
    (on: boolean) => {
      media.setMic(on);
      if (on) setMutedByHost(false);
    },
    [media],
  );
  const call = useCallRoom(
    media,
    useCallback(() => {
      media.setMic(false);
      setMutedByHost(true);
    }, [media]),
  );
  // The point means live: on your name only while others can see you, or while it is just you.
  const live = useRef(false);
  useEffect(() => {
    live.current = call.status === 'connected' || call.status === 'solo';
  }, [call.status]);
  const meetingCode = useRef<string | null>(null);

  const [phase, setPhaseState] = useState<Phase>('idle');
  const phaseRef = useRef<Phase>('idle');
  const currentPhase = useCallback(() => phaseRef.current, []);
  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [guestName, setGuestName] = useState<string | null>(null);
  const yourName = viewer?.name ?? guestName;
  const yourNameLines = useMemo<[string, string]>(() => (yourName ? splitName(yourName) : ['You', '']), [yourName]);

  const wordmarkEl = useRef<HTMLImageElement | null>(null);
  const stageEl = useRef<HTMLDivElement | null>(null);
  const videoEl = useRef<HTMLVideoElement | null>(null);
  const pointEl = useRef<HTMLElement | null>(null);
  const seatEl = useRef<HTMLElement | null>(null);
  const seatWaiters = useRef<Array<(element: HTMLElement) => void>>([]);
  const pointOffset = useRef<Point>({ x: 0, y: 0 });
  const flight = useRef<{ cancel: () => void } | null>(null);

  const bindVoice = useVoiceLevel(media.stream, media.micOn, phase !== 'idle');
  const ms = useCallback((duration: number) => (prefersReducedMotion() ? 0 : duration), []);

  const pointHome = useCallback((): Point & { radius: number } => {
    const image = wordmarkEl.current?.getBoundingClientRect();
    if (!image) return { x: 0, y: 0, radius: 0 };
    const scale = image.height / WORDMARK.height;
    return {
      x: image.left + WORDMARK.point.x * scale,
      y: image.top + WORDMARK.point.y * scale,
      radius: WORDMARK.point.radius * scale,
    };
  }, []);

  const seatPoint = useCallback(() => {
    const point = pointEl.current;
    const home = pointHome();
    if (!point || !home.radius) return;
    Object.assign(point.style, {
      width: `${home.radius * 2}px`,
      height: `${home.radius * 2}px`,
      left: `${home.x - home.radius}px`,
      top: `${home.y - home.radius}px`,
    });
  }, [pointHome]);

  const wordmarkRef = useCallback(
    (element: HTMLImageElement | null) => {
      wordmarkEl.current = element;
      if (!element) return;
      if (element.complete) seatPoint();
      else element.addEventListener('load', seatPoint, { once: true });
    },
    [seatPoint],
  );

  const seatRef = useCallback((element: HTMLElement | null) => {
    seatEl.current = element;
    if (element) seatWaiters.current.splice(0).forEach((resolve) => resolve(element));
  }, []);

  const waitForSeat = useCallback(
    () =>
      new Promise<HTMLElement>((resolve) => {
        if (seatEl.current) resolve(seatEl.current);
        else seatWaiters.current.push(resolve);
      }),
    [],
  );

  /** Where the point sits on your name tag once the stage is laid out at `box`; measured on a hidden copy. */
  const landingFor = useCallback(
    (box: Box): Point => {
      const stage = stageEl.current;
      if (!stage?.parentElement) return { x: 0, y: 0 };
      const copy = stage.cloneNode(true) as HTMLDivElement;
      copy.querySelector('video')?.remove();
      Object.assign(copy.style, boxStyle(box, TILE_RADIUS), { visibility: 'hidden', clipPath: 'none', transform: 'none' });
      setTileVars(copy, box);
      copy.dataset.phase = 'room';
      stage.parentElement.appendChild(copy);
      const spot = copy.querySelector('[data-landing]')?.getBoundingClientRect();
      copy.remove();
      if (!spot) return { x: 0, y: 0 };
      const home = pointHome();
      return { x: spot.left + spot.width / 2 - home.x, y: spot.top + spot.height / 2 - home.y };
    },
    [pointHome],
  );

  const flyPoint = useCallback(
    (to: Point, options: { duration: number; delay?: number; lift: number }) => {
      flight.current?.cancel();
      const point = pointEl.current;
      if (!point) return Promise.resolve();
      const run = flyAlongArc(point, pointOffset.current, to, {
        ...options,
        duration: ms(options.duration),
        delay: ms(options.delay ?? 0),
        onFrame: (at) => (pointOffset.current = at),
      });
      flight.current = run;
      return run.finished;
    },
    [ms],
  );

  const placePoint = useCallback((at: Point) => {
    flight.current?.cancel();
    pointOffset.current = at;
    if (pointEl.current) pointEl.current.style.transform = `translate(${at.x}px, ${at.y}px)`;
  }, []);

  const leave = useCallback(async ({ goHome = true }: { goHome?: boolean } = {}) => {
    const was = phaseRef.current;
    if (was === 'idle' || was === 'leaving') return;
    setPhase('leaving');
    call.disconnect();

    const pointBack = flyPoint({ x: 0, y: 0 }, { duration: TIMING.pointHome, lift: POINT_LIFT.home });
    const stage = stageEl.current;
    const stageOut = stage
      ?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], {
        duration: ms(TIMING.leave),
        easing: EASE.settle,
        fill: 'forwards',
      })
      .finished.catch(() => undefined);
    await Promise.all([pointBack, stageOut]);

    media.stop();
    meetingCode.current = null;
    if (stage) {
      stage.getAnimations().forEach((animation) => animation.cancel());
      stage.removeAttribute('style');
    }
    placePoint({ x: 0, y: 0 });
    if (pointEl.current) pointEl.current.style.transform = '';
    setMeeting(null);
    setPhase('idle');
    if (goHome && window.location.pathname !== '/') router.push('/');
  }, [call, flyPoint, media, ms, placePoint, router, setPhase]);

  const open = useCallback(
    async (request: MeetingRequest) => {
      if (phaseRef.current !== 'idle') return;
      setPhase('opening');
      setMeeting({ title: request.title });
      // The call library downloads while the camera prompt is up, so Join never waits for it.
      void loadLiveKit().catch(() => undefined);
      await media.start();
      // Left while the camera prompt was up: nothing more opens, and the camera it gave goes back.
      // (The ref changes while this waits, which the check above can't know.)
      if ((phaseRef.current as Phase) !== 'opening') {
        media.stop();
        return;
      }
      setPhase('lobby');

      const stage = stageEl.current;
      if (stage) {
        stage.getAnimations().forEach((animation) => animation.cancel());
        Object.assign(stage.style, boxStyle(fullScreen(), 0), { opacity: '1', transform: 'none' });
        const home = pointHome();
        const reach = Math.hypot(Math.max(home.x, window.innerWidth - home.x), Math.max(home.y, window.innerHeight - home.y)) + 4;
        stage.animate(
          [
            { clipPath: `circle(${home.radius}px at ${home.x}px ${home.y}px)` },
            { clipPath: `circle(${reach}px at ${home.x}px ${home.y}px)` },
          ],
          { duration: ms(TIMING.aperture), easing: EASE.aperture, fill: 'forwards' },
        );
        videoEl.current?.animate(
          [{ transform: 'scaleX(-1) scale(1.08)' }, { transform: 'scaleX(-1) scale(1)' }],
          { duration: ms(TIMING.lobbySettle), easing: EASE.settle, fill: 'forwards' },
        );
      }
      const routeAt = Date.now() + ms(TIMING.lobbyRoute);
      let code: string;
      try {
        code = await request.code;
      } catch {
        void leave();
        return;
      }
      // Still opening this meeting: not left in the meantime, nor gone on to another.
      const left = () => phaseRef.current === 'idle' || phaseRef.current === 'leaving';
      if (left()) return;
      meetingCode.current = code;
      const stillHere = () => !left() && meetingCode.current === code;
      if (window.location.pathname !== meetingPath(code)) {
        // The meeting's page loads while the aperture opens, so its lobby arrives with the move.
        router.prefetch(meetingPath(code));
        window.setTimeout(() => {
          if (stillHere()) router.push(meetingPath(code));
        }, Math.max(0, routeAt - Date.now()));
      }
    },
    [media, ms, pointHome, router, setPhase, leave],
  );

  const join = useCallback(
    async (identity?: Promise<unknown>) => {
      if (phaseRef.current !== 'lobby') return;
      setPhase('joining');
      const joinedAt = performance.now();

      // Connecting starts with the click and runs alongside the frame's travel.
      const code = meetingCode.current;
      // A guest's account or the call itself failing ends the joining honestly, never in an empty room.
      const connection = (async () => {
        await identity;
        return code ? call.connect(code, media.stream) : 'solo';
      })().catch(() => {
        call.fail();
        return 'failed' as const;
      });

      const seat = (await waitForSeat()).getBoundingClientRect();
      const target: Box = { x: seat.left, y: seat.top, width: seat.width, height: seat.height };
      const stage = stageEl.current;
      if (stage) {
        stage.getAnimations().forEach((animation) => animation.cancel());
        stage.style.clipPath = 'none';
        setTileVars(stage, target);
        stage
          .animate([boxStyle(fullScreen(), 0), boxStyle(target, TILE_RADIUS)], {
            duration: ms(TIMING.joinFrame),
            easing: EASE.travel,
            fill: 'forwards',
          })
          .finished.then(
            () => {
              Object.assign(stage.style, boxStyle(target, TILE_RADIUS));
              stage.getAnimations().forEach((animation) => animation.cancel());
            },
            // A newer move cancelled this one, and places the frame itself.
            () => undefined,
          );
      }

      // The point means live, so it only leaves the wordmark once others can actually see you.
      const outcome = await connection;
      if (outcome === 'connected' || outcome === 'solo') {
        const waited = performance.now() - joinedAt;
        const current = seatEl.current?.getBoundingClientRect();
        const box = current ? { x: current.left, y: current.top, width: current.width, height: current.height } : target;
        await flyPoint(landingFor(box), {
          duration: TIMING.pointFlight,
          delay: Math.max(0, TIMING.pointFlightDelay - waited),
          lift: POINT_LIFT.join,
        });
        pointEl.current?.animate([{ scale: '1' }, { scale: '1.7' }, { scale: '1' }], {
          duration: ms(TIMING.pointLanding),
          easing: EASE.landing,
        });
      }
      // Leaving mid-flight must not be overwritten.
      if (currentPhase() === 'joining') setPhase('room');
    },
    [call, currentPhase, flyPoint, landingFor, media.stream, ms, setPhase, waitForSeat],
  );

  const dragged = useRef<Point | null>(null);
  const dragSeat = useCallback(
    (by: Point | null) => {
      const stage = stageEl.current;
      const point = pointEl.current;
      if (!stage) return;
      if (by) {
        dragged.current = by;
        stage.style.translate = `${by.x}px ${by.y}px`;
        if (point) point.style.translate = `${by.x}px ${by.y}px`;
        return;
      }
      const moved = dragged.current;
      dragged.current = null;
      if (!moved) return;
      const box = stage.getBoundingClientRect();
      stage.getAnimations().forEach((animation) => animation.cancel());
      stage.style.translate = '';
      Object.assign(stage.style, boxStyle({ x: box.left, y: box.top, width: box.width, height: box.height }, TILE_RADIUS));
      if (point) {
        point.style.translate = '';
        placePoint({ x: pointOffset.current.x + moved.x, y: pointOffset.current.y + moved.y });
      }
    },
    [placePoint],
  );

  const reseat = useCallback(() => {
    const seat = seatEl.current?.getBoundingClientRect();
    const stage = stageEl.current;
    if (!seat || !stage || phaseRef.current !== 'room') return;
    const box = { x: seat.left, y: seat.top, width: seat.width, height: seat.height };
    const from = stage.getBoundingClientRect();
    if (Math.abs(from.left - box.x) < 1 && Math.abs(from.width - box.width) < 1 && Math.abs(from.top - box.y) < 1) return;
    stage.getAnimations().forEach((animation) => animation.cancel());
    setTileVars(stage, box);
    stage
      .animate([boxStyle({ x: from.left, y: from.top, width: from.width, height: from.height }, TILE_RADIUS), boxStyle(box, TILE_RADIUS)], {
        duration: ms(TIMING.reseat),
        easing: EASE.travel,
        fill: 'forwards',
      })
      .finished.then(
        () => {
          Object.assign(stage.style, boxStyle(box, TILE_RADIUS));
          stage.getAnimations().forEach((animation) => animation.cancel());
        },
        // A newer move cancelled this one, and places the frame itself.
        () => undefined,
      );
    if (call.status === 'connected' || call.status === 'solo') {
      void flyPoint(landingFor(box), { duration: TIMING.reseat, lift: POINT_LIFT.nudge });
    }
  }, [call.status, flyPoint, landingFor, ms]);


  // Keep the frame on its seat and the point on your name when the window or the room changes size.
  useEffect(() => {
    if (phase !== 'room') return;
    const settle = () => {
      const seat = seatEl.current?.getBoundingClientRect();
      const stage = stageEl.current;
      if (!seat || !stage) return;
      const box = { x: seat.left, y: seat.top, width: seat.width, height: seat.height };
      Object.assign(stage.style, boxStyle(box, TILE_RADIUS));
      setTileVars(stage, box);
      seatPoint();
      placePoint(live.current ? landingFor(box) : { x: 0, y: 0 });
    };
    const observer = new ResizeObserver(settle);
    if (seatEl.current) observer.observe(seatEl.current);
    window.addEventListener('resize', settle);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', settle);
    };
  }, [phase, landingFor, placePoint, seatPoint]);

  // The wordmark gets smaller in a call on a short screen, and back after: the point keeps its place on
  // it, or on your name while you are live.
  useEffect(() => {
    const image = wordmarkEl.current;
    if (!image) return;
    const observer = new ResizeObserver(() => {
      seatPoint();
      const seat = seatEl.current?.getBoundingClientRect();
      if (phaseRef.current === 'room' && live.current && seat) {
        placePoint(landingFor({ x: seat.left, y: seat.top, width: seat.width, height: seat.height }));
      }
    });
    observer.observe(image);
    return () => observer.disconnect();
  }, [landingFor, placePoint, seatPoint]);

  // Taken out of the call, or the call ended: you are no longer live, so the point goes home. Let in after
  // waiting: you are live now, so it flies to your name.
  useEffect(() => {
    if (phaseRef.current !== 'room') return;
    if (call.status === 'removed' || call.status === 'ended' || call.status === 'replaced') {
      void flyPoint({ x: 0, y: 0 }, { duration: TIMING.pointHome, lift: POINT_LIFT.home });
    }
    const seat = seatEl.current?.getBoundingClientRect();
    if (call.status === 'connected' && seat) {
      const box = { x: seat.left, y: seat.top, width: seat.width, height: seat.height };
      void flyPoint(landingFor(box), { duration: TIMING.pointFlight, lift: POINT_LIFT.join });
    }
  }, [call.status, flyPoint, landingFor]);

  // Turning the camera off centres your name tag, so the point follows it there.
  useEffect(() => {
    if (phaseRef.current !== 'room' || !live.current) return;
    const seat = seatEl.current?.getBoundingClientRect();
    if (!seat) return;
    const box = { x: seat.left, y: seat.top, width: seat.width, height: seat.height };
    void flyPoint(landingFor(box), { duration: TIMING.pointFollow, lift: POINT_LIFT.nudge });
  }, [media.camOn, flyPoint, landingFor]);

  useEffect(() => {
    const reseat = () => {
      if (phaseRef.current === 'idle' || phaseRef.current === 'lobby' || phaseRef.current === 'opening') seatPoint();
      if (phaseRef.current === 'lobby' && stageEl.current) {
        stageEl.current.getAnimations().forEach((animation) => animation.cancel());
        Object.assign(stageEl.current.style, boxStyle(fullScreen(), 0), { clipPath: 'none' });
      }
    };
    window.addEventListener('resize', reseat);
    void document.fonts?.ready.then(seatPoint);
    return () => window.removeEventListener('resize', reseat);
  }, [seatPoint]);

  // Leaving a meeting's page any other way (Back, a link to sign in) ends the call where you are going.
  const lastPath = useRef(pathname);
  useEffect(() => {
    const cameFromMeeting = lastPath.current.startsWith('/m/');
    lastPath.current = pathname;
    if (cameFromMeeting && !pathname.startsWith('/m/') && phaseRef.current !== 'idle') void leave({ goHome: false });
  }, [pathname, leave]);

  useEffect(() => {
    if (videoEl.current) videoEl.current.srcObject = media.stream;
  }, [media.stream]);

  const value = useMemo<CallContextValue>(
    () => ({
      phase,
      meeting,
      media: { ...media, setMic: setMicAndNotice },
      open,
      join,
      leave,
      bindVoice,
      seatRef,
      wordmarkRef,
      setGuestName,
      yourVideo: () => videoEl.current,
      yourNameLines,
      call: { ...call, mutedByHost },
      reseat,
      dragSeat,
    }),
    [
      phase,
      meeting,
      media,
      setMicAndNotice,
      open,
      join,
      leave,
      bindVoice,
      seatRef,
      wordmarkRef,
      yourNameLines,
      call,
      mutedByHost,
      reseat,
      dragSeat,
    ],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      <div
        ref={stageEl}
        className={styles.stage}
        data-phase={phase}
        data-camera={media.camOn ? 'on' : 'off'}
        aria-hidden="true"
      >
        <video ref={videoEl} className={styles.video} autoPlay playsInline muted />
        <NameTag lines={yourNameLines} className={styles.tag} voiceRef={bindVoice} muted={!media.micOn} withLanding />
      </div>
      <i ref={pointEl} className={styles.point} data-testid="live-point" aria-hidden="true" />
    </CallContext.Provider>
  );
}

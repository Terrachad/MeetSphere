'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BlurIcon,
  BlurOffIcon,
  CameraIcon,
  CameraOffIcon,
  BoardIcon,
  ChatIcon,
  CheckIcon,
  CopyIcon,
  LeaveIcon,
  MicIcon,
  MicOffIcon,
  MoreIcon,
  RecordIcon,
  ScreenIcon,
} from '@/components/icons';
import { Popover } from '@/components/Popover';
import { ToggleButton } from '@/components/ToggleButton';
import { useMounted } from '@/components/useMounted';
import { useCall } from '@/features/call/CallProvider';
import { arrangeRoom, autoPick, upright, type AutoPick, type BigFrame, type Corner } from '@/features/call/room-layout';
import { shownPeople } from '@/features/call/shown-people';
import type { Rect } from '@/features/call/tile-layout';
import { tileScale, tileVars } from '@/features/call/tile-scale';
import { blurSupported } from '@/features/call/useLocalMedia';
import type { CallStatus, YourLink } from '@/features/call/useCallRoom';
import { smoothLevel } from '@/features/call/useVoiceLevel';
import { formatElapsed } from '@/lib/time';
import { letBack, removeParticipant } from '@/server/meeting-actions';
import styles from './Room.module.css';
import { RemoteTile, RemoteVoice } from './RemoteTile';
import { DevicePicker } from './DevicePicker';
import { LayoutPicker } from './LayoutPicker';
import { useFullScreen } from './useFullScreen';
import { useRoomLayout } from './useRoomLayout';
import { ScreenTile } from './ScreenTile';
import { BoardFrame } from './BoardFrame';
import { BoardPicker } from './BoardPicker';
import { ChatPanel } from './ChatPanel';
import { PeoplePanel } from './PeoplePanel';
import { HostControls, HostMenu } from './HostMenu';
import { Knocks, type TurnedAway } from './Knocks';
import { PipView } from './PipView';
import { pictureInPictureSupported, usePictureInPicture } from './usePictureInPicture';
import { ReactionTray } from './ReactionTray';
import type { Over } from './MeetingOver';
import { RoomOverlay, type OverlaySeat } from './RoomOverlay';
import { useRecording, type RecordingSources } from './useRecording';
import { splitName } from '@/lib/names';

const COPIED_FOR_MS = 1400;
/** How long a removal or a refusal can be taken back from the card it leaves. */
const UNDO_FOR_MS = 10_000;

const STATUS_LINE: Partial<Record<CallStatus, string>> = {
  connecting: 'Connecting…',
  waiting: 'Waiting for the host to let you in.',
};

const YOU_ENDED = 'You ended the meeting for everyone.';

/** Said under your tile while your own connection is in trouble; nothing while it is fine. */
const LINK_LINE: Record<YourLink, string | undefined> = {
  good: undefined,
  weak: 'Your connection is weak. Others may see and hear you late.',
  reconnecting: 'Reconnecting…',
};

/** Phones offer no way to share a screen from a page, so they get no button for it. */
const screenSharingSupported = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

/** The call is over for you, though you are still on the page. */
const OVER: CallStatus[] = ['refused', 'locked', 'replaced', 'removed', 'ended', 'failed'];

/** Who may come in: ask to join makes everyone but the host wait; locked keeps everyone new out. */
export type MeetingRules = { askToJoin: boolean; locked: boolean };

/** How long someone must be the loudest before speaker view moves them to the big frame. */
const SPEAKER_HOLD_MS = 1200;

/** Whoever has been loudest for a moment. Silence keeps the last one, so the frame doesn't empty between sentences. */
function useHeldSpeaker(loudest: string | null) {
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    if (!loudest || loudest === held) return;
    const timer = window.setTimeout(() => setHeld(loudest), held ? SPEAKER_HOLD_MS : 0);
    return () => window.clearTimeout(timer);
  }, [loudest, held]);
  return held;
}

/** Time since a moment, or since it is first shown: the call's time is only shown once you are in. */
function Elapsed({ from, className = styles.elapsed }: { from?: number; className?: string }) {
  const [since] = useState(() => from ?? Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className={className}>{formatElapsed(now - since)}</span>;
}

function CopyLinkButton({ className = styles.copy }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };
  return (
    <button type="button" className={className} onClick={() => void copy()}>
      {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
    </button>
  );
}

/** Fills each person's bar from LiveKit's measure of how loudly they are speaking, smoothed per frame. */
function useRemoteVoices(levelOf: (id: string) => number) {
  // A person's bar can be on screen twice, on their tile and in the people list; each one follows the voice.
  const bars = useRef(new Map<string, { elements: Set<HTMLElement>; level: number }>());
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      for (const [id, bar] of bars.current) {
        for (const element of bar.elements) if (!element.isConnected) bar.elements.delete(element);
        if (bar.elements.size === 0) {
          bars.current.delete(id);
          continue;
        }
        bar.level = smoothLevel(bar.level, Math.min(1, levelOf(id) * 2.5));
        for (const element of bar.elements) element.style.setProperty('--voice', `${(bar.level * 100).toFixed(1)}%`);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [levelOf]);
  return (id: string) => (element: HTMLElement | null) => {
    if (!element) return;
    const bar = bars.current.get(id) ?? { elements: new Set<HTMLElement>(), level: 0 };
    bar.elements.add(element);
    bars.current.set(id, bar);
  };
}

/** The stage's box, where it sits on the page, and the gutter its tiles keep, as the room's styles set it. */
function useGridArea() {
  const gridRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ area: Rect; origin: { x: number; y: number }; gutter: number }>({
    area: { x: 0, y: 0, width: 0, height: 0 },
    origin: { x: 0, y: 0 },
    gutter: 8,
  });

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const { left, top, width, height } = grid.getBoundingClientRect();
      const gutter = parseFloat(getComputedStyle(grid).getPropertyValue('--gutter')) || 8;
      setMeasured({ area: { x: 0, y: 0, width, height }, origin: { x: left, y: top }, gutter });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return { gridRef, ...measured };
}

/** What a tile's states and controls take, Pin, Mute and Remove together, at its inset from its top right. */
const CORNER_SIZE = { width: 200, height: 32 };

/** The top right of a tile as far as its states and controls reach, at whatever inset the tile has. */
function cornerReach(rect: Rect): Rect {
  const { inset } = tileScale(rect);
  const width = inset + CORNER_SIZE.width;
  return { x: rect.x + rect.width - width, y: rect.y, width, height: inset + CORNER_SIZE.height };
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The corner of `area` nearest to a point, for dropping your floating tile. */
function nearestCorner(area: Rect, x: number, y: number): Corner {
  const vertical = y < area.y + area.height / 2 ? 'top' : 'bottom';
  const side = x < area.x + area.width / 2 ? 'left' : 'right';
  return `${vertical}-${side}`;
}

type RoomProps = {
  code: string;
  isHost: boolean;
  rules: MeetingRules;
  /** xDocs' address, when a board can be opened in the call. */
  board: string | null;
  /** A board to open for everyone as soon as you are in, when the call was started from it. */
  startBoard?: string | null;
  /** The call is over for you: the room leaves, with its camera, and says why on a page of its own. */
  onOver?: (over: Over) => void;
};

export function Room({ code, isHost, rules: initialRules, board, startBoard = null, onOver }: RoomProps) {
  const { phase, meeting, media, leave, seatRef, call, reseat, dragSeat, yourVideo, yourNameLines } = useCall();
  const others = call.people;
  const sharer = others.find((person) => person.screen);
  const screenShared = Boolean(sharer || call.yourScreen);
  const [screenAspect, setScreenAspect] = useState<number>();
  // A shared screen takes the big frame first, then a board, then whoever you pinned, then, in Speaker and
  // Spotlight, whoever talks. Tiles keeps everyone the same size, so it pins nobody. Auto picks for itself.
  const [choice, choose] = useRoomLayout();
  const { layout } = choice;
  const pins = layout !== 'tiles';
  const [pinned, setPinned] = useState<string | null>(null);
  // A board you are opening shows for you first; everyone else sees it once xDocs has it open for you.
  // What you asked to open for everyone: the meeting's own board, or a pasted xDocs link. Each request gets
  // a fresh frame; everyone else's follows once xDocs has it open for you.
  const [boardRequest, setBoardRequest] = useState<{ link: string | null; key: number } | null>(null);
  const [boardAnnounced, setBoardAnnounced] = useState(false);
  const [pickerAt, setPickerAt] = useState<{ left: number; bottom: number } | null>(null);
  const boardOpening = boardRequest !== null;
  const boardShown = Boolean(board) && call.status === 'connected' && !screenShared && (boardOpening || call.boardBy !== null);
  // With only cameras shown, everyone without one is counted rather than given a tile.
  const tiled = choice.camerasOnly ? others.filter((person) => person.cameraOn) : others;
  const { gridRef, area, origin, gutter } = useGridArea();
  // What Auto shows now, picked again as the call changes, remembered so it doesn't flip at an edge.
  const [autoBefore, setAutoBefore] = useState<AutoPick | null>(null);
  const pickedNow =
    layout === 'auto'
      ? autoPick({
          area,
          others: tiled.length,
          hidden: others.length - tiled.length,
          sharing: screenShared ? 'screen' : boardShown ? 'board' : null,
          pinned: others.some((person) => person.id === pinned),
          before: autoBefore,
          gap: gutter,
        })
      : null;
  if (pickedNow !== autoBefore && area.width > 0) setAutoBefore(pickedNow);
  const followsSpeaker = layout === 'speaker' || layout === 'spotlight' || pickedNow === 'speaker';
  const speaker = useHeldSpeaker(followsSpeaker ? (call.speakers[0] ?? null) : null);
  const featured =
    screenShared || boardShown
      ? null
      : ((pins ? others.find((person) => person.id === pinned) : undefined) ??
        (followsSpeaker ? (others.find((person) => person.id === speaker) ?? others[0]) : undefined) ??
        null);
  const strip = featured ? tiled.filter((person) => person !== featured) : tiled;
  const withoutTile = others.filter((person) => person !== featured && !strip.includes(person));
  const [rules, setRules] = useState(initialRules);
  const mounted = useMounted();
  const pip = usePictureInPicture();
  // The chat and the people list share the room's right side; one is open at a time.
  const [panel, setPanel] = useState<'chat' | 'people' | null>(null);
  // The last message on screen when the chat was closed; everyone else's after it are unread.
  const [chatSeen, setChatSeen] = useState<string | null>(null);
  const connected = call.status === 'connected';
  const showChat = panel === 'chat' && connected;
  const showPeople = panel === 'people' && connected;
  // A hand's place in the queue, shown once more than one hand is up.
  const handPlace = (id: string | null) => (call.handQueue.length > 1 ? call.handQueue.indexOf(id) + 1 || undefined : undefined);
  const seenUpTo = call.messages.findIndex((message) => message.id === chatSeen);
  const unread = showChat ? 0 : call.messages.slice(seenUpTo + 1).filter((message) => message.from !== null).length;
  const toggleChat = (open: boolean) => {
    if (!open) setChatSeen(call.messages.at(-1)?.id ?? null);
    setPanel(open ? 'chat' : null);
  };
  const togglePeople = (open: boolean) => {
    if (showChat) setChatSeen(call.messages.at(-1)?.id ?? null);
    setPanel(open ? 'people' : null);
  };
  // Where your own tile goes: as chosen, or floating when it would otherwise take half a phone, and over
  // the big frame when that is all there is.
  const big: BigFrame | null = screenShared
    ? { kind: 'screen', aspect: screenAspect }
    : boardShown
      ? { kind: 'board' }
      : featured
        ? { kind: 'person' }
        : null;
  const self =
    choice.self !== 'auto'
      ? choice.self
      : layout === 'spotlight' ||
          pickedNow === 'one-to-one' ||
          (layout !== 'auto' && !big && strip.length === 1 && !withoutTile.length && upright(area))
        ? 'float'
        : 'grid';
  // When not everyone fits, one tile counts the rest and opens the people list; whoever speaks comes on
  // screen. Who spoke when is kept as a count of turns, each time the speakers change.
  const [spoken, setSpoken] = useState({ speakers: call.speakers, turn: 0, last: new Map<string, number>() });
  if (spoken.speakers !== call.speakers) {
    const last = new Map(spoken.last);
    for (const id of call.speakers) last.set(id, spoken.turn + 1);
    setSpoken({ speakers: call.speakers, turn: spoken.turn + 1, last });
  }
  const plan = arrangeRoom({
    area,
    others: strip.length,
    hidden: withoutTile.length,
    big,
    alone: layout === 'spotlight' && big !== null,
    self,
    corner: choice.corner,
    gap: gutter,
  });
  const { seats, big: spotlight } = plan;
  const [shownBefore, setShownBefore] = useState<string[]>([]);
  const shownIds = shownPeople(
    strip.map((person) => person.id),
    plan.shown,
    spoken.last,
    shownBefore,
  );
  if (shownIds.join() !== shownBefore.join()) setShownBefore(shownIds);
  const shown = shownIds.flatMap((id) => strip.filter((person) => person.id === id));
  const offScreen = [...strip.filter((person) => !shownIds.includes(person.id)), ...withoutTile];
  const countSeat = plan.counted ? seats[shown.length] : undefined;
  const fullScreen = useFullScreen();
  // F puts the call in full screen and back, unless you are typing.
  const { supported: fullScreenWorks, toggle: toggleFullScreen } = fullScreen;
  useEffect(() => {
    if (!fullScreenWorks) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'f' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      toggleFullScreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreenWorks, toggleFullScreen]);
  // Leaving the call leaves full screen too.
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );
  const closeBoard = () => {
    setBoardRequest(null);
    if (boardAnnounced) call.announceBoard(false);
    setBoardAnnounced(false);
  };
  // Opening something else first takes the old one off everyone's screens, so theirs reload with the new one.
  const openBoard = (link: string | null) => {
    if (boardAnnounced) call.announceBoard(false);
    setBoardAnnounced(false);
    setBoardRequest({ link, key: Date.now() });
    setPickerAt(null);
  };
  const canOpenBoard = Boolean(board) && call.status === 'connected' && (!call.boardBy || boardOpening);
  // Started from a board: it opens once, as you get in, and its link leaves the address.
  const startedBoard = useRef(false);
  useEffect(() => {
    if (!startBoard || startedBoard.current || !canOpenBoard) return;
    startedBoard.current = true;
    setBoardRequest({ link: startBoard, key: Date.now() });
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [startBoard, canOpenBoard]);
  const pickBoard = (from: HTMLElement | null) => {
    if (boardOpening) return closeBoard();
    const box = from?.getBoundingClientRect();
    setPickerAt(box ? { left: box.left, bottom: window.innerHeight - box.top } : { left: 12, bottom: 100 });
  };
  const onBoardOpen = () => {
    if (!boardOpening || boardAnnounced) return;
    call.announceBoard(true);
    setBoardAnnounced(true);
  };
  // Who a board in the call follows, when someone there asks it to: held as the big frame holds a speaker, and
  // nobody once they have left.
  const heldForBoard = useHeldSpeaker(call.speakers[0] ?? null);
  const boardSpeaker = heldForBoard && others.some((person) => person.id === heldForBoard) ? heldForBoard : null;
  const voicesForBoard = (you: string | null) => {
    const levels: Record<string, number> = {};
    for (const person of others) levels[person.id] = Math.min(1, call.levelOf(person.id) * 2.5);
    if (you) levels[you] = Math.min(1, call.yourLevel() * 2.5);
    return levels;
  };
  // Everyone's picture, for drawing the room into a recording.
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const screenVideo = useRef<HTMLVideoElement | null>(null);
  const keepScreenVideo = useCallback((element: HTMLVideoElement | null) => {
    screenVideo.current = element;
  }, []);
  const sources = useRef<RecordingSources>({ scene: () => ({ tiles: [], screen: null }), voices: () => [] });
  useEffect(() => {
    sources.current = {
      scene: () => ({
        tiles: [
          ...others.map((person) => ({
            video: videos.current.get(person.id) ?? null,
            cameraOn: person.cameraOn,
            nameLines: splitName(person.name),
            live: false,
          })),
          { video: yourVideo(), cameraOn: media.camOn, nameLines: yourNameLines, live: true },
        ],
        screen: screenVideo.current ? { video: screenVideo.current, label: '' } : null,
      }),
      voices: () => [...(media.micOn ? (media.stream?.getAudioTracks() ?? []) : []), ...call.remoteVoices()],
    };
  });
  const recorder = useRecording(code, sources, call.announceRecording);
  // The host may record anyone; others only themselves, while they are alone.
  const canRecord = isHost || others.length === 0;
  const { recording: recordingNow, stop: stopRecording } = recorder;
  useEffect(() => {
    if (recordingNow && !canRecord) void stopRecording('Recording stopped when someone joined: only the host records others.');
  }, [recordingNow, canRecord, stopRecording]);
  const voiceOf = useRemoteVoices(call.levelOf);
  // You sit last, after everyone on screen and the count of everyone who isn't, or float in a corner.
  const mine = plan.you ?? undefined;
  const floating = mine !== undefined && (self === 'float' || (layout === 'spotlight' && big !== null));

  useEffect(() => {
    reseat();
  }, [mine?.x, mine?.y, mine?.width, mine?.height, reseat]);

  // Dropping your floating tile sends it to the nearest corner; a tap that hardly moved leaves it be.
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  const dropSelf = (mover: HTMLElement, x: number, y: number) => {
    const from = dragFrom.current;
    dragFrom.current = null;
    mover.style.translate = '';
    if (!from || !mine) return;
    const by = { x: x - from.x, y: y - from.y };
    dragSeat(null);
    if (Math.hypot(by.x, by.y) < 6) return reseat();
    const corner = nearestCorner(area, mine.x + mine.width / 2 + by.x, mine.y + mine.height / 2 + by.y);
    if (corner === choice.corner) reseat();
    else choose({ corner });
  };

  const seatOf = (from: string | null): OverlaySeat | null => {
    if (from === null) return mine ? { rect: mine, cameraOn: media.camOn } : null;
    if (featured?.id === from && spotlight) return { rect: spotlight, cameraOn: featured.cameraOn };
    const index = shown.findIndex((person) => person.id === from);
    if (index >= 0 && seats[index]) return { rect: seats[index], cameraOn: shown[index]!.cameraOn };
    // Someone off screen reacts from the tile that counts them.
    return countSeat ? { rect: countSeat, cameraOn: false } : null;
  };

  // While the room closes nothing is said: what it would say is about a call that is already gone.
  const status =
    (phase === 'leaving' ? '' : undefined) ??
    (isHost && call.status === 'ended' ? (recorder.notice ?? YOU_ENDED) : STATUS_LINE[call.status]) ??
    (connected ? LINK_LINE[call.yourLink] : undefined) ??
    recorder.notice ??
    (call.mutedByHost ? 'The host muted your mic.' : others.length === 0 ? 'You’re the only one here.' : '');

  // Removed or refused just now: offered back for a few seconds, and always from the people list.
  const [away, setAway] = useState<TurnedAway[]>([]);
  useEffect(() => {
    if (away.length === 0) return;
    const timer = window.setTimeout(() => setAway((all) => all.slice(1)), UNDO_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [away]);
  const turnAway = (person: { id: string; name: string }, how: TurnedAway['how']) =>
    setAway((all) => [...all.filter((one) => one.id !== person.id), { ...person, how }]);
  const remove = (person: { id: string; name: string }) => {
    void removeParticipant(code, person.id).catch(() => undefined);
    turnAway(person, 'removed');
  };
  // Gone from the card and the list only once the server has it, so trying again at once gets in.
  const letBackIn = async (person: { id: string }) => {
    await letBack(code, person.id).catch(() => undefined);
    setAway((all) => all.filter((one) => one.id !== person.id));
  };

  // A running recording is saved before the call closes, never lost.
  const leaveRoom = async () => {
    await recorder.stop();
    await leave();
  };

  // Over for you (ended, removed, refused, locked out, or taken by another window): a recording is saved, the
  // camera goes off with the room, and the page says why. The host who ended it has already left for Home.
  const overFor = useRef(false);
  useEffect(() => {
    const status = call.status;
    if (overFor.current || !OVER.includes(status) || (isHost && status === 'ended')) return;
    overFor.current = true;
    const recorded = recorder.recording;
    void (async () => {
      await recorder.stop();
      onOver?.({ status: status as Over['status'], recorded });
      await leave({ goHome: false });
    })();
  }, [call.status, isHost, leave, onOver, recorder]);

  if (!meeting) return null;
  const hasMic = Boolean(media.stream?.getAudioTracks().length);
  const hasCamera = Boolean(media.stream?.getVideoTracks().length);
  const handsUp = call.handQueue.some((id) => id !== null);
  const canShare = connected && mounted && screenSharingSupported();
  const canBoard = Boolean(board) && connected;
  const canBlur = mounted && hasCamera && blurSupported();
  const showRecord = (canRecord && !OVER.includes(call.status) && call.status !== 'waiting') || recorder.recording;
  const canPopOut = mounted && pictureInPictureSupported() && connected;
  const { devices } = media;
  const canChooseDevices = devices.mic.length > 1 || devices.camera.length > 1 || devices.speaker.length > 1;
  // More holds popping out and your devices everywhere. A narrow or short screen's bar keeps the call's own
  // controls, and More takes people, the view, recording, sharing, the board, blur and the host's controls.
  const moreEverywhere = canPopOut || canChooseDevices;
  const moreWhenNarrow = connected || showRecord || canShare || canBlur || fullScreen.supported;
  const toggleRecording = () => void (recorder.recording ? recorder.stop() : recorder.start());
  const toggleSharing = () => void (call.yourScreen ? call.stopSharing() : call.shareScreen());

  return (
    <section
      className={styles.room}
      data-room=""
      data-leaving={phase === 'leaving'}
      data-panel={showChat || showPeople}
      aria-label="Meeting"
    >
      <header className={styles.top}>
        {call.status === 'connected' && (
          <div className={styles.actions}>
            {isHost && (
              <HostMenu
                className={styles.view}
                code={code}
                rules={rules}
                onRules={setRules}
                handsUp={handsUp}
                onEnded={others.length > 0 ? leaveRoom : undefined}
              />
            )}
            <Popover label="Layout" className={styles.view} panelClassName={styles.layoutPanel}>
              <LayoutPicker choice={choice} onChoose={choose} now={pickedNow} />
            </Popover>
            {fullScreen.supported && (
              <button
                type="button"
                className={styles.view}
                aria-pressed={fullScreen.on}
                title="Full screen (F)"
                onClick={fullScreen.toggle}
              >
                Full screen
              </button>
            )}
            {connected && (
              <button type="button" className={styles.view} aria-expanded={showPeople} onClick={() => togglePeople(!showPeople)}>
                People <span className={styles.count}>{others.length + 1}</span>
              </button>
            )}
            <CopyLinkButton />
          </div>
        )}
        <p className={styles.title}>
          <span className={styles.name}>{meeting.title.filter(Boolean).join(' ')}</span>
          {connected && <Elapsed />}
          {recorder.recording && <span className={styles.recording}>Recording</span>}
          {!recorder.recording && call.recordingBy && (
            <span className={styles.recording}>
              <span className={styles.recorder}>{call.recordingBy} is </span>recording
            </span>
          )}
        </p>
      </header>

      <div ref={gridRef} className={styles.grid}>
        {mine && (
          <div
            ref={seatRef}
            className={styles.seat}
            data-floating={floating}
            style={{ left: mine.x, top: mine.y, width: mine.width, height: mine.height }}
          />
        )}
        {spotlight && boardShown && board && (
          <BoardFrame
            key={boardRequest?.key ?? 'theirs'}
            rect={spotlight}
            origin={board}
            code={code}
            label={`Board · opened by ${call.boardBy && !boardOpening ? call.boardBy.name : 'you'}`}
            opening={boardOpening}
            link={boardRequest?.link ?? null}
            onOpen={onBoardOpen}
            levels={voicesForBoard}
            speaker={boardSpeaker}
          />
        )}
        {spotlight && sharer?.screen && (
          <ScreenTile
            rect={spotlight}
            remote={sharer.screen}
            label={`${sharer.name}’s screen`}
            onVideo={keepScreenVideo}
            onShape={setScreenAspect}
          />
        )}
        {spotlight && !sharer && call.yourScreen && (
          <ScreenTile
            rect={spotlight}
            local={call.yourScreen}
            label="Your screen"
            onVideo={keepScreenVideo}
            onShape={setScreenAspect}
          />
        )}
        {others.map((person) => {
          // Everyone keeps one tile, so moving into the big frame and back is a move, not a swap.
          const rect = person === featured ? spotlight : seats[shown.indexOf(person)];
          return rect ? (
            <RemoteTile
              key={person.id}
              person={person}
              rect={rect}
              voiceRef={voiceOf(person.id)}
              onVideo={(element) => (element ? videos.current.set(person.id, element) : videos.current.delete(person.id))}
              hostOf={isHost && call.status === 'connected' ? code : undefined}
              onRemove={() => remove(person)}
              handPlace={handPlace(person.id)}
              speaking={call.speakers.includes(person.id)}
              pinned={pinned === person.id}
              onPin={pins ? (pin) => setPinned(pin ? person.id : null) : undefined}
              corner={
                floating &&
                mine &&
                overlaps(cornerReach(rect), mine)
                  ? 'left'
                  : 'right'
              }
            />
          ) : null;
        })}
        {countSeat && (
          <button
            type="button"
            className={styles.overflow}
            style={{ left: countSeat.x, top: countSeat.y, width: countSeat.width, height: countSeat.height, ...tileVars(countSeat) }}
            aria-expanded={showPeople}
            aria-label={`${offScreen.length} more in the call. Show everyone`}
            onClick={() => togglePeople(!showPeople)}
          >
            <span className={styles.overflowNames}>{offScreen.map((person) => person.name).join(', ')}</span>
            <span className={styles.overflowCount}>+{offScreen.length}</span>
          </button>
        )}
        {/* Everyone is heard, on screen or not. */}
        {others.map((person) => (
          <RemoteVoice key={person.id} track={person.audio} speaker={media.speaker} />
        ))}
      </div>

      {/* What the room says to you is a tab cut into the top corner of your tile, as a shared screen's label
          is cut into its foot. Your floating tile is too small to hold it, so there it hangs off the tile's
          edge that faces the room, as wide as the tile. It is drawn over your own frame, which covers the room. */}
      {mine &&
        mounted &&
        createPortal(
          <p
            className={styles.note}
            data-hang={floating ? (choice.corner.startsWith('top') ? 'below' : 'above') : undefined}
            style={
              floating
                ? {
                    ...(choice.corner.startsWith('top')
                      ? { top: origin.y + mine.y + mine.height }
                      : { bottom: window.innerHeight - (origin.y + mine.y) }),
                    left: origin.x + mine.x,
                    width: mine.width,
                  }
                : { top: origin.y + mine.y, left: origin.x + mine.x, maxWidth: mine.width }
            }
            role="status"
          >
            {status}
          </p>,
          document.body,
        )}
      {/* Your floating tile can be dragged to any corner, or moved there with the arrow keys. */}
      {floating &&
        mine &&
        mounted &&
        createPortal(
          <button
            type="button"
            className={styles.mover}
            aria-label="Move your tile to another corner"
            style={{ left: origin.x + mine.x, top: origin.y + mine.y, width: mine.width, height: mine.height }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragFrom.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerMove={(event) => {
              if (!dragFrom.current) return;
              const by = { x: event.clientX - dragFrom.current.x, y: event.clientY - dragFrom.current.y };
              event.currentTarget.style.translate = `${by.x}px ${by.y}px`;
              dragSeat(by);
            }}
            onPointerUp={(event) => dropSelf(event.currentTarget, event.clientX, event.clientY)}
            onPointerCancel={(event) => dropSelf(event.currentTarget, event.clientX, event.clientY)}
            onKeyDown={(event) => {
              const [vertical, side] = choice.corner.split('-');
              const to: Record<string, Corner> = {
                ArrowUp: `top-${side}` as Corner,
                ArrowDown: `bottom-${side}` as Corner,
                ArrowLeft: `${vertical}-left` as Corner,
                ArrowRight: `${vertical}-right` as Corner,
              };
              if (!to[event.key]) return;
              event.preventDefault();
              choose({ corner: to[event.key] });
            }}
          />,
          document.body,
        )}

      {pip.floating &&
        createPortal(
          <PipView
            people={others}
            yourName={yourNameLines}
            yourStream={media.stream}
            micOn={media.micOn}
            camOn={media.camOn}
            onMic={() => media.setMic(!media.micOn)}
            onCam={() => media.setCam(!media.camOn)}
          />,
          pip.floating.document.body,
        )}
      {isHost && (
        <Knocks
          code={code}
          active={connected}
          refreshKey={`${call.knocks} ${rules.askToJoin}`}
          away={away}
          onRefuse={(person) => turnAway(person, 'refused')}
          onLetBack={letBackIn}
        />
      )}
      {showChat && (
        <ChatPanel
          messages={call.messages}
          onSend={call.sendChat}
          onClose={() => toggleChat(false)}
          board={canOpenBoard && board ? { origin: board, open: openBoard } : null}
        />
      )}
      {pickerAt && board && <BoardPicker at={pickerAt} origin={board} onOpen={openBoard} onClose={() => setPickerAt(null)} />}
      {showPeople && (
        <PeoplePanel
          you={{ name: yourNameLines.filter(Boolean).join(' '), micOn: media.micOn, handRaised: call.yourHand, handPlace: handPlace(null) }}
          people={others}
          handPlace={handPlace}
          voiceOf={voiceOf}
          hostOf={isHost ? code : undefined}
          pinned={pinned}
          onPin={pins ? setPinned : undefined}
          onRemove={isHost ? remove : undefined}
          onLetBack={letBackIn}
          onClose={() => togglePeople(false)}
        />
      )}

      {phase === 'room' && (
        <RoomOverlay
          origin={origin}
          reactions={call.reactions}
          seatOf={seatOf}
          yourHandRaised={call.yourHand}
          yourHandPlace={handPlace(null)}
        />
      )}

      <footer className={styles.controls}>
        <div className={styles.toggles}>
          <ToggleButton
            label="Mic"
            on={media.micOn}
            iconOn={<MicIcon />}
            iconOff={<MicOffIcon />}
            onToggle={() => media.setMic(!media.micOn)}
            disabled={!hasMic}
            shortcut="Ctrl D"
            compact
          />
          <ToggleButton
            label="Camera"
            on={media.camOn}
            iconOn={<CameraIcon />}
            iconOff={<CameraOffIcon />}
            onToggle={() => media.setCam(!media.camOn)}
            disabled={!hasCamera}
            shortcut="Ctrl E"
            compact
          />
          {canBlur && (
            <span className={styles.wide}>
              <ToggleButton
                label="Blur"
                on={media.blur}
                iconOn={<BlurIcon />}
                iconOff={<BlurOffIcon />}
                onToggle={() => media.setBlur(!media.blur)}
                compact
              />
            </span>
          )}
          {connected && <ReactionTray onReact={call.sendReaction} handRaised={call.yourHand} onHand={call.raiseHand} />}
          {connected && (
            <button
              type="button"
              className={styles.record}
              aria-expanded={showChat}
              aria-label={unread ? `Chat, ${unread} unread` : 'Chat'}
              onClick={() => toggleChat(!showChat)}
            >
              <ChatIcon />
              <span className={styles.recordLabel}>Chat</span>
              {unread > 0 && <span className={styles.unread}>{unread}</span>}
            </button>
          )}
          {canShare && (
            <span className={styles.wide}>
              <button type="button" className={styles.record} aria-pressed={Boolean(call.yourScreen)} onClick={toggleSharing}>
                <ScreenIcon />
                <span className={styles.recordLabel}>{call.yourScreen ? 'Stop sharing' : 'Share screen'}</span>
              </button>
            </span>
          )}
          {canBoard && (
            <span className={styles.wide}>
              <button
                type="button"
                className={styles.record}
                aria-pressed={boardShown}
                aria-expanded={pickerAt !== null}
                disabled={!canOpenBoard}
                onClick={(event) => pickBoard(event.currentTarget)}
              >
                <BoardIcon />
                <span className={styles.recordLabel}>{boardOpening ? 'Close board' : 'Board'}</span>
              </button>
            </span>
          )}
          {showRecord && (
            <span className={styles.wide}>
              <button type="button" className={styles.record} aria-pressed={recorder.recording} onClick={toggleRecording}>
                <RecordIcon />
                <span className={styles.recordLabel}>
                  {recorder.recording && recorder.startedAt ? (
                    <>
                      Stop recording <Elapsed from={recorder.startedAt.getTime()} className={styles.recordTime} />
                    </>
                  ) : (
                    'Record'
                  )}
                </span>
              </button>
            </span>
          )}
          {(moreEverywhere || moreWhenNarrow) && (
            <span className={moreEverywhere ? undefined : styles.narrow}>
              <Popover
                label={
                  <>
                    <MoreIcon />
                    <span className={styles.recordLabel}>More</span>
                  </>
                }
                ariaLabel="More"
                className={styles.record}
              >
                <span className={styles.narrow}>
                  <LayoutPicker choice={choice} onChoose={choose} now={pickedNow} />
                  <hr />
                  {connected && (
                    <button type="button" aria-expanded={showPeople} onClick={() => togglePeople(!showPeople)}>
                      People <span>{others.length + 1}</span>
                    </button>
                  )}
                  {connected && <CopyLinkButton className={styles.menuCopy} />}
                  {fullScreen.supported && (
                    <button type="button" role="switch" aria-checked={fullScreen.on} onClick={fullScreen.toggle}>
                      Full screen <span>{fullScreen.on ? 'On' : 'Off'}</span>
                    </button>
                  )}
                  {showRecord && (
                    <button type="button" aria-pressed={recorder.recording} onClick={toggleRecording}>
                      {recorder.recording ? 'Stop recording' : 'Record'}
                    </button>
                  )}
                  {canShare && (
                    <button type="button" aria-pressed={Boolean(call.yourScreen)} onClick={toggleSharing}>
                      {call.yourScreen ? 'Stop sharing' : 'Share screen'}
                    </button>
                  )}
                  {canBoard && (
                    <button type="button" aria-pressed={boardShown} disabled={!canOpenBoard} data-dismiss onClick={() => pickBoard(null)}>
                      {boardOpening ? 'Close board' : 'Board'}
                    </button>
                  )}
                  {canBlur && (
                    <button type="button" role="switch" aria-checked={media.blur} onClick={() => media.setBlur(!media.blur)}>
                      Blur background <span>{media.blur ? 'On' : 'Off'}</span>
                    </button>
                  )}
                </span>
                {canPopOut && (
                  <button
                    type="button"
                    aria-pressed={Boolean(pip.floating)}
                    onClick={() => (pip.floating ? pip.floating.close() : void pip.open())}
                  >
                    Pop out
                  </button>
                )}
                {canChooseDevices && (
                  <div className={styles.devices} role="group" aria-label="Devices">
                    <DevicePicker
                      label="Mic"
                      devices={devices.mic}
                      chosen={media.chosen.mic}
                      onChoose={(id) => void media.choose('mic', id)}
                    />
                    <DevicePicker
                      label="Camera"
                      devices={devices.camera}
                      chosen={media.chosen.camera}
                      onChoose={(id) => void media.choose('camera', id)}
                    />
                    <DevicePicker
                      label="Speaker"
                      devices={devices.speaker}
                      chosen={media.speaker ?? devices.speaker[0]?.deviceId ?? null}
                      onChoose={media.setSpeaker}
                    />
                  </div>
                )}
                {isHost && connected && (
                  <span className={styles.narrow}>
                    <hr />
                    <HostControls
                      code={code}
                      rules={rules}
                      onRules={setRules}
                      handsUp={handsUp}
                      onEnded={others.length > 0 ? leaveRoom : undefined}
                    />
                  </span>
                )}
              </Popover>
            </span>
          )}
        </div>
        <button type="button" className={styles.leave} aria-label="Leave" onClick={() => void leaveRoom()}>
          <LeaveIcon size={18} />
          <span className={styles.leaveLabel}>Leave</span>
        </button>
      </footer>
    </section>
  );
}

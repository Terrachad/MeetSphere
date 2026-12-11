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
import { ToggleButton } from '@/components/ToggleButton';
import { useMounted } from '@/components/useMounted';
import { useCall } from '@/features/call/CallProvider';
import { layoutTiles, layoutWithSpotlight, type Rect } from '@/features/call/tile-layout';
import { blurSupported } from '@/features/call/useLocalMedia';
import type { CallStatus, YourLink } from '@/features/call/useCallRoom';
import { smoothLevel } from '@/features/call/useVoiceLevel';
import { formatElapsed } from '@/lib/time';
import styles from './Room.module.css';
import { RemoteTile } from './RemoteTile';
import { ScreenTile } from './ScreenTile';
import { BoardFrame } from './BoardFrame';
import { BoardPicker } from './BoardPicker';
import { ChatPanel } from './ChatPanel';
import { PeoplePanel } from './PeoplePanel';
import { HostControls, HostMenu, Popover } from './HostMenu';
import { Knocks } from './Knocks';
import { PipView } from './PipView';
import { pictureInPictureSupported, usePictureInPicture } from './usePictureInPicture';
import { ReactionTray } from './ReactionTray';
import { RoomOverlay, type OverlaySeat } from './RoomOverlay';
import { useRecording, type RecordingSources } from './useRecording';
import { splitName } from '@/lib/names';

const COPIED_FOR_MS = 1400;

const STATUS_LINE: Partial<Record<CallStatus, string>> = {
  connecting: 'Connecting…',
  waiting: 'Waiting for the host to let you in.',
  refused: 'The host didn’t let you in.',
  locked: 'The host has locked this meeting.',
  failed: 'Couldn’t connect to the call. Only you can see this.',
  replaced: 'You joined this meeting from another window, so this one left the call.',
  removed: 'The host removed you from the call.',
  ended: 'The host ended the meeting.',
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
const OVER: CallStatus[] = ['refused', 'locked', 'replaced', 'removed', 'ended'];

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

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className={styles.elapsed}>{formatElapsed(now - since)}</span>;
}

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };
  return (
    <button type="button" className={styles.copy} onClick={() => void copy()}>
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

/**
 * Everyone's place in the grid, and the big frame's when there is one: a shared screen, at its own
 * shape, or a pinned or speaking person. Your camera frame is the stage, which travels onto the last seat.
 */
function useSeats(count: number, withSpotlight: boolean, spotlightAspect: number | undefined) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{ seats: Rect[]; spotlight: Rect | null; origin: { x: number; y: number } }>({
    seats: [],
    spotlight: null,
    origin: { x: 0, y: 0 },
  });

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const { left, top, width, height } = grid.getBoundingClientRect();
      const area = { x: 0, y: 0, width, height };
      const origin = { x: left, y: top };
      setLayout(
        withSpotlight
          ? { ...layoutWithSpotlight(count, area, undefined, spotlightAspect), origin }
          : { seats: layoutTiles(count, area), spotlight: null, origin },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [count, withSpotlight, spotlightAspect]);

  return { gridRef, ...layout };
}

type RoomProps = {
  code: string;
  isHost: boolean;
  rules: MeetingRules;
  /** xDocs' address, when a board can be opened in the call. */
  board: string | null;
};

/** A board in the big frame is wider than tall, like the boards people make in xDocs. */
const BOARD_ASPECT = 16 / 10;

export function Room({ code, isHost, rules: initialRules, board }: RoomProps) {
  const { phase, meeting, media, joinedAt, leave, seatRef, call, reseat, yourVideo, yourNameLines } = useCall();
  const others = call.people;
  const sharer = others.find((person) => person.screen);
  const screenShared = Boolean(sharer || call.yourScreen);
  const [screenAspect, setScreenAspect] = useState<number>();
  // A shared screen takes the big frame first, then whoever you pinned, then, in speaker view, whoever talks.
  const [pinned, setPinned] = useState<string | null>(null);
  const [speakerView, setSpeakerView] = useState(false);
  const speaker = useHeldSpeaker(speakerView ? (call.speakers[0] ?? null) : null);
  // A board you are opening shows for you first; everyone else sees it once xDocs has it open for you.
  // What you asked to open for everyone: the meeting's own board, or a pasted xDocs link. Each request gets
  // a fresh frame; everyone else's follows once xDocs has it open for you.
  const [boardRequest, setBoardRequest] = useState<{ link: string | null; key: number } | null>(null);
  const [boardAnnounced, setBoardAnnounced] = useState(false);
  const [pickerAt, setPickerAt] = useState<{ left: number; bottom: number } | null>(null);
  const boardOpening = boardRequest !== null;
  const boardShown = Boolean(board) && call.status === 'connected' && !screenShared && (boardOpening || call.boardBy !== null);
  const featured =
    screenShared || boardShown
    ? null
    : (others.find((person) => person.id === pinned) ??
      (speakerView ? others.find((person) => person.id === speaker) : undefined) ??
      null);
  const strip = featured ? others.filter((person) => person !== featured) : others;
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
  const { gridRef, seats, spotlight, origin } = useSeats(
    strip.length + 1,
    screenShared || boardShown || featured !== null,
    screenShared ? screenAspect : boardShown ? BOARD_ASPECT : undefined,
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
  // You sit last, after everyone already here.
  const mine = seats[strip.length];

  useEffect(() => {
    reseat();
  }, [mine?.x, mine?.y, mine?.width, mine?.height, reseat]);

  const seatOf = (from: string | null): OverlaySeat | null => {
    if (from === null) return mine ? { rect: mine, cameraOn: media.camOn } : null;
    if (featured?.id === from && spotlight) return { rect: spotlight, cameraOn: featured.cameraOn };
    const index = strip.findIndex((person) => person.id === from);
    return seats[index] ? { rect: seats[index], cameraOn: strip[index]!.cameraOn } : null;
  };

  // A running recording is saved before the call closes, never lost.
  const leaveRoom = async () => {
    await recorder.stop();
    await leave();
  };

  if (!meeting) return null;
  const hasMic = Boolean(media.stream?.getAudioTracks().length);
  const hasCamera = Boolean(media.stream?.getVideoTracks().length);
  const handsUp = call.handQueue.some((id) => id !== null);
  const canShare = connected && mounted && screenSharingSupported();
  const canBoard = Boolean(board) && connected;
  const canBlur = mounted && hasCamera && blurSupported();
  const showRecord = (canRecord && !OVER.includes(call.status) && call.status !== 'waiting') || recorder.recording;
  // A phone's bar keeps the call's own controls; people, recording, sharing, blur and the host's controls go in More.
  const moreOnPhone = connected || showRecord || canShare || canBlur;
  const toggleRecording = () => void (recorder.recording ? recorder.stop() : recorder.start());
  const toggleSharing = () => void (call.yourScreen ? call.stopSharing() : call.shareScreen());

  return (
    <section className={styles.room} data-leaving={phase === 'leaving'} data-panel={showChat || showPeople} aria-label="Meeting">
      <header className={styles.top}>
        <p className={styles.title}>
          <b>{meeting.title.join(' ')}</b>
          {joinedAt && <Elapsed since={joinedAt} />}
          {recorder.recording && <span className={styles.recording}>Recording</span>}
          {!recorder.recording && call.recordingBy && <span className={styles.recording}>{call.recordingBy} is recording</span>}
        </p>
        {call.status === 'connected' && (
          <div className={styles.actions}>
            {isHost && (
              <HostMenu
                code={code}
                rules={rules}
                onRules={setRules}
                handsUp={handsUp}
                onEnded={others.length > 0 ? leaveRoom : undefined}
              />
            )}
            {mounted && pictureInPictureSupported() && (
              <button
                type="button"
                className={styles.view}
                aria-pressed={Boolean(pip.floating)}
                onClick={() => (pip.floating ? pip.floating.close() : void pip.open())}
              >
                Pop out
              </button>
            )}
            {others.length > 0 && (
              <button
                type="button"
                className={styles.view}
                aria-pressed={speakerView}
                onClick={() => setSpeakerView(!speakerView)}
              >
                Speaker view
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
      </header>

      <div ref={gridRef} className={styles.grid}>
        {mine && (
          <div
            ref={seatRef}
            className={styles.seat}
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
          const rect = person === featured ? spotlight : seats[strip.indexOf(person)];
          return rect ? (
            <RemoteTile
              key={person.id}
              person={person}
              rect={rect}
              voiceRef={voiceOf(person.id)}
              onVideo={(element) => (element ? videos.current.set(person.id, element) : videos.current.delete(person.id))}
              hostOf={isHost && call.status === 'connected' ? code : undefined}
              handPlace={handPlace(person.id)}
              pinned={pinned === person.id}
              onPin={(pin) => setPinned(pin ? person.id : null)}
            />
          ) : null;
        })}
        {mine && (
          <p className={styles.alone} style={{ top: mine.y + mine.height + 14, left: mine.x }} role="status">
            {(isHost && call.status === 'ended' ? (recorder.notice ?? YOU_ENDED) : STATUS_LINE[call.status]) ??
              (connected ? LINK_LINE[call.yourLink] : undefined) ??
              recorder.notice ??
              (call.mutedByHost ? 'The host muted your mic.' : others.length === 0 ? 'You’re the only one here.' : '')}
          </p>
        )}
      </div>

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
      {isHost && <Knocks code={code} active={connected} refreshKey={`${call.knocks} ${rules.askToJoin}`} />}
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
                      Stop recording <Elapsed since={recorder.startedAt.getTime()} />
                    </>
                  ) : (
                    'Record'
                  )}
                </span>
              </button>
            </span>
          )}
          {moreOnPhone && (
            <span className={styles.narrow}>
              <Popover label={<MoreIcon />} ariaLabel="More" className={styles.record}>
                {connected && (
                  <button type="button" aria-expanded={showPeople} onClick={() => togglePeople(!showPeople)}>
                    People <span>{others.length + 1}</span>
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
                  <button type="button" aria-pressed={boardShown} disabled={!canOpenBoard} onClick={() => pickBoard(null)}>
                    {boardOpening ? 'Close board' : 'Board'}
                  </button>
                )}
                {canBlur && (
                  <button type="button" role="switch" aria-checked={media.blur} onClick={() => media.setBlur(!media.blur)}>
                    Blur background <span>{media.blur ? 'On' : 'Off'}</span>
                  </button>
                )}
                {isHost && connected && (
                  <>
                    <hr />
                    <HostControls
                      code={code}
                      rules={rules}
                      onRules={setRules}
                      handsUp={handsUp}
                      onEnded={others.length > 0 ? leaveRoom : undefined}
                    />
                  </>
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

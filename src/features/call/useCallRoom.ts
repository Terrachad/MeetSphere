'use client';

import type {
  ConnectionQuality,
  DisconnectReason,
  LocalTrackPublication,
  RemoteParticipant,
  RemoteTrack,
  Room,
} from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_REACTIONS_SHOWN, REACTION_SHOWN_MS, type Reaction } from '@/lib/reactions';
import { admissionStatus, getCallPass } from '@/server/meeting-actions';
import {
  CHAT_MAX,
  CHAT_TOPIC,
  encodeSignal,
  HOST_TOPIC,
  hasNews,
  NOTHING_TO_SAY,
  readChat,
  readHostNotice,
  readReaction,
  readState,
  REACTION_TOPIC,
  STATE_TOPIC,
  type PersonState,
} from './signals';

/**
 * solo: no call service configured, the room is you alone.
 * waiting: the host asks people to wait, and hasn't let you in yet. refused: they said no. locked: nobody new gets in.
 * replaced: the same account joined this meeting somewhere else, which ends this connection.
 * removed, ended: the host took you out of the call, or ended it for everyone.
 */
export type CallStatus =
  | 'solo'
  | 'waiting'
  | 'refused'
  | 'locked'
  | 'connecting'
  | 'connected'
  | 'failed'
  | 'replaced'
  | 'removed'
  | 'ended';

/** How often someone waiting asks whether they have been let in: often at first, then less. */
const ADMISSION_CHECK_MS = 2500;
const ADMISSION_CHECK_LATER_MS = 10_000;
const ADMISSION_EAGER_FOR_MS = 60_000;

/** What the room says when the server gives no call pass. */
const WHEN_REFUSED: Partial<Record<string, CallStatus>> = {
  'calls-off': 'solo',
  waiting: 'waiting',
  refused: 'refused',
  locked: 'locked',
};

type LiveKit = typeof import('livekit-client');
let livekit: LiveKit | null = null;

/** The call library loads when a call is on its way, not with every page: Home never needs it. */
export async function loadLiveKit(): Promise<LiveKit> {
  livekit ??= await import('livekit-client');
  return livekit;
}

/** The library, for code that only runs inside a call, so after loadLiveKit has finished. */
function lk(): LiveKit {
  if (!livekit) throw new Error('The call library is not loaded yet.');
  return livekit;
}

function endingFor(reason: DisconnectReason | undefined): CallStatus {
  const { DisconnectReason: Reason } = lk();
  if (reason === Reason.DUPLICATE_IDENTITY) return 'replaced';
  if (reason === Reason.PARTICIPANT_REMOVED) return 'removed';
  if (reason === Reason.ROOM_DELETED) return 'ended';
  return 'failed';
}

export type RemotePerson = {
  id: string;
  name: string;
  video: RemoteTrack | null;
  audio: RemoteTrack | null;
  cameraOn: boolean;
  micOn: boolean;
  screen: RemoteTrack | null;
  handRaised: boolean;
  /** Their connection is poor or lost: what they send arrives late or not at all. */
  weak: boolean;
};

/** Your own link to the call: fine, poor, or dropped and being rejoined. */
export type YourLink = 'good' | 'weak' | 'reconnecting';

const isWeak = (quality: ConnectionQuality) => {
  const { ConnectionQuality: Quality } = lk();
  return quality === Quality.Poor || quality === Quality.Lost;
};

/** A reaction on screen. `from` is the sender's id, or null for your own. */
export type ShownReaction = { key: number; from: string | null; reaction: Reaction };

/** A chat message in this call. `from` is the sender's id, or null for your own; `at` is when it arrived. */
export type ChatMessage = { id: string; from: string | null; name: string; text: string; at: number };

/** What someone told us about themselves, and when we heard their hand go up, for the order hands are taken in. */
type HeardState = PersonState & { handAt: number | null };

/** Chat is kept only for the call, and only this much of it. */
const CHAT_KEPT = 200;

function send(room: Room, topic: string, payload: Uint8Array<ArrayBuffer>, to?: string[]) {
  return room.localParticipant.publishData(payload, { reliable: true, topic, destinationIdentities: to });
}

function describe(participant: RemoteParticipant): RemotePerson {
  const { Track } = lk();
  const camera = participant.getTrackPublication(Track.Source.Camera);
  const mic = participant.getTrackPublication(Track.Source.Microphone);
  const cameraOn = Boolean(camera?.track && !camera.isMuted);
  const screen = participant.getTrackPublication(Track.Source.ScreenShare);
  return {
    id: participant.identity,
    name: participant.name || 'Guest',
    video: cameraOn ? (camera!.track as RemoteTrack) : null,
    audio: (mic?.track as RemoteTrack | undefined) ?? null,
    cameraOn,
    micOn: Boolean(mic?.track && !mic.isMuted),
    screen: (screen?.track as RemoteTrack | undefined) ?? null,
    handRaised: false,
    weak: isWeak(participant.connectionQuality),
  };
}

/**
 * For signalling whose failure changes nothing: leaving, or telling others a track is muted. A page that
 * is closing aborts these requests, and the track itself is already switched off locally.
 */
function quietly(promise: Promise<unknown> | undefined) {
  void promise?.catch(() => undefined);
}

const peopleEvents = ({ RoomEvent }: LiveKit) =>
  [
    RoomEvent.ParticipantConnected,
    RoomEvent.ParticipantDisconnected,
    RoomEvent.TrackSubscribed,
    RoomEvent.TrackUnsubscribed,
    RoomEvent.TrackUnpublished,
    RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted,
    RoomEvent.ParticipantNameChanged,
  ] as const;

/** One meeting's call: connects with a pass from the server, publishes your own camera and mic, lists everyone else. */
/** `onMutedByHost` runs when the host mutes your mic, so the toggle can follow. */
export function useCallRoom(
  media: { micOn: boolean; camOn: boolean; stream: MediaStream | null },
  onMutedByHost: () => void,
) {
  const roomRef = useRef<Room | null>(null);
  const published = useRef<{ mic?: LocalTrackPublication; camera?: LocalTrackPublication }>({});
  const [status, setStatus] = useState<CallStatus>('solo');
  const [yourLink, setYourLink] = useState<YourLink>('good');
  const [participants, setPeople] = useState<RemotePerson[]>([]);
  const [yourScreen, setYourScreen] = useState<MediaStreamTrack | null>(null);
  // What everyone else has told us about themselves, and what we tell them.
  const [states, setStates] = useState<ReadonlyMap<string, HeardState>>(new Map());
  const yourState = useRef<PersonState>(NOTHING_TO_SAY);
  const [yourHandAt, setYourHandAt] = useState<number | null>(null);
  const [reactions, setReactions] = useState<ShownReaction[]>([]);
  // Everyone else who is talking right now, loudest first.
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Raised each time someone knocks, so the host looks again at who is waiting.
  const [knocks, setKnocks] = useState(0);
  // The meeting you are waiting to be let into, cleared when you leave.
  const waitingFor = useRef<string | null>(null);
  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((all) => [...all.slice(-(CHAT_KEPT - 1)), message]);
  }, []);
  const reactionKey = useRef(0);
  const wanted = useRef(media);
  useEffect(() => {
    wanted.current = media;
  }, [media]);

  /** Puts a reaction on screen for a moment; a burst of them keeps only the newest. */
  const show = useCallback((from: string | null, reaction: Reaction) => {
    const key = ++reactionKey.current;
    setReactions((shown) => [...shown.slice(-(MAX_REACTIONS_SHOWN - 1)), { key, from, reaction }]);
    window.setTimeout(() => setReactions((shown) => shown.filter((item) => item.key !== key)), REACTION_SHOWN_MS);
  }, []);

  /** Tells everyone in the call what changed about you. */
  const tell = useCallback((change: Partial<PersonState>) => {
    yourState.current = { ...yourState.current, ...change };
    const room = roomRef.current;
    if (room) quietly(send(room, STATE_TOPIC, encodeSignal(yourState.current)));
  }, []);

  const announceRecording = useCallback((recording: boolean) => tell({ recording }), [tell]);
  const announceBoard = useCallback((board: boolean) => tell({ board }), [tell]);

  const raiseHand = useCallback(
    (up: boolean) => {
      setYourHandAt(up ? Date.now() : null);
      tell({ hand: up });
    },
    [tell],
  );

  const sharing = useRef<{ track: MediaStreamTrack; publication: LocalTrackPublication } | null>(null);
  const stopSharing = useCallback(() => {
    const current = sharing.current;
    if (!current) return;
    sharing.current = null;
    if (current.publication.track) quietly(roomRef.current?.localParticipant.unpublishTrack(current.publication.track));
    current.track.stop();
    setYourScreen(null);
  }, []);

  /** Clears everything about the call that just ended, however it ended. */
  const forget = useCallback(() => {
    stopSharing();
    roomRef.current = null;
    published.current = {};
    yourState.current = NOTHING_TO_SAY;
    setPeople([]);
    setStates(new Map());
    setYourHandAt(null);
    setReactions([]);
    setSpeakers([]);
    setMessages([]);
    setYourLink('good');
    waitingFor.current = null;
  }, [stopSharing]);

  const refreshPeople = useCallback(() => {
    const room = roomRef.current;
    setPeople(room ? [...room.remoteParticipants.values()].map(describe) : []);
  }, []);

  /** Asks every few seconds whether the host has let you in, until they answer or you leave. */
  const untilLetIn = useCallback(async (code: string) => {
    const since = Date.now();
    while (waitingFor.current === code) {
      const wait = Date.now() - since < ADMISSION_EAGER_FOR_MS ? ADMISSION_CHECK_MS : ADMISSION_CHECK_LATER_MS;
      await new Promise((settle) => window.setTimeout(settle, wait));
      if (waitingFor.current !== code) return 'left';
      const now = await admissionStatus(code).catch(() => 'waiting' as const);
      if (now === 'waiting' || now === 'too-many') continue;
      waitingFor.current = null;
      if (now !== 'in') setStatus(now);
      return now;
    }
    return 'left';
  }, []);

  // Joining once let in runs the same connection again; a ref lets it reach itself.
  const reconnect = useRef<(code: string, stream: MediaStream | null) => Promise<CallStatus>>(async () => 'failed');

  /** Couldn't get into the call at all, for whatever reason: said as such, never as an empty room. */
  const fail = useCallback(() => setStatus('failed'), []);

  const connect = useCallback(
    async (code: string, stream: MediaStream | null): Promise<CallStatus> => {
      const pass = await getCallPass(code).catch(() => ({ error: 'unreachable' as const }));
      if ('error' in pass) {
        if (pass.error === 'waiting') {
          waitingFor.current = code;
          void untilLetIn(code).then((decision) => {
            if (decision === 'in') void reconnect.current(code, stream);
          });
        }
        const outcome = WHEN_REFUSED[pass.error] ?? 'failed';
        setStatus(outcome);
        return outcome;
      }

      setStatus('connecting');
      const library = await loadLiveKit();
      const { Room, RoomEvent, Track } = library;
      // Your camera and mic belong to the page, not the call: when the host ends the meeting they stay on
      // until you leave, rather than going dark under a toggle that still says on.
      const room = new Room({ adaptiveStream: true, dynacast: true, stopLocalTrackOnUnpublish: false });
      roomRef.current = room;
      for (const event of peopleEvents(library)) room.on(event, refreshPeople);
      room.on(RoomEvent.Disconnected, (reason) => {
        if (roomRef.current !== room) return; // we left on purpose
        forget();
        setStatus(endingFor(reason));
      });
      // LiveKit rejoins by itself after a drop; meanwhile you are told, rather than left looking at a still room.
      room.on(RoomEvent.Reconnecting, () => setYourLink('reconnecting'));
      room.on(RoomEvent.Reconnected, () => setYourLink(isWeak(room.localParticipant.connectionQuality) ? 'weak' : 'good'));
      room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (participant === room.localParticipant) {
          setYourLink((link) => (link === 'reconnecting' ? link : isWeak(quality) ? 'weak' : 'good'));
        } else refreshPeople();
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (active) => {
        setSpeakers(active.filter((speaker) => speaker !== room.localParticipant).map((speaker) => speaker.identity));
      });
      room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        // Only the server sends without a sender, on the host's behalf.
        if (!participant) {
          const notice = topic === HOST_TOPIC ? readHostNotice(payload) : null;
          if (notice && 'lowerHands' in notice && yourState.current.hand) raiseHand(false);
          if (notice && 'knock' in notice) setKnocks((count) => count + 1);
          return;
        }
        const state = topic === STATE_TOPIC ? readState(payload) : null;
        if (state) {
          setStates((all) => {
            const before = all.get(participant.identity);
            const handAt = state.hand ? (before?.handAt ?? Date.now()) : null;
            return new Map(all).set(participant.identity, { ...state, handAt });
          });
        }
        const reaction = topic === REACTION_TOPIC ? readReaction(payload) : null;
        if (reaction) show(participant.identity, reaction);
        const chat = topic === CHAT_TOPIC ? readChat(payload) : null;
        if (chat) addMessage({ ...chat, from: participant.identity, name: participant.name || 'Guest', at: Date.now() });
      });
      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        setStates((all) => {
          const next = new Map(all);
          next.delete(participant.identity);
          return next;
        });
      });
      // Someone who joins while you record, or with your hand up, is told straight away.
      room.on(RoomEvent.ParticipantConnected, (participant) => {
        if (hasNews(yourState.current)) {
          quietly(send(room, STATE_TOPIC, encodeSignal(yourState.current), [participant.identity]));
        }
      });
      room.on(RoomEvent.TrackMuted, (publication, participant) => {
        const yourMic = participant === room.localParticipant && publication.source === Track.Source.Microphone;
        if (yourMic && wanted.current.micOn) onMutedByHost();
      });

      try {
        await room.connect(pass.url, pass.token);
        for (const track of stream?.getTracks() ?? []) {
          const camera = track.kind === 'video';
          const publication = await room.localParticipant.publishTrack(track, {
            source: camera ? Track.Source.Camera : Track.Source.Microphone,
          });
          // Publishing switches a track back on, so a camera or mic turned off in the lobby is muted again here
          // from the toggle's state, never from the track's.
          if (!(camera ? wanted.current.camOn : wanted.current.micOn)) await publication.mute();
          published.current[camera ? 'camera' : 'mic'] = publication;
        }
        setStatus('connected');
        refreshPeople();
        return 'connected';
      } catch {
        roomRef.current = null;
        quietly(room.disconnect(false));
        setStatus('failed');
        return 'failed';
      }
    },
    [addMessage, forget, onMutedByHost, raiseHand, refreshPeople, show, untilLetIn],
  );
  useEffect(() => {
    reconnect.current = connect;
  }, [connect]);

  /** Shares a screen, window or tab the person picks. Stopping from the browser's own bar ends it too. */
  const shareScreen = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
    } catch {
      return; // they closed the picker
    }
    const [track] = display.getVideoTracks();
    if (!track) return;
    track.addEventListener('ended', stopSharing, { once: true });
    const publication = await room.localParticipant.publishTrack(track, { source: lk().Track.Source.ScreenShare });
    sharing.current = { track, publication };
    setYourScreen(track);
  }, [stopSharing]);

  /** Leaves the call. Your own tracks keep running; the camera is released by whoever owns it. */
  const disconnect = useCallback(() => {
    const room = roomRef.current;
    forget();
    setStatus('solo');
    quietly(room?.disconnect(false));
  }, [forget]);

  const sendReaction = useCallback(
    (reaction: Reaction) => {
      show(null, reaction);
      const room = roomRef.current;
      if (room) quietly(send(room, REACTION_TOPIC, encodeSignal({ reaction })));
    },
    [show],
  );

  const sendChat = useCallback(
    (text: string) => {
      const line = { id: crypto.randomUUID(), text: text.trim().slice(0, CHAT_MAX) };
      if (!line.text) return;
      addMessage({ ...line, from: null, name: 'You', at: Date.now() });
      const room = roomRef.current;
      if (room) quietly(send(room, CHAT_TOPIC, encodeSignal({ chat: line })));
    },
    [addMessage],
  );

  const people = useMemo(
    () => participants.map((person) => ({ ...person, handRaised: states.get(person.id)?.hand ?? false })),
    [participants, states],
  );
  /** Raised hands in the order they went up: ids, and null for yours. */
  const handQueue = useMemo(() => {
    const hands: [string | null, number][] = participants.flatMap((person) => {
      const at = states.get(person.id)?.handAt;
      return at ? [[person.id, at] as [string, number]] : [];
    });
    if (yourHandAt) hands.push([null, yourHandAt]);
    return hands.sort((a, b) => a[1] - b[1]).map(([id]) => id);
  }, [participants, states, yourHandAt]);
  /** The name of whoever is recording this call, when it isn't you. */
  const recordingBy = useMemo(
    () => participants.find((person) => states.get(person.id)?.recording)?.name ?? null,
    [participants, states],
  );
  /** Whoever else has a board open in the call; it shows for everyone until they close it or leave. */
  const boardBy = useMemo(() => {
    const opener = participants.find((person) => states.get(person.id)?.board);
    return opener ? { id: opener.id, name: opener.name } : null;
  }, [participants, states]);

  /** Everyone else's microphone, for mixing into a recording. */
  const remoteVoices = useCallback((): MediaStreamTrack[] => {
    const room = roomRef.current;
    if (!room) return [];
    return [...room.remoteParticipants.values()].flatMap((participant) => {
      const track = participant.getTrackPublication(lk().Track.Source.Microphone)?.track;
      return track ? [track.mediaStreamTrack] : [];
    });
  }, []);

  const levelOf = useCallback((id: string) => roomRef.current?.remoteParticipants.get(id)?.audioLevel ?? 0, []);
  const yourLevel = useCallback(() => roomRef.current?.localParticipant.audioLevel ?? 0, []);

  // Blurring your background or choosing another camera mid-call swaps the picture everyone gets, and
  // choosing another mic swaps your voice, without leaving the call.
  const outgoing = media.stream?.getVideoTracks()[0] ?? null;
  useEffect(() => {
    const camera = published.current.camera?.track;
    if (camera && outgoing && camera.mediaStreamTrack !== outgoing) quietly(camera.replaceTrack(outgoing, true));
  }, [outgoing]);
  const outgoingVoice = media.stream?.getAudioTracks()[0] ?? null;
  useEffect(() => {
    const mic = published.current.mic;
    if (!mic?.track || !outgoingVoice || mic.track.mediaStreamTrack === outgoingVoice) return;
    const track = mic.track;
    // The new mic starts as the toggle says, whatever state the old one was left in.
    quietly(track.replaceTrack(outgoingVoice, true).then(() => (wanted.current.micOn ? mic.unmute() : mic.mute())));
  }, [outgoingVoice]);

  // Muting through the publication tells everyone else, so they see a name tag rather than a frozen picture.
  useEffect(() => {
    const mic = published.current.mic;
    if (mic) quietly(media.micOn ? mic.unmute() : mic.mute());
  }, [media.micOn]);

  useEffect(() => {
    const camera = published.current.camera;
    if (camera) quietly(media.camOn ? camera.unmute() : camera.mute());
  }, [media.camOn]);

  // Closing the tab or unmounting must not leave a ghost in the room.
  useEffect(() => {
    const goodbye = () => quietly(roomRef.current?.disconnect());
    window.addEventListener('pagehide', goodbye);
    return () => {
      window.removeEventListener('pagehide', goodbye);
      goodbye();
    };
  }, []);

  return useMemo(
    () => ({
      status,
      yourLink,
      people,
      connect,
      fail,
      disconnect,
      levelOf,
      yourScreen,
      shareScreen,
      stopSharing,
      recordingBy,
      announceRecording,
      boardBy,
      announceBoard,
      yourLevel,
      remoteVoices,
      yourHand: yourHandAt !== null,
      handQueue,
      raiseHand,
      reactions,
      sendReaction,
      speakers,
      messages,
      sendChat,
      knocks,
    }),
    [
      status,
      yourLink,
      people,
      connect,
      fail,
      disconnect,
      levelOf,
      yourScreen,
      shareScreen,
      stopSharing,
      recordingBy,
      announceRecording,
      boardBy,
      announceBoard,
      yourLevel,
      remoteVoices,
      yourHandAt,
      handQueue,
      raiseHand,
      reactions,
      sendReaction,
      speakers,
      messages,
      sendChat,
      knocks,
    ],
  );
}

export type CallRoom = ReturnType<typeof useCallRoom>;

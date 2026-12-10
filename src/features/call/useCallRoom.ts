'use client';

import {
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  type LocalTrackPublication,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getCallPass } from '@/server/meeting-actions';

/**
 * solo: no call service configured, the room is you alone.
 * replaced: the same account joined this meeting somewhere else, which ends this connection.
 * removed, ended: the host took you out of the call, or ended it for everyone.
 */
export type CallStatus = 'solo' | 'connecting' | 'connected' | 'failed' | 'replaced' | 'removed' | 'ended';

const ENDINGS: Partial<Record<DisconnectReason, CallStatus>> = {
  [DisconnectReason.DUPLICATE_IDENTITY]: 'replaced',
  [DisconnectReason.PARTICIPANT_REMOVED]: 'removed',
  [DisconnectReason.ROOM_DELETED]: 'ended',
};

export type RemotePerson = {
  id: string;
  name: string;
  video: RemoteTrack | null;
  audio: RemoteTrack | null;
  cameraOn: boolean;
  micOn: boolean;
  screen: RemoteTrack | null;
};

function sendNotice(room: Room, notice: Notice, to?: string[]) {
  return room.localParticipant.publishData(encoder.encode(JSON.stringify(notice)), {
    reliable: true,
    topic: NOTICE_TOPIC,
    destinationIdentities: to,
  });
}

function describe(participant: RemoteParticipant): RemotePerson {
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
  };
}

/**
 * For signalling whose failure changes nothing: leaving, or telling others a track is muted. A page that
 * is closing aborts these requests, and the track itself is already switched off locally.
 */
function quietly(promise: Promise<unknown> | undefined) {
  void promise?.catch(() => undefined);
}

const NOTICE_TOPIC = 'notice';
type Notice = { recording: boolean };

/** Anyone in the call can send data, so a notice is checked before it is believed. */
function readNotice(payload: Uint8Array): Notice | null {
  try {
    const value: unknown = JSON.parse(decoder.decode(payload));
    return typeof value === 'object' && value !== null && typeof (value as Notice).recording === 'boolean'
      ? { recording: (value as Notice).recording }
      : null;
  } catch {
    return null;
  }
}
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const PEOPLE_EVENTS = [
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
export function useCallRoom(media: { micOn: boolean; camOn: boolean }, onMutedByHost: () => void) {
  const roomRef = useRef<Room | null>(null);
  const published = useRef<{ mic?: LocalTrackPublication; camera?: LocalTrackPublication }>({});
  const [status, setStatus] = useState<CallStatus>('solo');
  const [people, setPeople] = useState<RemotePerson[]>([]);
  const [yourScreen, setYourScreen] = useState<MediaStreamTrack | null>(null);
  /** The name of whoever is recording this call, when it isn't you. */
  const [recordingBy, setRecordingBy] = useState<string | null>(null);
  const yourRecording = useRef(false);
  const wanted = useRef(media);
  useEffect(() => {
    wanted.current = media;
  }, [media]);

  const refreshPeople = useCallback(() => {
    const room = roomRef.current;
    setPeople(room ? [...room.remoteParticipants.values()].map(describe) : []);
  }, []);

  const connect = useCallback(
    async (code: string, stream: MediaStream | null): Promise<CallStatus> => {
      const pass = await getCallPass(code);
      if ('error' in pass) {
        const outcome = pass.error === 'calls-off' ? 'solo' : 'failed';
        setStatus(outcome);
        return outcome;
      }

      setStatus('connecting');
      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      for (const event of PEOPLE_EVENTS) room.on(event, refreshPeople);
      room.on(RoomEvent.Disconnected, (reason) => {
        if (roomRef.current !== room) return; // we left on purpose
        roomRef.current = null;
        published.current = {};
        setPeople([]);
        setStatus((reason !== undefined && ENDINGS[reason]) || 'failed');
      });
      room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        const notice = topic === NOTICE_TOPIC && participant ? readNotice(payload) : null;
        if (notice) setRecordingBy(notice.recording ? participant!.name || 'Someone' : null);
      });
      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        setRecordingBy((name) => (name !== null && participant.name === name ? null : name));
      });
      // Someone who joins while you record is told straight away.
      room.on(RoomEvent.ParticipantConnected, (participant) => {
        if (yourRecording.current) quietly(sendNotice(room, { recording: true }, [participant.identity]));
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
    [onMutedByHost, refreshPeople],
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
    const publication = await room.localParticipant.publishTrack(track, { source: Track.Source.ScreenShare });
    sharing.current = { track, publication };
    setYourScreen(track);
  }, [stopSharing]);

  /** Leaves the call. Your own tracks keep running; the camera is released by whoever owns it. */
  const disconnect = useCallback(() => {
    stopSharing();
    const room = roomRef.current;
    roomRef.current = null;
    published.current = {};
    yourRecording.current = false;
    setPeople([]);
    setRecordingBy(null);
    setStatus('solo');
    quietly(room?.disconnect(false));
  }, [stopSharing]);

  /** Tells everyone in the call that you started or stopped recording. */
  const announceRecording = useCallback((recording: boolean) => {
    yourRecording.current = recording;
    const room = roomRef.current;
    if (room) quietly(sendNotice(room, { recording }));
  }, []);

  /** Everyone else's microphone, for mixing into a recording. */
  const remoteVoices = useCallback((): MediaStreamTrack[] => {
    const room = roomRef.current;
    if (!room) return [];
    return [...room.remoteParticipants.values()].flatMap((participant) => {
      const track = participant.getTrackPublication(Track.Source.Microphone)?.track;
      return track ? [track.mediaStreamTrack] : [];
    });
  }, []);

  const levelOf = useCallback((id: string) => roomRef.current?.remoteParticipants.get(id)?.audioLevel ?? 0, []);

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

  return {
    status,
    people,
    connect,
    disconnect,
    levelOf,
    yourScreen,
    shareScreen,
    stopSharing,
    recordingBy,
    announceRecording,
    remoteVoices,
  };
}

export type CallRoom = ReturnType<typeof useCallRoom>;

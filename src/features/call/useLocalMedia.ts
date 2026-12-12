'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraIssue = 'blocked' | 'missing' | null;
export type DeviceKind = 'camera' | 'mic';
/** Cameras and mics to pick from, and where other people's voices play: speakers, or a headset. */
export type Devices = Record<DeviceKind | 'speaker', MediaDeviceInfo[]>;

const DEVICE_KIND: Record<DeviceKind, MediaDeviceKind> = { camera: 'videoinput', mic: 'audioinput' };

const VIDEO: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } };
const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true };

/** Asks for camera and mic together, then each alone, so a missing webcam does not cost the mic. */
async function requestMedia(): Promise<{ stream: MediaStream | null; firstError: string | null }> {
  let firstError: string | null = null;
  for (const constraints of [{ video: VIDEO, audio: AUDIO }, { audio: AUDIO }, { video: VIDEO }]) {
    try {
      return { stream: await navigator.mediaDevices.getUserMedia(constraints), firstError };
    } catch (error) {
      firstError ??= error instanceof DOMException ? error.name : 'Error';
    }
  }
  return { stream: null, firstError };
}

const tracksOf = (stream: MediaStream, kind: DeviceKind) =>
  kind === 'camera' ? stream.getVideoTracks() : stream.getAudioTracks();

const constraintsFor = (kind: DeviceKind, deviceId: string): MediaStreamConstraints =>
  kind === 'camera' ? { video: { ...VIDEO, deviceId: { exact: deviceId } } } : { audio: { ...AUDIO, deviceId: { exact: deviceId } } };

/** Devices with names. Before permission is given the browser lists them unnamed, which helps nobody. */
async function listDevices(): Promise<Devices> {
  const all = await navigator.mediaDevices.enumerateDevices();
  const named = (kind: MediaDeviceKind) => all.filter((device) => device.kind === kind && device.label);
  return { camera: named(DEVICE_KIND.camera), mic: named(DEVICE_KIND.mic), speaker: speakerChoice() ? named('audiooutput') : [] };
}

/** Only some browsers let a page choose where sound plays. */
export const speakerChoice = () => typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

/** How soft the background goes, in pixels of blur. */
const BLUR_RADIUS = 12;
const BLUR_KEY = 'meetsphere:blur';

type Blur = { stop: () => Promise<void>; track: MediaStreamTrack };

/**
 * Blurs the background of a camera track on this device, loading the code that does it only now. Its
 * runtime comes from jsDelivr and the file that tells a person from a room from Google's storage.
 */
async function blurBehind(camera: MediaStreamTrack): Promise<Blur | null> {
  const [{ BackgroundBlur, supportsBackgroundProcessors }, { Track }] = await Promise.all([
    import('@livekit/track-processors'),
    import('livekit-client'),
  ]);
  if (!supportsBackgroundProcessors()) return null;
  const source = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  source.srcObject = new MediaStream([camera]);
  await source.play();
  const processor = BackgroundBlur(BLUR_RADIUS);
  await processor.init({ kind: Track.Kind.Video, track: camera, element: source });
  const track = processor.processedTrack;
  if (!track) {
    await processor.destroy();
    return null;
  }
  return {
    track,
    stop: async () => {
      await processor.destroy();
      source.srcObject = null;
    },
  };
}

export const blurSupported = () =>
  typeof window !== 'undefined' &&
  (('MediaStreamTrackProcessor' in window && 'MediaStreamTrackGenerator' in window) ||
    ('VideoFrame' in window && 'captureStream' in HTMLCanvasElement.prototype));

const readChosen = (stream: MediaStream | null): Record<DeviceKind, string | null> => ({
  camera: stream?.getVideoTracks()[0]?.getSettings().deviceId ?? null,
  mic: stream?.getAudioTracks()[0]?.getSettings().deviceId ?? null,
});

export function useLocalMedia() {
  // What the page shows and the call sends: your camera as it is, or blurred behind you.
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [cameraIssue, setCameraIssue] = useState<CameraIssue>(null);
  // The camera and mic as they come; switching them on and off, or for another device, happens here.
  const streamRef = useRef<MediaStream | null>(null);
  const [devices, setDevices] = useState<Devices>({ camera: [], mic: [], speaker: [] });
  // Where everyone else's voices play; the system's default until you choose.
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<DeviceKind, string | null>>({ camera: null, mic: null });
  const [blur, setBlurState] = useState(false);
  const blurRef = useRef<Blur | null>(null);
  const blurWanted = useRef(false);

  /** Shows `raw` as it is, or with the background blurred when that is wanted and works here. */
  const present = useCallback(async (raw: MediaStream | null) => {
    const before = blurRef.current;
    blurRef.current = null;
    const camera = raw?.getVideoTracks()[0];
    const blurred = blurWanted.current && camera ? await blurBehind(camera).catch(() => null) : null;
    void before?.stop();
    // Another change may have come while the blur was loading; the newest one wins.
    if (streamRef.current !== raw) {
      void blurred?.stop();
      return;
    }
    blurRef.current = blurred;
    if (blurred && camera) blurred.track.enabled = camera.enabled;
    setStream(raw && blurred ? new MediaStream([blurred.track, ...raw.getAudioTracks()]) : raw);
    if (blurWanted.current && camera && !blurred) {
      blurWanted.current = false;
      setBlurState(false);
    }
  }, []);

  const setBlur = useCallback(
    (on: boolean) => {
      blurWanted.current = on;
      setBlurState(on);
      window.localStorage.setItem(BLUR_KEY, on ? 'on' : 'off');
      void present(streamRef.current);
    },
    [present],
  );

  const start = useCallback(async () => {
    const { stream: next, firstError } = await requestMedia();
    const hasCamera = Boolean(next?.getVideoTracks().length);
    const hasMic = Boolean(next?.getAudioTracks().length);
    streamRef.current = next;
    blurWanted.current = window.localStorage.getItem(BLUR_KEY) === 'on' && blurSupported();
    setBlurState(blurWanted.current);
    setStream(next);
    if (blurWanted.current) void present(next);
    setCamOn(hasCamera);
    setMicOn(hasMic);
    setCameraIssue(hasCamera ? null : firstError === 'NotAllowedError' ? 'blocked' : 'missing');
    setChosen(readChosen(next));
    if (next) setDevices(await listDevices());
    return next;
  }, [present]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void blurRef.current?.stop();
    blurRef.current = null;
    setStream(null);
  }, []);

  const setMic = useCallback((on: boolean) => {
    const tracks = streamRef.current?.getAudioTracks() ?? [];
    tracks.forEach((track) => (track.enabled = on));
    setMicOn(on && tracks.length > 0);
  }, []);

  const setCam = useCallback((on: boolean) => {
    const tracks = streamRef.current?.getVideoTracks() ?? [];
    tracks.forEach((track) => (track.enabled = on));
    if (blurRef.current) blurRef.current.track.enabled = on;
    setCamOn(on && tracks.length > 0);
  }, []);

  /**
   * Swaps the camera or mic for another one. The old one is let go first, since a phone can't open its
   * front and back cameras at once; if the new one won't open, the old one comes back.
   */
  const choose = useCallback(async (kind: DeviceKind, deviceId: string) => {
    const current = streamRef.current;
    const [old] = current ? tracksOf(current, kind) : [];
    if (!current || !old) return;
    const previousId = old.getSettings().deviceId;
    old.stop();

    let replacement: MediaStreamTrack | undefined;
    for (const id of previousId && previousId !== deviceId ? [deviceId, previousId] : [deviceId]) {
      try {
        [replacement] = tracksOf(await navigator.mediaDevices.getUserMedia(constraintsFor(kind, id)), kind);
        break;
      } catch {
        // Try the one that was working.
      }
    }
    if (streamRef.current !== current) {
      replacement?.stop();
      return;
    }
    const kept = current.getTracks().filter((track) => track !== old);
    if (replacement) replacement.enabled = old.enabled;
    const next = new MediaStream(replacement ? [...kept, replacement] : kept);
    streamRef.current = next;
    // With blur on, the unblurred camera is never shown or sent: a new camera waits for its own blur, and a
    // new mic goes out beside the blurred picture already there.
    const blurred = blurRef.current;
    if (blurWanted.current && kind === 'camera') void present(next);
    else if (blurWanted.current && blurred) setStream(new MediaStream([blurred.track, ...next.getAudioTracks()]));
    else setStream(next);
    setChosen(readChosen(next));
    if (!replacement) (kind === 'camera' ? setCamOn : setMicOn)(false);
  }, [present]);

  // Plugging in a headset or a webcam shows up in the lists straight away.
  useEffect(() => {
    if (!stream) return;
    const refresh = () => void listDevices().then(setDevices);
    navigator.mediaDevices.addEventListener('devicechange', refresh);
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh);
  }, [stream]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      void blurRef.current?.stop();
    },
    [],
  );

  return { stream, micOn, camOn, cameraIssue, devices, chosen, blur, speaker, start, stop, setMic, setCam, choose, setBlur, setSpeaker };
}

export type LocalMedia = ReturnType<typeof useLocalMedia>;

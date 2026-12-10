'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraIssue = 'blocked' | 'missing' | null;
export type DeviceKind = 'camera' | 'mic';
export type Devices = Record<DeviceKind, MediaDeviceInfo[]>;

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
  const named = (kind: DeviceKind) => all.filter((device) => device.kind === DEVICE_KIND[kind] && device.label);
  return { camera: named('camera'), mic: named('mic') };
}

const readChosen = (stream: MediaStream | null): Record<DeviceKind, string | null> => ({
  camera: stream?.getVideoTracks()[0]?.getSettings().deviceId ?? null,
  mic: stream?.getAudioTracks()[0]?.getSettings().deviceId ?? null,
});

export function useLocalMedia() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [cameraIssue, setCameraIssue] = useState<CameraIssue>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [devices, setDevices] = useState<Devices>({ camera: [], mic: [] });
  const [chosen, setChosen] = useState<Record<DeviceKind, string | null>>({ camera: null, mic: null });

  const start = useCallback(async () => {
    const { stream: next, firstError } = await requestMedia();
    const hasCamera = Boolean(next?.getVideoTracks().length);
    const hasMic = Boolean(next?.getAudioTracks().length);
    streamRef.current = next;
    setStream(next);
    setCamOn(hasCamera);
    setMicOn(hasMic);
    setCameraIssue(hasCamera ? null : firstError === 'NotAllowedError' ? 'blocked' : 'missing');
    setChosen(readChosen(next));
    if (next) setDevices(await listDevices());
    return next;
  }, []);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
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
    setStream(next);
    setChosen(readChosen(next));
    if (!replacement) (kind === 'camera' ? setCamOn : setMicOn)(false);
  }, []);

  // Plugging in a headset or a webcam shows up in the lists straight away.
  useEffect(() => {
    if (!stream) return;
    const refresh = () => void listDevices().then(setDevices);
    navigator.mediaDevices.addEventListener('devicechange', refresh);
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh);
  }, [stream]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  return { stream, micOn, camOn, cameraIssue, devices, chosen, start, stop, setMic, setCam, choose };
}

export type LocalMedia = ReturnType<typeof useLocalMedia>;

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraIssue = 'blocked' | 'missing' | null;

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

export function useLocalMedia() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [cameraIssue, setCameraIssue] = useState<CameraIssue>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const start = useCallback(async () => {
    const { stream: next, firstError } = await requestMedia();
    const hasCamera = Boolean(next?.getVideoTracks().length);
    const hasMic = Boolean(next?.getAudioTracks().length);
    streamRef.current = next;
    setStream(next);
    setCamOn(hasCamera);
    setMicOn(hasMic);
    setCameraIssue(hasCamera ? null : firstError === 'NotAllowedError' ? 'blocked' : 'missing');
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

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  return { stream, micOn, camOn, cameraIssue, start, stop, setMic, setCam };
}

export type LocalMedia = ReturnType<typeof useLocalMedia>;

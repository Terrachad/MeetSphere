'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { recordingFileName, startRecording, type Recording, type Scene } from '@/features/call/recorder';
import { useCall } from '@/features/call/CallProvider';

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Records the room in this browser and saves the file to this computer when it stops. */
export function useRecording(code: string) {
  const { media, yourVideo, yourNameLines } = useCall();
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const recording = useRef<Recording | null>(null);
  const scene = useRef<Omit<Scene, 'video'>>({ cameraOn: media.camOn, nameLines: yourNameLines });

  useEffect(() => {
    scene.current = { cameraOn: media.camOn, nameLines: yourNameLines };
  }, [media.camOn, yourNameLines]);

  const start = useCallback(() => {
    const video = yourVideo();
    if (!video || recording.current) return;
    recording.current = startRecording(() => ({ video, ...scene.current }), media.stream);
    setStartedAt(new Date());
  }, [media.stream, yourVideo]);

  const stop = useCallback(async () => {
    const running = recording.current;
    if (!running || !startedAt) return;
    recording.current = null;
    setStartedAt(null);
    saveFile(await running.stop(), recordingFileName(code, startedAt, running.mimeType));
  }, [code, startedAt]);

  return { recording: startedAt !== null, startedAt, start, stop };
}

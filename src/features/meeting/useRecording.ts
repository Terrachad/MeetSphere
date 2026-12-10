'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { recordingFileName, startRecording, type Recording, type Scene } from '@/features/call/recorder';
import { RECORDING_LIMITS, UPLOAD_REFUSAL_MESSAGES } from '@/lib/recording-rules';
import { finishRecordingUpload, startRecordingUpload } from '@/server/recording-actions';

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A plain PUT to the signed link, with progress. `fetch` can't report upload progress. */
function upload(url: string, blob: Blob, mimeType: string, onProgress: (share: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('content-type', mimeType);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.send(blob);
  });
}

/** Where the recorder reads the room from on every frame: who is in it, and their voices. */
export type RecordingSources = { scene: () => Scene; voices: () => MediaStreamTrack[] };

/**
 * Records the room in this browser. When it stops, the file goes to your recordings in the cloud if it
 * fits the storage limits, and to this computer otherwise; it is never lost.
 */
export function useRecording(code: string, sources: RefObject<RecordingSources>, announce: (recording: boolean) => void) {
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const recording = useRef<Recording | null>(null);

  const keep = useCallback(
    async (blob: Blob, began: Date, mimeType: string, say: (message: string) => void) => {
      const fileName = recordingFileName(code, began, mimeType);
      const start = await startRecordingUpload({
        meetingCode: code,
        bytes: blob.size,
        mimeType,
        durationMs: Date.now() - began.getTime(),
      }).catch(() => ({ refused: 'not-configured' as const }));

      if ('refused' in start) {
        if (start.refused !== 'empty') saveFile(blob, fileName);
        say(start.refused === 'signed-out' ? UPLOAD_REFUSAL_MESSAGES['not-configured'] : UPLOAD_REFUSAL_MESSAGES[start.refused]);
        return;
      }

      const uploaded = await upload(start.uploadUrl, blob, mimeType, (share) =>
        say(`Saving the recording… ${Math.round(share * 100)}%`),
      );
      const confirmed = uploaded && (await finishRecordingUpload(start.id)).ok;
      if (confirmed) {
        say('Saved to your recordings.');
      } else {
        saveFile(blob, fileName);
        say(UPLOAD_REFUSAL_MESSAGES.failed);
      }
    },
    [code],
  );

  /** `why`, when given, explains a stop the person didn't ask for, ahead of what happened to the file. */
  const stop = useCallback(
    async (why?: string) => {
      const running = recording.current;
      if (!running || !startedAt) return;
      recording.current = null;
      setStartedAt(null);
      announce(false);
      const say = (message: string) => setNotice(why ? `${why} ${message}` : message);
      say('Saving the recording…');
      await keep(await running.stop(), startedAt, running.mimeType, say);
    },
    [announce, keep, startedAt],
  );

  const start = useCallback(() => {
    if (recording.current) return;
    recording.current = startRecording(
      () => sources.current.scene(),
      () => sources.current.voices(),
    );
    announce(true);
    setNotice(null);
    setStartedAt(new Date());
  }, [announce, sources]);

  // A recording stops itself at the length limit, which keeps every file under the size limit.
  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setTimeout(() => void stop(), RECORDING_LIMITS.durationMs);
    return () => window.clearTimeout(timer);
  }, [startedAt, stop]);

  return { recording: startedAt !== null, startedAt, notice, start, stop };
}

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 30;
const CHUNK_MS = 1000;

/** Preferred first: MP4 plays everywhere; WebM is the fallback in browsers that can't record MP4. */
const FORMATS = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function recordingFormat(isSupported: (type: string) => boolean = (t) => MediaRecorder.isTypeSupported(t)): string | null {
  return FORMATS.find(isSupported) ?? null;
}

export function recordingFileName(code: string, startedAt: Date, mimeType: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${startedAt.getFullYear()}-${pad(startedAt.getMonth() + 1)}-${pad(startedAt.getDate())}-${pad(startedAt.getHours())}${pad(startedAt.getMinutes())}`;
  return `meetsphere-${code}-${stamp}.${mimeType.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
}

/** What to draw on each frame, read fresh every time so mic, camera and name changes show up. */
export type Scene = { video: HTMLVideoElement; cameraOn: boolean; nameLines: [string, string] };

/**
 * Ticks from a worker. Timers on the page itself slow to once a second when the tab is hidden,
 * which would freeze the recording whenever the host switched tabs.
 */
function frameClock(onTick: () => void): () => void {
  const source = `setInterval(() => postMessage(0), ${Math.round(1000 / FPS)});`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.onmessage = onTick;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}

function drawCover(context: CanvasRenderingContext2D, video: HTMLVideoElement) {
  const scale = Math.max(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
  const width = video.videoWidth * scale;
  const height = video.videoHeight * scale;
  context.drawImage(video, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
}

/** The name tag as it looks in the room: the bar, two lines of wide capitals, and the live point. */
function drawNameTag(context: CanvasRenderingContext2D, lines: [string, string], centred: boolean) {
  const size = centred ? 48 : 26;
  context.font = `800 ${size}px Archivo, "Roboto Flex", sans-serif`;
  context.fontStretch = 'expanded';
  const [first, second] = lines.map((line) => line.toUpperCase());
  const lineHeight = size * 0.9;
  const textWidth = Math.max(context.measureText(first!).width, second ? context.measureText(second).width : 0);
  const height = second ? lineHeight * 2 : lineHeight;
  const barWidth = size * 0.3;
  const gap = size * 0.42;
  const left = centred ? (WIDTH - (barWidth + gap + textWidth)) / 2 : 28;
  const top = centred ? (HEIGHT - height) / 2 : HEIGHT - 28 - height;

  context.fillStyle = '#f2f1ee';
  context.beginPath();
  context.roundRect(left, top + size * 0.08, barWidth, height - size * 0.08, size * 0.11);
  context.fill();
  context.textBaseline = 'alphabetic';
  context.fillText(first!, left + barWidth + gap, top + size * 0.78);
  if (second) context.fillText(second, left + barWidth + gap, top + size * 0.78 + lineHeight);

  const pointRadius = size * 0.21;
  context.fillStyle = '#3372ff';
  context.beginPath();
  context.arc(left + barWidth + gap + context.measureText(first!).width + size * 0.1 + pointRadius, top + size * 0.78 - pointRadius, pointRadius, 0, Math.PI * 2);
  context.fill();
}

export type Recording = { mimeType: string; stop: () => Promise<Blob> };

/** Records the room on this machine: the picture is drawn to a canvas, the sound is mixed from the mic. */
export function startRecording(scene: () => Scene, microphone: MediaStream | null): Recording {
  const mimeType = recordingFormat();
  if (!mimeType) throw new Error('This browser cannot record video');

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;

  const draw = () => {
    const { video, cameraOn, nameLines } = scene();
    context.fillStyle = '#0b0b0b';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const picture = cameraOn && video.videoWidth > 0;
    if (picture) drawCover(context, video);
    drawNameTag(context, nameLines, !picture);
  };
  draw();
  const stopClock = frameClock(draw);

  const audio = new AudioContext();
  const mix = audio.createMediaStreamDestination();
  if (microphone?.getAudioTracks().length) audio.createMediaStreamSource(microphone).connect(mix);

  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...mix.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  recorder.start(CHUNK_MS);

  return {
    mimeType,
    stop: () =>
      new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          stopClock();
          stream.getTracks().forEach((track) => track.stop());
          void audio.close();
          resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.stop();
      }),
  };
}

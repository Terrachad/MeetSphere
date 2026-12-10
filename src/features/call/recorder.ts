import { layoutTiles, layoutWithSpotlight, type Rect } from './tile-layout';

const WIDTH = 1280;
const HEIGHT = 720;
const PADDING = 16;
const GAP = 10;
const TILE_RADIUS = 6;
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

/** One person as the recording shows them. `live` draws the point after the name, as on your own tile. */
export type TileScene = { video: HTMLVideoElement | null; cameraOn: boolean; nameLines: [string, string]; live: boolean };

/** What to draw on each frame, read fresh every time so people, cameras and screens can change. */
export type Scene = { tiles: TileScene[]; screen: { video: HTMLVideoElement; label: string } | null };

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

const hasPicture = (video: HTMLVideoElement | null): video is HTMLVideoElement =>
  Boolean(video && video.readyState >= 2 && video.videoWidth > 0);

function drawVideo(context: CanvasRenderingContext2D, video: HTMLVideoElement, rect: Rect, fit: 'cover' | 'contain') {
  const pick = fit === 'cover' ? Math.max : Math.min;
  const scale = pick(rect.width / video.videoWidth, rect.height / video.videoHeight);
  const width = video.videoWidth * scale;
  const height = video.videoHeight * scale;
  context.drawImage(video, rect.x + (rect.width - width) / 2, rect.y + (rect.height - height) / 2, width, height);
}

/** The name tag as it looks in the room: the bar, two lines of wide capitals, and the live point. */
function drawNameTag(context: CanvasRenderingContext2D, rect: Rect, tile: TileScene, centred: boolean) {
  const size = Math.round(Math.min(centred ? 44 : 22, rect.width / 14));
  context.font = `800 ${size}px Archivo, "Roboto Flex", sans-serif`;
  context.fontStretch = 'expanded';
  context.textBaseline = 'alphabetic';
  const [first, second] = tile.nameLines.map((line) => line.toUpperCase()) as [string, string];
  const lineHeight = size * 0.9;
  const textWidth = Math.max(context.measureText(first).width, second ? context.measureText(second).width : 0);
  const height = second ? lineHeight * 2 : lineHeight;
  const barWidth = size * 0.3;
  const gap = size * 0.42;
  const inset = Math.max(14, size * 0.8);
  const left = centred ? rect.x + (rect.width - (barWidth + gap + textWidth)) / 2 : rect.x + inset;
  const top = centred ? rect.y + (rect.height - height) / 2 : rect.y + rect.height - inset - height;

  context.fillStyle = '#f2f1ee';
  context.beginPath();
  context.roundRect(left, top + size * 0.08, barWidth, height - size * 0.08, size * 0.11);
  context.fill();
  context.fillText(first, left + barWidth + gap, top + size * 0.78);
  if (second) context.fillText(second, left + barWidth + gap, top + size * 0.78 + lineHeight);

  if (tile.live) {
    const radius = size * 0.21;
    context.fillStyle = '#3372ff';
    context.beginPath();
    context.arc(left + barWidth + gap + context.measureText(first).width + size * 0.1 + radius, top + size * 0.78 - radius, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function drawTile(context: CanvasRenderingContext2D, rect: Rect, tile: TileScene) {
  context.save();
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.width, rect.height, TILE_RADIUS);
  context.clip();
  context.fillStyle = '#0b0b0b';
  context.fillRect(rect.x, rect.y, rect.width, rect.height);
  const picture = tile.cameraOn && hasPicture(tile.video);
  if (picture) drawVideo(context, tile.video!, rect, 'cover');
  drawNameTag(context, rect, tile, !picture);
  context.restore();
}

function drawScene(context: CanvasRenderingContext2D, scene: Scene) {
  context.fillStyle = '#000';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const area = { x: PADDING, y: PADDING, width: WIDTH - PADDING * 2, height: HEIGHT - PADDING * 2 };
  const screen = scene.screen && hasPicture(scene.screen.video) ? scene.screen : null;
  const { seats, spotlight } = screen
    ? layoutWithSpotlight(scene.tiles.length, area, GAP, screen.video.videoWidth / screen.video.videoHeight)
    : { seats: layoutTiles(scene.tiles.length, area, GAP), spotlight: null };

  if (screen && spotlight) {
    context.save();
    context.beginPath();
    context.roundRect(spotlight.x, spotlight.y, spotlight.width, spotlight.height, TILE_RADIUS);
    context.clip();
    drawVideo(context, screen.video, spotlight, 'contain');
    context.restore();
  }
  scene.tiles.forEach((tile, index) => seats[index] && drawTile(context, seats[index], tile));
}

export type Recording = { mimeType: string; stop: () => Promise<Blob> };

/**
 * Records the room on this machine: every tile is drawn to a canvas each frame, and every voice is
 * mixed into one track. `voices` is read each frame, so people who join later are heard too.
 */
export function startRecording(scene: () => Scene, voices: () => MediaStreamTrack[]): Recording {
  const mimeType = recordingFormat();
  if (!mimeType) throw new Error('This browser cannot record video');

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;

  const audio = new AudioContext();
  const mix = audio.createMediaStreamDestination();
  const mixed = new Set<string>();
  const mixInNewVoices = () => {
    for (const track of voices()) {
      if (mixed.has(track.id) || track.readyState !== 'live') continue;
      mixed.add(track.id);
      audio.createMediaStreamSource(new MediaStream([track])).connect(mix);
    }
  };

  const frame = () => {
    mixInNewVoices();
    drawScene(context, scene());
  };
  frame();
  const stopClock = frameClock(frame);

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

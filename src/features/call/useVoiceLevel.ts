'use client';

import { useCallback, useEffect, useRef } from 'react';

const ATTACK = 0.35;
const RELEASE = 0.08;
const GAIN = 10;

export function smoothLevel(current: number, target: number): number {
  return current + (target - current) * (target > current ? ATTACK : RELEASE);
}

export function rmsLevel(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / samples.length) * GAIN);
}

/**
 * Measures the microphone and writes the level to `--voice` on every bound element, once per frame.
 * The level skips React state so the page does not re-render sixty times a second.
 */
export function useVoiceLevel(stream: MediaStream | null, enabled: boolean, active: boolean) {
  const elements = useRef(new Set<HTMLElement>());
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const bindVoice = useCallback((element: HTMLElement | null) => {
    if (element) elements.current.add(element);
  }, []);

  useEffect(() => {
    if (!active) return;
    const audio = stream?.getAudioTracks().length ? stream : null;
    const context = audio ? new AudioContext() : null;
    const analyser = context?.createAnalyser() ?? null;
    if (context && analyser && audio) {
      analyser.fftSize = 1024;
      context.createMediaStreamSource(audio).connect(analyser);
    }
    // Opening a meeting link directly starts audio before any click, and browsers keep it suspended until one.
    const resume = () => void context?.resume();
    if (context?.state === 'suspended') {
      window.addEventListener('pointerdown', resume, { once: true });
      window.addEventListener('keydown', resume, { once: true });
    }

    const samples = new Float32Array(1024);
    let level = 0;
    let frame = 0;
    const tick = () => {
      let target = 0;
      if (analyser && enabledRef.current) {
        analyser.getFloatTimeDomainData(samples);
        target = rmsLevel(samples);
      }
      level = smoothLevel(level, target);
      const value = `${(level * 100).toFixed(1)}%`;
      for (const element of elements.current) {
        if (element.isConnected) element.style.setProperty('--voice', value);
        else elements.current.delete(element);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      void context?.close();
    };
  }, [stream, active]);

  return bindVoice;
}

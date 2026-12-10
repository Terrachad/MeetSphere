const pad = (n: number) => String(n).padStart(2, '0');

/** 00:42, 12:05, then 1:02:03 once a call passes an hour. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatClock(date: Date, locale?: string): { time: string; day: string } {
  return {
    time: date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false }),
    day: date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
  };
}

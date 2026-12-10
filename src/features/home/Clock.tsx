'use client';

import { useEffect, useState } from 'react';
import { formatClock } from '@/lib/time';

export function Clock({ className }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!now) return <p className={className} />;
  const { time, day } = formatClock(now);
  return (
    <p className={className}>
      <time dateTime={now.toISOString()}>{time}</time>
      <span>{day}</span>
    </p>
  );
}

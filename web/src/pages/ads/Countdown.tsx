import { useEffect, useState } from 'react';
import { Hourglass } from 'lucide-react';

/** What is left until the announced offer closes, counting down second by second. */
export function Countdown({ ends, boxes }: { ends: string; boxes?: boolean }) {
  const until = Date.parse(ends);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!(until > Date.now())) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [until]);
  if (Number.isNaN(until)) return null;
  const left = Math.max(0, Math.floor((until - now) / 1000));
  if (!left) return <span className="ads-count over"><Hourglass size={14} aria-hidden />انتهى الوقت</span>;
  const days = Math.floor(left / 86_400);
  const two = (v: number) => String(v).padStart(2, '0');
  const parts = [[days, 'يوم'], [Math.floor(left / 3600) % 24, 'ساعة'], [Math.floor(left / 60) % 60, 'دقيقة'], [left % 60, 'ثانية']] as const;
  if (boxes) {
    return (
      <div className="ads-count-boxes" role="timer" aria-label="الوقت المتبقي">
        <b><Hourglass size={15} aria-hidden />الوقت المتبقي</b>
        <div>{parts.map(([v, unit]) => <span key={unit}><strong>{two(v)}</strong><small>{unit}</small></span>)}</div>
      </div>
    );
  }
  // Days are dropped on the last day, so the pieces that move get the room.
  return (
    <span className="ads-count" role="timer" aria-label="الوقت المتبقي">
      <b><Hourglass size={14} aria-hidden />متبقي</b>
      {parts.slice(days > 0 ? 0 : 1).map(([v, unit]) => <span key={unit}><strong>{two(v)}</strong><small>{unit}</small></span>)}
    </span>
  );
}

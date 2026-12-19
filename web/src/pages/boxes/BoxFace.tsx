import { useLayoutEffect, useRef } from 'react';

// The foundation's real charity box (a photo cut from its background). The box carries neither
// holder nor number; pages write both under it (BoxHolder). Used for each box on the
// boxes page and as the live picture in the add/edit window.
export function BoxFace({ returned = false, size = 'card' }: {
  returned?: boolean;
  size?: 'card' | 'preview';
}) {
  return (
    <div className={`bxf bxf-${size}${returned ? ' is-returned' : ''}`} aria-hidden="true">
      <img src="/charity-box.webp" alt="" width={520} height={596} loading="lazy" decoding="async" />
    </div>
  );
}

// Written under the box: the holder's name, what they are (delegate) or where it sits, and the
// box's number on a small plate.
export function BoxHolder({ name, place, code, delegate = false }: { name: string; place?: string | null; code?: string | null; delegate?: boolean }) {
  return (
    <div className="bxh">
      <FitName text={name || 'صاحب الصندوق'} />
      <small>{delegate ? <span className="bx-badge">مندوب</span> : place || 'شخص أو محل'}</small>
      <span className={`bxh-code${code ? '' : ' is-empty'}`}>
        <span className="bxh-code-label">صندوق رقم</span>
        <bdi className="bxh-code-num">{code || '—'}</bdi>
      </span>
    </div>
  );
}

// The holder's name stays on one line: it starts at the size the card's width allows (CSS) and
// shrinks further, step by step, until the whole name fits — never wrapped, never cut.
function FitName({ text }: { text: string }) {
  return <FitText text={text} className="bxh-name" />;
}

// One line of text that shrinks to fit its box instead of wrapping or being cut.
export function FitText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      el.style.fontSize = '';
      let size = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && size > 7) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el.parentElement ?? el);
    return () => watch.disconnect();
  }, [text]);
  return <b ref={ref} className={className}>{text}</b>;
}

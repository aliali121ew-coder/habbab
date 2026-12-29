import { useEffect, useState } from 'react';
import './codeSquare.css';

/** A family serial as a square (QR) code in a small card with the number under it.
 *  Black on white in both themes, so a camera or a 2D reader takes it. */
export function CodeSquare({ value, size = 88, bare }: { value: string; size?: number; /** The square alone, without the number. */ bare?: boolean }) {
  const [modules, setModules] = useState<{ n: number; path: string }>();
  useEffect(() => {
    let live = true;
    void import('qrcode').then((q) => {
      const { modules: m } = q.create(value, { errorCorrectionLevel: 'M' });
      let path = '';
      for (let y = 0; y < m.size; y += 1) {
        for (let x = 0; x < m.size; x += 1) if (m.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
      }
      if (live) setModules({ n: m.size, path });
    });
    return () => { live = false; };
  }, [value]);
  return (
    <span className="code-square" style={{ width: size + 16 }}>
      <span style={{ width: size, height: size }}>
        {modules && (
          <svg viewBox={`0 0 ${modules.n} ${modules.n}`} style={{ width: size, height: size }} shapeRendering="crispEdges" role="img" aria-label={`رمز ${value}`}>
            <path d={modules.path} fill="#000" />
          </svg>
        )}
      </span>
      {!bare && <bdi dir="ltr">{value}</bdi>}
    </span>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ScanBarcode } from 'lucide-react';
import { Sheet } from './Sheet';

/** The computer's or phone's camera reads a family's square code. */
export function ScanDialog({ onFound, onClose }: { onFound: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  found.current = onFound;
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer = 0;
    const canvas = document.createElement('canvas');
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError('هذا المتصفح لا يتيح الكاميرا.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current!.srcObject = stream;
        await video.current!.play();
        const { default: jsQR } = await import('jsqr');
        const g = canvas.getContext('2d', { willReadFrequently: true })!;
        const look = () => {
          if (stopped) return;
          const v = video.current;
          if (v && v.videoWidth) {
            const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            g.drawImage(v, 0, 0, canvas.width, canvas.height);
            const picture = g.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(picture.data, picture.width, picture.height, { inversionAttempts: 'dontInvert' })?.data;
            // A member's code (AT-1008-2) opens their family.
            const family = code && /^(AT-\d+)(-\d+)?$/.exec(code)?.[1];
            if (family) { found.current(family); return; }
          }
          timer = window.setTimeout(look, 120);
        };
        look();
      } catch {
        if (!stopped) setError('تعذّر فتح الكاميرا. تأكد من توصيلها والسماح للموقع باستخدامها.');
      }
    })();
    return () => { stopped = true; window.clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <Sheet title="مسح الرمز" icon={<ScanBarcode />} className="bnf-results" onClose={onClose}>
      <div className="bnf-scan">
        {error ? <p role="alert">{error}</p> : (
          <>
            <div><video ref={video} muted playsInline /><i aria-hidden /></div>
            <p>ضع الرمز المربع داخل الإطار أمام الكاميرا.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}

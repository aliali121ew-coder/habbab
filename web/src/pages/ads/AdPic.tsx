import { useEffect, useState } from 'react';
import { PRESET_IMAGES } from './adsStore';

/** A picture the manager uploaded, as opposed to a built-in drawing or no picture. */
export const ownPicture = (src: string) => !!src && !PRESET_IMAGES.some((p) => p.src === src);

/** Shows an uploaded picture whole, whatever its size: a blurred copy of it fills what is left of the frame. */
export function AdPic({ src }: { src: string }) {
  if (!ownPicture(src)) return null;
  return (
    <span className="ads-fit" aria-hidden>
      <img className="back" src={src} alt="" decoding="async" />
      <img className="main" src={src} alt="" decoding="async" />
    </span>
  );
}

/** The picture's own colour, deepened so white words read on it. */
export function useTone(src: string) {
  const [tone, setTone] = useState<{ src: string; color: string }>({ src: '', color: '' });
  useEffect(() => {
    if (!ownPicture(src)) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx || !live) return;
      ctx.drawImage(img, 0, 0, 8, 8);
      const data = ctx.getImageData(0, 0, 8, 8).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c += 1) sum[c] += data[i + c];
      const average = sum.map((v) => v / (data.length / 4));
      const scale = Math.min(1, 92 / Math.max(...average, 1));
      setTone({ src, color: `rgb(${average.map((v) => Math.round(v * scale)).join(' ')})` });
    };
    img.src = src;
    return () => { live = false; };
  }, [src]);
  return tone.src === src ? tone.color : '';
}

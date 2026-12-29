import { useState } from 'react';
import { UserRound } from 'lucide-react';

/** The person's picture filling its square; a plain figure when there is none or it cannot be opened. */
export function Face({ photo }: { photo: string | null }) {
  const [broken, setBroken] = useState(false);
  return photo && !broken
    ? <img className="us-face" src={photo} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
    : <UserRound className="us-noface" aria-hidden />;
}

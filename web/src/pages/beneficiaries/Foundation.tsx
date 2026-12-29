import { initialOf } from '../../format';
import { shortName } from './digits';

/** A foundation as its emblem and short name. */
export function Foundation({ name, logo }: { name: string; logo: string }) {
  return (
    <span className="bnf-fo">
      <i aria-hidden>{logo ? <img src={logo} alt="" loading="lazy" /> : initialOf(shortName(name))}</i>
      {shortName(name)}
    </span>
  );
}

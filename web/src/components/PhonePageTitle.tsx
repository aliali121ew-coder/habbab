import type { ReactNode } from 'react';

/** Phones only: the page's name at the top of the page (the top bar no longer carries it), with
 *  its icon, as on the families page. Hidden on wider screens, where each page has its own header. */
export function PhonePageTitle({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <header className="phone-page-title">
      <span className="phone-page-title-icon" aria-hidden>{icon}</span>
      <h1>{title}</h1>
      {children}
    </header>
  );
}

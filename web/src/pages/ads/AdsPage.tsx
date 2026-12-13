import { Megaphone } from 'lucide-react';
import type { Feature, Me } from '../../api';
import { AidHeroBanner } from '../../components/shared/AidHeroBanner';
import { PhonePageTitle } from '../../components/PhonePageTitle';

// A slide's button leads to a section; it shows only when the foundation has that section.
const HREF_FEATURE: Record<string, Feature> = {
  '#/delegates': 'subscribers', '#/families': 'families', '#/patients': 'patients', '#/expenses': 'expenses', '#/soon/donations': 'donations',
};

/** الإعلانات: the foundation's work and promotional announcements (its own, and later those of
 *  foundations that take part). For now the announcement slides moved here from the home page. */
export function AdsPage({ me }: { me: Me }) {
  const canOpen = (href: string) => {
    const need = HREF_FEATURE[href];
    return !need || me.features.includes(need);
  };
  return (
    <div dir="rtl" className="fp-root -mx-[14px] -my-3 min-h-[calc(100dvh-56px)] px-4 py-6 md:-mx-[18px] md:px-7">
      <div className="mx-auto max-w-[2400px] space-y-6">
        <PhonePageTitle icon={<Megaphone />} title="الإعلانات" />
        <div className="page-head ads-page-head">
          <span className="page-icon" aria-hidden><Megaphone size={24} /></span>
          <div><h1>الإعلانات</h1></div>
        </div>
        <AidHeroBanner isAdmin={me.role === 'admin'} canOpen={canOpen} />
      </div>
    </div>
  );
}

import { HandHeart } from 'lucide-react';
import type { Me } from '../../api';
import { setDispense } from '../../dispense';
import { Modal } from './AdDialogs';
import { PeopleSearch } from './PeopleSearch';
import { catLabel, type Ad } from './adsStore';

/** «صرف مساعدة»: look the person up first; hand out from an announcement, or register them. */
export function DispenseDialog({ me, ads, onClose }: { me: Me; ads: Ad[]; onClose: () => void }) {
  const open = ads.filter((a) => a.quota && !a.doneAt);
  const give = (ad: Ad, hash: string) => {
    setDispense({ id: Number(ad.id), title: ad.title, category: catLabel(ad) });
    window.location.hash = hash;
  };
  return (
    <Modal label="صرف مساعدة" onClose={onClose}>
      <div className="ads-dsp">
        <header>
          <i aria-hidden><HandHeart size={30} /></i>
          <h2>صرف مساعدة</h2>
          <p>ابحث عن المستلم أولاً</p>
        </header>
        <PeopleSearch me={me} open={open} onGive={give} />
      </div>
    </Modal>
  );
}

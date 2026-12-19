import { Banknote, HandHeart, Pill, ShoppingBasket, Stethoscope, Wallet } from 'lucide-react';
import { Card } from '../../pages/subscribers/ListCards';
import { formatIQD } from '../../utils/format';

// The six kinds of aid, each matched to the payment types the families' records use. The older
// records say "راتب شهري", "مساعدات", "أدوية" and "كشفية"; food baskets and cash amounts are new.
export const AID_KINDS = [
  { tone: 'food', icon: ShoppingBasket, label: 'سلة غذائية', types: ['سلة غذائية'] },
  { tone: 'cash', icon: Banknote, label: 'مبالغ مالية', types: ['مبالغ مالية'] },
  { tone: 'medicine', icon: Pill, label: 'شراء دواء', types: ['أدوية'] },
  { tone: 'salary', icon: Wallet, label: 'صرف رواتب', types: ['راتب شهري'] },
  { tone: 'aid', icon: HandHeart, label: 'مساعدات إنسانية', types: ['مساعدات'] },
  { tone: 'exam', icon: Stethoscope, label: 'كشفيات طبية', types: ['كشفية'] },
];

// What the families received this month, by kind: how many times (large) and how much in total.
// `kinds` is the server's count per payment type over all of the user's families this month.
export function KpiCards({ kinds = [] }) {

  return (
    <section aria-label="المساعدات المصروفة هذا الشهر" className="list-cards fam-aid-cards">
      {AID_KINDS.map((kind) => {
        const own = kinds.filter((row) => kind.types.includes(row.type));
        const count = own.reduce((sum, row) => sum + row.count, 0);
        const total = own.reduce((sum, row) => sum + row.amount, 0);
        return (
          <Card
            key={kind.tone}
            tone={kind.tone}
            icon={<kind.icon size={18} />}
            label={kind.label}
            value={count}
            note={total ? formatIQD(total) : 'لا شيء هذا الشهر'}
          />
        );
      })}
    </section>
  );
}

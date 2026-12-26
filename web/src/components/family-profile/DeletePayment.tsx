import { createContext, useContext } from 'react';
import { Trash2 } from 'lucide-react';
import type { FamilyPaymentRecord } from '../../types/family';
import { formatIQDText } from '../../mock/family';

/** Removes a payment entered by mistake. Only the manager's page gives a handler. */
export const DeletePaymentContext = createContext<((recordId: number) => void) | null>(null);

export function DeletePayment({ payment }: { payment: FamilyPaymentRecord }) {
  const remove = useContext(DeletePaymentContext);
  const { recordId } = payment;
  if (!remove || !recordId) return null;
  const ask = () => {
    if (window.confirm(`حذف دفعة ${payment.date} (${formatIQDText(payment.amount)})؟ تخرج من المبالغ المصروفة، ويرجع مكانها في حصة الإعلان.`)) remove(recordId);
  };
  return (
    <button type="button" onClick={ask} aria-label={`حذف دفعة ${payment.date}`} title="حذف الدفعة"
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition hover:opacity-80"
      style={{ color: 'var(--fp-rose)', borderColor: 'color-mix(in srgb, #e11d48 30%, transparent)', backgroundColor: 'color-mix(in srgb, #e11d48 8%, transparent)' }}>
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  );
}

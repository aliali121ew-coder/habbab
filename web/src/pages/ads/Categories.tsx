import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Moon, Pill, Plug, Plus, Settings2, Shirt, ShoppingBasket, Tag, Wallet, X, type LucideIcon } from 'lucide-react';
import { fetchAdList, saveCategories } from './adsStore';

export const ICONS: Record<string, LucideIcon> = {
  'سلة غذائية': ShoppingBasket, 'رواتب': Wallet, 'صرف دواء وعمليات': Pill, 'أجهزة كهربائية': Plug, 'كسوة العيد': Shirt, 'سلة رمضانية': Moon,
};

/** The foundation's categories as tiles; «تعديل الفئات» adds and removes them. */
export function CategoryPicker({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const [list, setList] = useState<string[]>([]);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    fetchAdList().then(({ categories }) => { setList(categories); if (!value) onChange(categories[0]); }).catch((e: Error) => setError(e.message));
  }, []);
  // A published announcement may hold a category that was removed since.
  const shown = value && list.length && !list.includes(value) ? [...list, value] : list;

  const save = async (next: string[]) => {
    setError('');
    try { await saveCategories(next); setList(next); return true; }
    catch (e) { setError((e as Error).message); return false; }
  };
  const add = async () => {
    const fresh = name.trim();
    if (fresh.length < 2 || list.includes(fresh)) return;
    if (await save([...list, fresh])) { setName(''); onChange(fresh); }
  };
  const remove = async (gone: string) => {
    if (!window.confirm(`حذف فئة «${gone}»؟`)) return;
    const next = list.filter((c) => c !== gone);
    if (await save(next) && value === gone) onChange(next[0] ?? '');
  };
  // Enter adds the category and must not publish the announcement around it.
  const key = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void add(); } };

  return (
    <div className="ads-cats">
      <div className="ads-kinds" role="radiogroup" aria-label="فئة الإعلان">
        {shown.map((c) => {
          const Icon = ICONS[c] ?? Tag;
          return (
            <div key={c} className="ads-cat">
              <button type="button" role="radio" aria-checked={value === c} className={value === c ? 'on' : ''} onClick={() => onChange(c)}>
                <Icon size={21} strokeWidth={1.8} aria-hidden /><span>{c}</span>
              </button>
              {edit && list.includes(c) && list.length > 1 && <button type="button" className="ads-cat-x" onClick={() => void remove(c)} aria-label={`حذف ${c}`}><X size={13} aria-hidden /></button>}
            </div>
          );
        })}
      </div>
      {edit && (
        <div className="ads-cat-add">
          <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={key} maxLength={30} placeholder="اسم فئة جديدة" aria-label="اسم فئة جديدة" />
          <button type="button" className="ads-btn solid" onClick={() => void add()}><Plus size={16} aria-hidden />إضافة</button>
        </div>
      )}
      {error && <p className="ads-err" role="alert">{error}</p>}
      <button type="button" className="ads-cat-edit" onClick={() => setEdit((v) => !v)}>
        {edit ? <><Check size={15} aria-hidden />تم</> : <><Settings2 size={15} aria-hidden />تعديل الفئات</>}
      </button>
    </div>
  );
}

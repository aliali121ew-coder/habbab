// The age or the year of birth, whichever is easier: typing one fills the other. The year is
// what is kept (as text while it is being typed), so the age stays right as the years pass.
const thisYear = () => new Date().getUTCFullYear();

/** The year to save: null until four digits of a believable year are there. */
export const bornYear = (born: string) => {
  const year = Number(born);
  return born.length === 4 && year >= 1900 && year <= thisYear() ? year : null;
};
export const ageOf = (year: number | null | undefined) => (year ? thisYear() - year : null);

const digits = (text: string) => text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '');

export function AgeInputs({ born, onChange }: { born: string; onChange: (born: string) => void }) {
  const year = bornYear(born);
  const setAge = (text: string) => {
    const age = digits(text).slice(0, 3);
    onChange(age === '' ? '' : String(thisYear() - Math.min(120, Number(age))));
  };
  return (
    <div className="age-inputs">
      <label><span>العمر</span><input type="text" inputMode="numeric" dir="ltr" value={year === null ? '' : String(thisYear() - year)} onChange={(e) => setAge(e.target.value)} placeholder="35" /></label>
      <label><span>المواليد</span><input type="text" inputMode="numeric" dir="ltr" maxLength={4} value={born} onChange={(e) => onChange(digits(e.target.value).slice(0, 4))} placeholder="1990" /></label>
    </div>
  );
}

import { useSyncExternalStore } from 'react';

/** «صرف مساعدة»: the announcement the employee is handing out from, carried to the families or
 *  patients page so each aid recorded there counts against its number. */
export interface Dispense { id: number; title: string; category: string }

const KEY = 'ahbab:dispense';
const listeners = new Set<() => void>();
const raw = () => sessionStorage.getItem(KEY);

export function setDispense(next: Dispense | null) {
  if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
  else sessionStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}
export const getDispense = (): Dispense | null => JSON.parse(raw() ?? 'null') as Dispense | null;
export function useDispense(): Dispense | null {
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, raw);
  return getDispense();
}
/** Told after an aid is saved, so the remaining number on screen is read again. */
export const AID_SAVED = 'ahbab:aid-saved';
export const aidSaved = <T>(result: T) => { window.dispatchEvent(new Event(AID_SAVED)); return result; };

/** «تسجيل جديد» from the search: the page to add on, and what was typed, taken once. */
const NEW = 'ahbab:register';
export type Register = {
  name: string; phone: string;
  /** Everything already known of the person, to fill the window with. */
  person?: object;
  /** Open «صرف مساعدة» on the file once it is saved. */
  pay?: boolean;
  /** A patient to link to the file once it is saved. */
  patientId?: number;
};
export function askRegister(page: 'families' | 'patients', typed: string) {
  setDispense(null);
  const phone = /^[\d٠-٩+ ]+$/.test(typed);
  sessionStorage.setItem(NEW, JSON.stringify({ page, name: phone ? '' : typed, phone: phone ? typed : '' }));
}
/** «تسجيل مساعدة» for a family with no file yet: add the file, then pay from it. */
export function askFamilyFile(person: { name: string; phone: string }, patientId?: number) {
  setDispense(null);
  sessionStorage.setItem(NEW, JSON.stringify({ page: 'families', name: person.name, phone: person.phone, person, pay: !patientId, patientId }));
}
export function peekRegister(page: 'families' | 'patients'): Register | null {
  const asked = JSON.parse(sessionStorage.getItem(NEW) ?? 'null') as (Register & { page: string }) | null;
  return asked?.page === page ? asked : null;
}
export const clearRegister = () => sessionStorage.removeItem(NEW);

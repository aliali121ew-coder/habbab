import { api } from '../../api';
import { doneCheck } from '../../components/doneCheck';

export type Kind = 'family' | 'patient' | 'request';
export const KIND_LABEL: Record<Kind, string> = { family: 'عائلة متعففة', patient: 'مريض', request: 'طالب مساعدة' };

export interface Child { name: string; gender: string; birth: number | null; status: string; chronic: string; notes: string; /** Chosen on «إضافة عائلة»; sent after the family is saved. */ photo?: Blob; /** Ties a registered child to their photo. */ pid?: string; photoUrl?: string }
export interface Spouse { name: string; birth: number | null; chronic: string }
export interface PersonInput {
  kind: Kind; name: string; birth: number | null; phone: string; address: string; chronic: string;
  spouse: Spouse | null; children: Child[]; notes: string; follow?: Follow | null; /** The head's number, held when the window opened. */ serial?: string;
}
/** The follow-up card; kept by the registering foundation only. */
export interface Follow { category: string; socialStatus: string; delegateId: number | null; region: string; housing: string; rent: number; salary: number; aid: number; job: string }
export interface Aid {
  id: number; source: 'register' | 'family' | 'patient' | 'request'; date: string; type: string; amount: number | null;
  note: string; foundation: string; logo: string; own: boolean;
}
export interface Doc { id: number; name: string; type: string; size: number; date: string; url: string }
export interface Person {
  refs: string[]; photo: string | null; photoId: number | null; docs: Doc[];
  ref: string; name: string; kinds: Kind[]; birth: number | null; phone: string; address: string; chronic: string;
  spouse: Spouse | null; children: Child[]; notes: string; foundations: string[];
  files: { kind: 'family' | 'patient'; id: number }[];
  editable: (PersonInput & { id: number }) | null;
  codes: string[];
  aidCount: number; aidTotal: number; lastAid: Aid | null; aids: Aid[];
}
export interface AidInput { ref: string; date: string; type: string; amount: number; note: string }

export const reserveSerial = () => api<{ serial: string }>('/beneficiaries/serial', { method: 'POST' }).then((r) => r.serial);
export const searchPeople = (q: string) => api<{ items: Person[] }>('/beneficiaries/search', { method: 'POST', body: { q } }).then((r) => r.items);
// The record is saved first, then the children's new photos, each tied to its child.
async function withKidPhotos(body: PersonInput, save: (fields: PersonInput) => Promise<number>) {
  const chosen: { pid: string; photo: Blob }[] = [];
  const children = body.children.map(({ photo, photoUrl: _url, ...child }) => {
    if (!photo) return child;
    const pid = child.pid ?? crypto.randomUUID().slice(0, 12);
    chosen.push({ pid, photo });
    return { ...child, pid };
  });
  const id = await save({ ...body, children });
  // The record is saved; a photo that fails can be chosen again from «تعديل».
  for (const { pid, photo } of chosen) await addFile(`b${id}`, 'photo', photo, 'child', pid).catch(() => undefined);
}
export const addPerson = (body: PersonInput) => withKidPhotos(body, (fields) => api<{ id: number }>('/beneficiaries', { method: 'POST', body: fields }).then((r) => r.id))
  .then(() => doneCheck('تم تسجيل المستفيد'));
export const savePerson = (id: number, body: PersonInput) => withKidPhotos(body, (fields) => api(`/beneficiaries/${id}`, { method: 'PUT', body: fields }).then(() => id))
  .then(() => doneCheck('حُفظت التعديلات'));
export const addAid = (body: AidInput) => api('/beneficiaries/aids', { method: 'POST', body });
export const removeAid = (id: number) => api(`/beneficiaries/aids/${id}`, { method: 'DELETE' });

export const addFile = (ref: string, kind: 'photo' | 'doc', file: Blob, name: string, child?: string) => {
  const form = new FormData();
  form.set('ref', ref);
  form.set('kind', kind);
  form.set('file', file, name);
  if (child) form.set('child', child);
  return api('/beneficiaries/files', { method: 'POST', form });
};
export const removeFile = (id: number) => api(`/beneficiaries/files/${id}`, { method: 'DELETE' });

export const age = (birth: number | null) => (birth ? new Date().getFullYear() - birth : null);

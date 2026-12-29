import { aidSaved } from '../dispense';
// العوائل المتعففة, from the server (/api/families). The list is kept in memory only (not on
// the device: it is personal data and belongs to the signed-in foundation), so the home page,
// the patients page and the family file can read it at once after the families page loaded it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { doneCheck } from '../components/doneCheck';

// Delegates now come from the server (useLiveDelegates in components/families/DelegateChip).
export const DELEGATES = [];

const MONTHS_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

// This month and the three before it, for the month picker in the page header.
export const AVAILABLE_MONTHS = Array.from({ length: 4 }, (_, back) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - back);
  return { id: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}` };
});

export const INITIAL_FAMILIES = [];

// Device copies from before the server held families are cleared once (they were sample data).
try {
  for (const key of ['ahbab:families-v3', 'ahbab:families-saas-v2', 'ahbab:families-store-v1', 'ahbab:family-photos-v1']) localStorage.removeItem(key);
} catch { /* storage blocked */ }

let cache = [];
let loaded = false;
const listeners = new Set();
const publish = () => listeners.forEach((fn) => fn(cache));

export function clearFamiliesCache() {
  cache = [];
  loaded = false;
  publish();
}

/** The families last loaded from the server (empty until the first load). */
export function loadFamiliesStore() {
  return cache;
}

export async function fetchFamilies() {
  const data = await api('/families');
  cache = data.items;
  loaded = true;
  publish();
  return cache;
}

/** The families list with its loading state; any page that changes a family calls reload().
 *  `enabled` false (a foundation without the families section) asks the server nothing. */
export function useFamilies(enabled = true) {
  const [families, setFamilies] = useState(enabled ? cache : []);
  const [loading, setLoading] = useState(enabled && !loaded);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!enabled) return;
    setError('');
    try {
      await fetchFamilies();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return undefined;
    listeners.add(setFamilies);
    void reload();
    return () => { listeners.delete(setFamilies); };
  }, [reload, enabled]);
  return { families, loading, error, reload };
}

// The server-side query string for the register's search, filters and sort.
function pageQuery({ query = '', category = 'all', delegateId = 'all', paymentStatus = 'all', sort = 'payment:desc' }) {
  const params = new URLSearchParams({ sort });
  if (query.trim()) params.set('q', query.trim());
  if (category !== 'all') params.set('category', category);
  if (delegateId !== 'all') params.set('delegate', String(delegateId));
  if (paymentStatus !== 'all') params.set('pay', paymentStatus);
  return params;
}

/** Every family matching the register's filters (printing, exporting, the calendar). */
export async function fetchAllMatching(filters) {
  const params = pageQuery(filters);
  params.set('all', '1');
  const data = await api(`/families?${params}`);
  return data.items;
}

/** The families register one page at a time: searched, filtered and sorted by the server.
 *  `append` keeps the pages already shown (the phone's «عرض المزيد»); otherwise a page replaces
 *  the last. The figures (counts per category and delegate, this month's aid by kind) cover all
 *  of the user's families, not only the page. */
export function useFamiliesPage(filters, { append = false, size = 30 } = {}) {
  const [state, setState] = useState({ items: [], total: 0, page: 1, counts: null, delegates: {}, kinds: [], loading: true, error: '' });
  const key = JSON.stringify(filters);
  // A new search or filter starts again from the first page.
  const [at, setAt] = useState({ key, page: 1 });
  // A new search or filter forgets the page reached before (also when an earlier search comes back).
  if (at.key !== key) setAt({ key, page: 1 });
  const page = at.key === key ? at.page : 1;
  const setPage = useCallback((next) => setAt((cur) => {
    const current = cur.key === key ? cur.page : 1;
    return { key, page: typeof next === 'function' ? next(current) : next };
  }), [key]);
  const seq = useRef(0);
  const load = useCallback(async (target, keep) => {
    const run = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const params = pageQuery(JSON.parse(key));
      params.set('page', String(target));
      params.set('size', String(size));
      const data = await api(`/families?${params}`);
      if (run !== seq.current) return;
      // the family file, the patients page and the delegate card read the families seen so far
      const seen = new Map(cache.map((f) => [f.id, f]));
      for (const f of data.items) seen.set(f.id, f);
      cache = [...seen.values()];
      setState((s) => ({
        items: keep ? [...s.items.filter((f) => !data.items.some((n) => n.id === f.id)), ...data.items] : data.items,
        total: data.total, page: data.page, counts: data.counts, delegates: data.delegates, kinds: data.kinds, loading: false, error: '',
      }));
    } catch (failure) {
      if (run === seq.current) setState((s) => ({ ...s, loading: false, error: failure.message }));
    }
  }, [key, size]);
  useEffect(() => { void load(page, append && page > 1); }, [load, page, append]);
  // After a change the pages on screen are read again (all of them, when they were appended).
  const reload = useCallback(async () => {
    if (append && page > 1 && page * size > 100) { setPage(1); return; }
    if (append && page > 1) {
      const params = pageQuery(JSON.parse(key));
      params.set('page', '1');
      params.set('size', String(Math.min(100, page * size)));
      const data = await api(`/families?${params}`);
      setState((s) => ({ ...s, items: data.items, total: data.total, counts: data.counts, delegates: data.delegates, kinds: data.kinds }));
      return;
    }
    await load(page, false);
  }, [append, page, size, key, load]);
  const hasMore = state.items.length < state.total;
  return { ...state, size, setPage, loadMore: () => setPage((p) => p + 1), hasMore, reload };
}

export const getFamily = (id) => api(`/families/${id}`);

/** Files with the same head's four-part name at other foundations: [{ id, foundation, region }]. */
export const matchFamily = (headName) => api('/families/match', { method: 'POST', body: { headName } }).then((d) => d.items);

// The add dialog builds a whole family object; the server needs only what a person entered.
export async function createFamily(family, linkTo) {
  const { id } = await api('/families', {
    method: 'POST',
    body: {
      name: family.name,
      headName: family.headName,
      phone: family.phone || undefined,
      category: family.category,
      socialStatus: family.socialStatus,
      region: family.region,
      address: family.address,
      housing: family.housing,
      rent: family.rent,
      income: family.income,
      delegateId: family.delegate?.id ?? null,
      entitlements: family.entitlements,
      notes: family.notes,
      members: (family.members ?? []).map((m) => ({ name: m.name, relation: m.relation, age: m.age, gender: m.gender, status: m.status, chronic: m.chronic, notes: m.notes || undefined })),
      linkTo: linkTo ?? undefined,
      serial: family.serial,
      registerId: family.registerId,
    },
  });
  // The children's photos go once the members have their numbers; they keep the order they were sent in.
  if ((family.members ?? []).some((m) => m.photo)) {
    try {
      const saved = (await getFamily(id)).members ?? [];
      for (const [i, m] of family.members.entries()) if (m.photo && saved[i]) await saveMemberPhoto(id, saved[i].id, m.photo);
    } catch { /* the family is saved; a photo can be added from its file */ }
  }
  for (const visit of family.visits ?? []) {
    await api(`/families/${id}/visits`, { method: 'POST', body: { date: visit.date, delegateName: visit.delegateName, note: visit.note } });
  }
  doneCheck('تمت إضافة العائلة');
  return id;
}

export const updateFamily = (id, patch) => api(`/families/${id}`, { method: 'PATCH', body: patch });
// The tick shows only when the server agreed; a refusal passes through to the page.
const ticked = (label) => (result) => { doneCheck(label); return result; };
export const removePayment = (familyId, paymentId) => api(`/families/${familyId}/payments/${paymentId}`, { method: 'DELETE' }).then(ticked('حُذفت الدفعة'));
export const updatePayment = (familyId, paymentId, payment) => api(`/families/${familyId}/payments/${paymentId}`, { method: 'PATCH', body: payment });
/** @param {number} familyId @param {number} visitId @param {Blob} photo */
export function uploadVisitPhoto(familyId, visitId, photo) {
  const form = new FormData();
  form.set('image', photo, 'image');
  return api(`/families/${familyId}/visits/${visitId}/photo`, { method: 'POST', form });
}
const visitFields = (v) => ({ date: v.date, delegateName: v.delegateName, note: v.note, rating: v.rating || undefined });
// `photo` goes apart from the fields: only a newly chosen Blob is sent.
export async function updateVisit(familyId, visitId, visit) {
  await api(`/families/${familyId}/visits/${visitId}`, { method: 'PATCH', body: visitFields(visit) });
  if (visit.photo instanceof Blob) await uploadVisitPhoto(familyId, visitId, visit.photo);
}
export const removeVisit = (familyId, visitId) => api(`/families/${familyId}/visits/${visitId}`, { method: 'DELETE' }).then(ticked('حُذفت الزيارة'));
export const removeFamily = (id) => api(`/families/${id}`, { method: 'DELETE' }).then(ticked('حُذفت العائلة'));
export const payFamily = (id, payment) => api(`/families/${id}/payments`, {
  method: 'POST', body: { date: payment.date, amount: payment.amount, type: payment.type, receivedBy: payment.receivedBy, by: payment.by, note: payment.note, adId: payment.adId },
}).then(aidSaved);
export const bulkPayFamilies = (ids) => api('/families/bulk-pay', { method: 'POST', body: { ids, date: new Date().toISOString().slice(0, 10) } });
export async function visitFamily(id, visit) {
  const made = await api(`/families/${id}/visits`, { method: 'POST', body: visitFields(visit) });
  if (visit.photo) await uploadVisitPhoto(id, made.id, visit.photo);
}
// `photo` goes apart from the fields: a Blob is a new picture, null removes it.
async function saveMemberPhoto(id, memberId, photo) {
  const path = `/families/${id}/members/${memberId}/photo`;
  if (photo === null) return api(path, { method: 'DELETE' });
  if (!photo) return undefined;
  const form = new FormData();
  form.set('image', photo, 'image');
  return api(path, { method: 'POST', form });
}
/** @param {number} id @param {number} memberId @param {Blob} photo */
export const uploadMemberPhoto = (id, memberId, photo) => saveMemberPhoto(id, memberId, photo);
/** @param {number} id @param {any} member */
export async function addMember(id, { photo = undefined, ...member }) {
  const made = await api(`/families/${id}/members`, { method: 'POST', body: member });
  if (photo && made?.id) await saveMemberPhoto(id, made.id, photo);
  doneCheck('تمت إضافة الفرد');
}
/** @param {number} id @param {number} memberId @param {any} member */
export async function updateMember(id, memberId, { photo = undefined, ...member }) {
  const body = { ...member, chronic: member.chronic ?? '', phone: member.phone ?? '', notes: member.notes ?? '' };
  await api(`/families/${id}/members/${memberId}`, { method: 'PATCH', body });
  await saveMemberPhoto(id, memberId, photo);
  doneCheck('تم حفظ التعديلات');
}
export const memberToPatient = (id, memberId) => api(`/families/${id}/members/${memberId}/patient`, { method: 'POST' }).then(ticked('تم النقل إلى سجل المرضى'));
export const removeMember = (id, memberId) => api(`/families/${id}/members/${memberId}`, { method: 'DELETE' }).then(ticked('تمت إزالة الفرد'));

export async function uploadFamilyPhoto(id, blob) {
  const form = new FormData();
  form.set('image', blob, 'image');
  return api(`/families/${id}/photo`, { method: 'POST', form });
}

// A green tick drawn over everything after a step succeeds (saving a family, moving, deleting).
import './doneCheck.css';

export function doneCheck(label: string) {
  document.querySelector('.done-check')?.remove();
  const el = document.createElement('div');
  el.className = 'done-check';
  el.setAttribute('role', 'status');
  el.setAttribute('popover', 'manual'); // the top layer, so an open <dialog> does not cover it
  el.innerHTML = '<div><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7.5 7.5L37.5 19"/></svg><b></b></div>';
  el.querySelector('b')!.textContent = label;
  document.body.append(el);
  el.showPopover?.();
  setTimeout(() => el.remove(), 1700);
  window.dispatchEvent(new Event('ahbab:done'));
}

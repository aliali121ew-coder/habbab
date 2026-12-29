import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedBy, closedBecause, DEFAULTS, fallsOn, isDue, nextRun } from './policy.mjs';

const at = (text) => new Date(text); // local clock
const on = { ...DEFAULTS, on: true };
const plan = (extra) => ({ enabled: true, lastRun: '', time: '16:00', repeat: 'daily', ...extra });

test('sending window', () => {
  assert.equal(closedBecause(DEFAULTS, at('2026-12-29T12:00'), 0), 'off');
  assert.equal(closedBecause(on, at('2026-12-29T08:59'), 0), 'hours');
  assert.equal(closedBecause(on, at('2026-12-29T09:00'), 0), '');
  assert.equal(closedBecause(on, at('2026-12-29T21:00'), 0), 'hours');
  assert.equal(closedBecause({ ...on, days: [3] }, at('2026-12-29T12:00'), 0), 'day'); // a Tuesday
  assert.equal(closedBecause(on, at('2026-12-29T12:00'), 100), 'cap');
});

test('schedules come due once a day', () => {
  assert.equal(isDue(plan(), at('2026-12-29T15:59')), false);
  assert.equal(isDue(plan(), at('2026-12-29T16:00')), true);
  assert.equal(isDue(plan({ lastRun: '2026-12-29' }), at('2026-12-29T18:00')), false);
  assert.equal(isDue(plan({ enabled: false }), at('2026-12-29T18:00')), false);
  assert.equal(isDue(plan({ enabled: false, force: true }), at('2026-12-29T01:00')), true);
  assert.equal(isDue(plan({ repeat: 'once', date: '2026-12-28' }), at('2026-12-29T18:00')), false);
  assert.equal(isDue(plan({ repeat: 'weekly', weekday: 2 }), at('2026-12-29T18:00')), true);
});

test('day 31 falls on the last day of a short month', () => {
  assert.equal(fallsOn(plan({ repeat: 'monthly', day: 31 }), at('2027-02-28T10:00')), true);
  assert.equal(fallsOn(plan({ repeat: 'monthly', day: 31 }), at('2027-01-30T10:00')), false);
});

test('next turn', () => {
  assert.equal(nextRun(plan(), at('2026-12-29T10:00')), '2026-12-29 16:00');
  assert.equal(nextRun(plan({ lastRun: '2026-12-29' }), at('2026-12-29T17:00')), '2026-12-30 16:00');
  assert.equal(nextRun(plan({ repeat: 'monthly', day: 1 }), at('2026-12-29T17:00')), '2027-01-01 16:00');
  assert.equal(nextRun(plan({ enabled: false }), at('2026-12-29T10:00')), '');
});

test('blocks', () => {
  const blocks = [{ type: 's', id: 5 }, { type: 'd', id: 9, withSubscribers: true }, { type: 'd', id: 8 }, { type: 'p', id: '9647700000000' }];
  assert.ok(blockedBy(blocks, { type: 's', id: 5 }));
  assert.ok(!blockedBy(blocks, { type: 'd', id: 5 }));
  assert.ok(blockedBy(blocks, { type: 's', id: 1, delegateId: 9 }));
  assert.ok(!blockedBy(blocks, { type: 's', id: 1, delegateId: 8 }));
  assert.ok(blockedBy(blocks, { type: 'r', id: 1 }, '9647700000000'));
  assert.ok(!blockedBy(blocks, { type: 'r', id: 1 }));
});

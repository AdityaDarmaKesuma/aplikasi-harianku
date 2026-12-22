import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../www/js/schedule.js';

const make = (o) => S.cleanItem({ id: 'a', title: 'Tes', time: '07:00', repeat: 'daily', start: '2026-12-01', remind: 0, updatedAt: 0, ...o });
const d = (s) => new Date(s);

test('pengulangan', () => {
  assert.ok(S.occursOn(make(), '2026-12-22'));
  assert.ok(!S.occursOn(make(), '2026-11-30'));
  const w = make({ repeat: 'weekly', days: [2] });
  assert.ok(S.occursOn(w, '2026-12-22')); // Selasa
  assert.ok(!S.occursOn(w, '2026-12-23'));
  const o = make({ repeat: 'once', date: '2027-01-01' });
  assert.ok(S.occursOn(o, '2027-01-01'));
  assert.ok(!S.occursOn(o, '2027-01-02'));
});

test('minggu dimulai Senin, termasuk lintas tahun', () => {
  assert.deepEqual([S.weekOf('2026-12-27')[0], S.weekOf('2026-12-27')[6]], ['2026-12-21', '2026-12-27']);
  assert.equal(S.weekOf('2027-01-01')[0], '2026-12-28');
});

test('pengingat berbunyi pada waktunya dan hanya sekali', () => {
  const items = [make({ remind: 10 })];
  assert.equal(S.dueReminders(items, d('2026-12-22T06:49:59')).length, 0);
  const due = S.dueReminders(items, d('2026-12-22T06:50:00'));
  assert.equal(due.length, 1);
  assert.equal(S.dueReminders(items, d('2026-12-22T06:51:00'), { fired: { [due[0].fireKey]: 1 } }).length, 0);
  assert.equal(S.dueReminders(items, d('2026-12-22T06:55:00')).length, 0);
});

test('pengingat melewati tengah malam', () => {
  const early = S.dueReminders([make({ time: '00:05', remind: 10 })], d('2026-12-22T23:55:10'));
  assert.equal(early[0].key, '2026-12-23');
  const late = S.dueReminders([make({ time: '23:59' })], d('2026-12-23T00:01:00'));
  assert.equal(late[0].key, '2026-12-22');
});

test('tidak berbunyi kalau selesai, tanpa pengingat, atau baru dibuat setelah waktunya', () => {
  const now = d('2026-12-22T07:00:30');
  assert.equal(S.dueReminders([make()], now, { isDone: () => true }).length, 0);
  assert.equal(S.dueReminders([make({ remind: null })], now).length, 0);
  assert.equal(S.dueReminders([make({ updatedAt: +now })], now).length, 0);
});

test('kegiatan berikutnya', () => {
  const items = [make(), make({ id: 'b', time: '09:00' })];
  assert.equal(S.nextUp(items, d('2026-12-22T08:00:00')).item.id, 'b');
  const n = S.nextUp(items, d('2026-12-22T21:00:00'));
  assert.deepEqual([n.item.id, n.key], ['a', '2026-12-23']);
  assert.equal(S.nextUp([], new Date()), null);
});

test('teks hitung mundur', () => {
  const now = d('2026-12-22T08:00:00');
  assert.equal(S.untilText(d('2026-12-22T08:35:00'), now), '35 menit lagi');
  assert.equal(S.untilText(d('2026-12-22T10:10:00'), now), '2 jam 10 menit lagi');
  assert.equal(S.untilText(d('2026-12-23T09:00:00'), now), 'besok');
  assert.equal(S.untilText(d('2026-12-25T07:00:00'), now), '3 hari lagi');
});

test('data tidak valid ditolak', () => {
  assert.equal(make({ time: '25:00' }), null);
  assert.equal(make({ title: '  ' }), null);
  assert.equal(make({ repeat: 'weekly', days: [] }), null);
  assert.equal(make({ repeat: 'once', date: '2026-02-31' }), null);
  assert.equal(make({ id: '"><img>' }), null);
});

test('alarm Android: hanya yang akan datang, tidak ada ID kembar', () => {
  const items = [make({ remind: 10 }), make({ id: 'b', time: '20:00' }), make({ id: 'c', remind: null })];
  const now = d('2026-12-22T06:50:00');
  const plan = S.planReminders(items, now, { days: 2, isDone: (id, key) => id === 'b' && key === '2026-12-22' });
  const text = plan.map((p) => `${p.item?.id ?? 'ajakan'} ${S.keyOf(new Date(p.at))} ${S.timeOf(new Date(p.at))}`);
  assert.deepEqual(text, ['a 2026-12-23 06:50', 'b 2026-12-23 20:00', 'a 2026-12-24 06:50', 'ajakan 2026-12-24 09:00', 'b 2026-12-24 20:00']);
  assert.equal(new Set(plan.map((p) => p.id)).size, plan.length);
  assert.ok(plan.every((p) => p.id >= 100 && p.id < 2 ** 31));
  // ID tetap sama saat dihitung ulang, jadi alarm lama ditimpa, bukan digandakan.
  const later = S.planReminders(items, d('2026-12-23T12:00:00'), { days: 1 });
  assert.equal(later.find((p) => p.item?.id === 'a').id, plan[2].id);
});

test('alarm Android: tunda, sekali pakai, dan batas jumlah', () => {
  const now = d('2026-12-22T07:00:30');
  const once = make({ repeat: 'once', date: '2026-12-22', time: '07:00' });
  const snoozes = [{ id: 'a', key: '2026-12-22', at: +now + 600_000 }, { id: 'hilang', key: '2026-12-22', at: +now + 1 }];
  assert.deepEqual(S.planReminders([once], now, { snoozes }).map((p) => p.at), [+now + 600_000]);
  assert.equal(S.planReminders([once], now, { snoozes, isDone: () => true }).length, 0);
  const many = Array.from({ length: 40 }, (_, i) => make({ id: `x${i}`, time: `${String(i % 24).padStart(2, '0')}:30` }));
  const plan = S.planReminders(many, now);
  assert.ok(plan.length > 300 && plan.length <= 341, String(plan.length));
});

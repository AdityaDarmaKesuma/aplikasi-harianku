// Logika tanggal dan jadwal. Tidak menyentuh halaman, jadi mudah dites.

import { cleanCategoryId } from './categories.js';

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
  'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const PARTS = [
  { id: 'dini', name: 'Dini hari', from: 0, to: 4 },
  { id: 'pagi', name: 'Pagi', from: 4, to: 11 },
  { id: 'siang', name: 'Siang', from: 11, to: 15 },
  { id: 'sore', name: 'Sore', from: 15, to: 18 },
  { id: 'malam', name: 'Malam', from: 18, to: 24 },
];

const MIN = 60_000;
/** Pengingat yang telat lebih dari ini dianggap terlewat dan tidak dibunyikan. */
export const GRACE = 5 * MIN;

const pad = (n) => String(n).padStart(2, '0');

/** Date -> "2026-12-22" menurut jam setempat. */
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (key, n) => {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
};
export const at = (key, time) => {
  const d = fromKey(key);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};
export const timeOf = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const showTime = (time) => time.replace(':', '.');
export const showDate = (key, withYear = false) => {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
};
export const weekOf = (key) => {
  const monday = addDays(key, -((fromKey(key).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};
export const partOf = (time) => {
  const h = Number(time.slice(0, 2));
  return PARTS.find((p) => h >= p.from && h < p.to);
};

export function occursOn(item, key) {
  if (item.repeat === 'once') return item.date === key;
  if (key < item.start) return false;
  return item.repeat === 'daily' || item.days.includes(fromKey(key).getDay());
}

export const byTime = (a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
export const itemsOn = (items, key) => items.filter((i) => occursOn(i, key)).sort(byTime);

/** Kegiatan terdekat setelah `now`, dicari sampai 7 hari ke depan. */
export function nextUp(items, now, isDone = () => false) {
  const today = keyOf(now);
  for (let i = 0; i <= 7; i++) {
    const key = addDays(today, i);
    const item = itemsOn(items, key).find((x) => at(key, x.time) > now && !isDone(x.id, key));
    if (item) return { item, key, when: at(key, item.time) };
  }
  return null;
}

export function untilText(when, now) {
  const mins = Math.ceil((when - now) / MIN);
  if (mins <= 1) return 'sebentar lagi';
  if (mins < 60) return `${mins} menit lagi`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `${h} jam ${m} menit lagi` : `${h} jam lagi`;
  const days = Math.round((fromKey(keyOf(when)) - fromKey(keyOf(now))) / 86_400_000);
  return days === 1 ? 'besok' : `${days} hari lagi`;
}

export function repeatText(item) {
  if (item.repeat === 'daily') return 'Setiap hari';
  if (item.repeat === 'once') return showDate(item.date, true);
  const days = WEEK_ORDER.filter((d) => item.days.includes(d));
  if (days.length === 7) return 'Setiap hari';
  if (days.join() === '1,2,3,4,5') return 'Senin sampai Jumat';
  if (days.join() === '6,0') return 'Akhir pekan';
  return days.map((d) => (days.length > 2 ? DAY_SHORT : DAY_NAMES)[d]).join(', ');
}

export function remindText(remind) {
  if (remind === null) return 'Tanpa pengingat';
  return remind === 0 ? 'Diingatkan tepat waktu' : `Diingatkan ${remind} menit sebelumnya`;
}

export const fireKey = (id, key, fireAt) => `${id}|${key}|${fireAt}`;

/** Semua pengingat yang harus berbunyi sekarang. */
export function dueReminders(items, now, { fired = {}, isDone = () => false } = {}) {
  const t = +now;
  const today = keyOf(now);
  const due = [];
  // Kemarin: kegiatan 23.59 yang dicek lewat tengah malam.
  // Besok: kegiatan 00.05 dengan pengingat 10 menit sebelumnya.
  for (const key of [addDays(today, -1), today, addDays(today, 1)]) {
    for (const item of itemsOn(items, key)) {
      if (item.remind === null || isDone(item.id, key)) continue;
      const fireAt = +at(key, item.time) - item.remind * MIN;
      const id = fireKey(item.id, key, fireAt);
      if (fireAt > t || t - fireAt >= GRACE) continue;
      if (fireAt < item.updatedAt || fired[id]) continue;
      due.push({ item, key, fireKey: id });
    }
  }
  return due;
}

/** Angka tetap untuk satu alarm. Android butuh angka, bukan teks. */
function alarmId(text) {
  let n = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 0x01000193);
  return ((n >>> 0) % 0x7fffff00) + 100; // angka kecil disisakan untuk notifikasi tes
}

/**
 * Alarm yang dititipkan ke Android, urut waktu: [{ id, at, item, key }].
 * Android membatasi 500 alarm per aplikasi, jadi hanya beberapa hari penuh ke depan yang dipasang.
 * Kalau masih ada jadwal rutin setelahnya, pada hari terakhir ada ajakan membuka aplikasi (tanpa `item`).
 */
export function planReminders(items, now, { isDone = () => false, snoozes = [], days = 60, limit = 300 } = {}) {
  const t = +now;
  const today = keyOf(now);
  const plan = [];
  const add = (text, when, item, key) => {
    let id = alarmId(text);
    while (plan.some((p) => p.id === id)) id += 1;
    plan.push({ id, at: when, item, key });
  };
  for (const s of snoozes) {
    const item = items.find((i) => i.id === s.id);
    if (item && s.at > t && !isDone(s.id, s.key)) add(`tunda|${s.id}|${s.key}|${s.at}`, s.at, item, s.key);
  }
  const wanted = items.filter((i) => i.remind !== null);
  let last = today;
  for (let n = 0; n <= days && plan.length < limit; n++) {
    last = addDays(today, n);
    for (const item of itemsOn(wanted, last)) {
      const when = +at(last, item.time) - item.remind * MIN;
      if (when > t && !isDone(item.id, last)) add(fireKey(item.id, last, when), when, item, last);
    }
  }
  const nudge = +at(last, '09:00');
  if (nudge > t && wanted.some((i) => i.repeat !== 'once')) add('ajakan', nudge, null, last);
  return plan.sort((a, b) => a.at - b.at);
}

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && keyOf(fromKey(v)) === v;
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const REMIND_OPTIONS = [null, 0, 5, 10, 15, 30];

/** Merapikan data dari luar (penyimpanan atau file backup). Null kalau tidak valid. */
export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 80) : '';
  if (!title || !isTime(raw.time) || typeof raw.id !== 'string' || !/^[\w-]{1,64}$/.test(raw.id)) return null;
  if (!['once', 'daily', 'weekly'].includes(raw.repeat)) return null;
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
  if (raw.repeat === 'weekly' && !days.length) return null;
  if (raw.repeat === 'once' && !isDate(raw.date)) return null;
  return {
    id: raw.id,
    title,
    time: raw.time,
    repeat: raw.repeat,
    date: raw.repeat === 'once' ? raw.date : null,
    days: raw.repeat === 'weekly' ? days : [],
    start: isDate(raw.start) ? raw.start : keyOf(new Date()),
    remind: REMIND_OPTIONS.includes(raw.remind) ? raw.remind : 0,
    note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '',
    category: cleanCategoryId(raw.category),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

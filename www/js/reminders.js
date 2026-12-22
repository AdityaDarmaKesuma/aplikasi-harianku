// Pengingat versi web: berbunyi selama halaman masih terbuka.
// Di versi APK, bunyi dan notifikasinya diurus alarm Android lewat native.js.
import { GRACE, dueReminders, keyOf, showTime } from './schedule.js';
import { isDone, state, update } from './store.js';
import { play } from './sound.js';
import * as native from './native.js';

export const SNOOZE_MINUTES = 10;

/** 'unsupported' | 'default' | 'granted' | 'denied' */
export const permission = () => (native.isNative ? native.permission() : webPermission());
const webPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');

export async function askPermission() {
  if (native.isNative) return native.askPermission();
  if (permission() === 'default') await Notification.requestPermission();
  return permission();
}

async function showSystem(title, body, { tag, data, actions, silent }) {
  if (permission() !== 'granted') return false;
  const options = { body, tag, data, silent, icon: 'icons/icon-192.png', badge: 'icons/badge.png' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.active) await reg.showNotification(title, { ...options, actions, renotify: true });
    else new Notification(title, options);
    return true;
  } catch { return false; }
}

function ring() {
  const { sound, repeat } = state.settings;
  const played = play(sound, repeat);
  if (sound !== 'senyap') navigator.vibrate?.(Array.from({ length: repeat || 20 }, () => [300, 150, 300, 900]).flat());
  return played || sound === 'senyap'; // true = notifikasi sistem tidak perlu ikut bunyi
}

function fire(item, key, onFire) {
  if (native.isNative) { onFire(item, key); return; }
  const silent = ring();
  const body = [`Pukul ${showTime(item.time)}`, item.note].filter(Boolean).join('\n');
  showSystem(item.title, body, {
    tag: `${item.id}|${key}`,
    data: { id: item.id, key },
    silent,
    actions: [
      { action: 'done', title: 'Selesai' },
      { action: 'snooze', title: `Tunda ${SNOOZE_MINUTES} menit` },
    ],
  });
  onFire(item, key);
}

export const test = () => (native.isNative ? native.test() : webTest());
const webTest = () => showSystem('Tes notifikasi Harianku', 'Kalau ini muncul, notifikasi sudah aktif.', {
  tag: 'tes', data: {}, silent: ring(), actions: [],
});

export const snooze = (id, key) => update((s) => {
  s.snoozes = s.snoozes.filter((x) => !(x.id === id && x.key === key));
  s.snoozes.push({ id, key, at: Date.now() + SNOOZE_MINUTES * 60_000 });
});

export function check(onFire, now = new Date()) {
  const due = dueReminders(state.items, now, { fired: state.fired, isDone });
  const snoozed = state.snoozes.filter((x) => x.at <= +now);
  if (!due.length && !snoozed.length) return;
  // Catat dulu baru bunyikan, supaya tidak berbunyi dua kali.
  update((s) => {
    for (const d of due) s.fired[d.fireKey] = +now;
    s.snoozes = s.snoozes.filter((x) => x.at > +now);
  });
  for (const d of due) fire(d.item, d.key, onFire);
  for (const x of snoozed) {
    const item = state.items.find((i) => i.id === x.id);
    if (item && +now - x.at < GRACE && !isDone(x.id, x.key ?? keyOf(now))) fire(item, x.key, onFire);
  }
}

export function startTicker(fn) {
  try {
    const worker = new Worker('js/ticker.js');
    worker.onmessage = fn;
    worker.onerror = () => { worker.terminate(); setInterval(fn, 5000); };
  } catch { setInterval(fn, 5000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fn(); });
}

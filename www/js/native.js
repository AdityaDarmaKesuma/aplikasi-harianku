// Jembatan ke Android. Hanya dipakai di versi APK, di web semuanya dilewati.
// Pengingat dititipkan ke alarm Android, jadi tetap berbunyi saat aplikasi ditutup.
import { fromKey, planReminders, showTime } from './schedule.js';
import { isDone, state } from './store.js';
import { MAX_MINUTES } from './sound.js';

const cap = window.Capacitor;
export const isNative = cap?.isNativePlatform?.() === true;
const { LocalNotifications, App, SystemBars, Filesystem, Share, Perangkat, Pembaruan } = cap?.Plugins ?? {};

const TEST_ID = 1;
const TEST_DELAY = 10_000;

let permissionNow = 'default';
export const permission = () => permissionNow;
let version = '';
/** Nomor versi yang sedang dipakai, misalnya 1.2.0. Bisa lebih baru dari APK-nya kalau halamannya sudah diperbarui. */
export const appVersion = () => version;
let device = { merek: '', bebasBaterai: true };
export const deviceInfo = () => device;

const readPermission = ({ display }) => ({ granted: 'granted', denied: 'denied' }[display] ?? 'default');

async function refresh() {
  permissionNow = readPermission(await LocalNotifications.checkPermissions());
  device = await Perangkat.info();
}

export async function askPermission() {
  permissionNow = readPermission(await LocalNotifications.requestPermissions());
  await sync();
  return permissionNow;
}

// ---------- Alarm ----------

/** Di Android, nada menempel pada saluran notifikasi dan tidak bisa diubah setelah dibuat. */
async function ensureChannel() {
  const { sound, repeat } = state.settings;
  // "Sampai dimatikan" (0) memakai file terpanjang yang diulang terus oleh Android.
  const file = sound === 'senyap' ? sound : `${sound}_${repeat || 10}`;
  const id = sound === 'senyap' || repeat ? `nada-${file}` : `nada-${sound}_terus`;
  await LocalNotifications.createChannel({
    id, name: 'Pengingat jadwal', description: 'Bunyi saat jadwalmu tiba',
    sound: `${file}.ogg`, importance: 5, visibility: 1, vibration: sound !== 'senyap',
  });
  return id;
}

async function dropOldChannels(current) {
  const { channels } = await LocalNotifications.listChannels();
  for (const { id } of channels) {
    if (id.startsWith('nada-') && id !== current) await LocalNotifications.deleteChannel({ id });
  }
}

/** bunyiTerus dibaca oleh tambahan kita di plugin notifikasi (folder patches). */
const base = (id, channelId) => ({
  id, channelId,
  // Android 16 membungkam pengingat baru yang tidak punya grup selama pengingat lama masih tampil.
  group: `pengingat-${id}`,
  smallIcon: 'ic_pengingat', iconColor: '#1763ad', ...(channelId.endsWith('_terus') && { bunyiTerus: MAX_MINUTES }),
});

function toNotification({ id, at, item, key }, channelId) {
  const schedule = { at: new Date(at).toISOString(), allowWhileIdle: true };
  if (!item) {
    return { ...base(id, channelId), schedule, title: 'Buka Harianku sebentar', body: 'Supaya pengingat jadwalmu tetap berjalan.', extra: {} };
  }
  const body = [`Pukul ${showTime(item.time)}`, item.note].filter(Boolean).join('\n');
  return { ...base(id, channelId), schedule, title: item.title, body, largeBody: body, actionTypeId: 'pengingat', extra: { id: item.id, key } };
}

let known = null; // id -> isi alarm yang sudah dititipkan. Null = belum tahu, titipkan semuanya.

async function syncNow() {
  await refresh();
  if (permissionNow !== 'granted') { known = null; return; }
  const channelId = await ensureChannel();
  const plan = planReminders(state.items, new Date(), { isDone, snoozes: state.snoozes });
  const want = new Map(plan.map((p) => [p.id, toNotification(p, channelId)]));
  if (!known) {
    // Alarm bisa hilang tanpa pemberitahuan (misalnya aplikasi dipaksa berhenti), jadi pasang ulang semua.
    const { notifications } = await LocalNotifications.getAll({ state: 'SCHEDULED' });
    known = new Map(notifications.filter((n) => n.id !== TEST_ID).map((n) => [n.id, '']));
  }
  const gone = [...known.keys()].filter((id) => !want.has(id));
  const fresh = [...want].filter(([id, n]) => known.get(id) !== JSON.stringify(n)).map(([, n]) => n);
  known = null; // kalau salah satu langkah gagal, sinkron berikutnya mengulang dari awal
  if (gone.length) await LocalNotifications.cancel({ notifications: gone.map((id) => ({ id })) });
  if (fresh.length) await LocalNotifications.schedule({ notifications: fresh });
  await dropOldChannels(channelId);
  known = new Map([...want].map(([id, n]) => [id, JSON.stringify(n)]));
}

let running = null;
let again = false;
/** Mencocokkan alarm Android dengan jadwal terbaru. Panggilan yang beruntun digabung. */
export function sync() {
  if (!isNative) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      try { await syncNow(); } catch (err) { console.error('Gagal memasang pengingat', err); }
    } while (again);
    running = null;
  })();
  return running;
}

/** Menutup notifikasi sebuah kegiatan, sekaligus menghentikan nadanya. */
export async function dismiss(id, key) {
  const { notifications } = await LocalNotifications.getAll({ state: 'TRIGGERED' });
  const ids = notifications.filter((n) => n.extra?.id === id && n.extra?.key === key).map((n) => n.id);
  if (ids.length) await LocalNotifications.removeDeliveredNotificationsById({ ids });
}

/** Buang catatan notifikasi lama yang sudah tidak tampil. */
async function cleanUp() {
  const { notifications: shown } = await LocalNotifications.getDeliveredNotifications();
  const visible = new Set(shown.map((n) => n.id));
  const { notifications } = await LocalNotifications.getAll({ state: 'TRIGGERED' });
  const ids = notifications.map((n) => n.id).filter((id) => !visible.has(id));
  if (ids.length) await LocalNotifications.removeDeliveredNotificationsById({ ids });
}

/** Tes dikirim lewat jalur alarm yang sama, supaya bisa dicoba dengan layar terkunci. */
export async function test() {
  if (permissionNow !== 'granted') return false;
  await LocalNotifications.schedule({
    notifications: [{
      ...base(TEST_ID, await ensureChannel()), title: 'Tes pengingat Harianku', body: 'Kalau ini muncul dan berbunyi, pengingatmu siap.',
      extra: {}, schedule: { at: new Date(Date.now() + TEST_DELAY).toISOString(), allowWhileIdle: true },
    }],
  });
  return true;
}

// ---------- Perangkat ----------

const STRICT = ['xiaomi', 'redmi', 'poco', 'oppo', 'realme', 'oneplus', 'vivo', 'iqoo', 'huawei', 'honor'];
export const needsAutostart = () => STRICT.includes(device.merek.toLowerCase());
export const openSetting = (name) => Perangkat[name]();

export async function shareFile(name, text) {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
  await Share.share({ title: 'Backup Harianku', files: [uri] });
}

/** WebView sebelum versi 140 tidak menggambar di belakang bilah HP, jadi warnanya selalu gelap. */
const behindBars = Number(navigator.userAgent.match(/Chrome\/(\d+)/)?.[1]) >= 140;
export function paintBars(theme, brightSky) {
  if (!isNative) return;
  SystemBars.setStyle({ bar: 'StatusBar', style: brightSky && behindBars ? 'LIGHT' : 'DARK' }); // ikon gelap di langit terang
  SystemBars.setStyle({ bar: 'NavigationBar', style: theme === 'dark' || !behindBars ? 'DARK' : 'LIGHT' });
}

/** Nomor versi terakhir yang terbit di GitHub. */
export const latestVersion = async () => (await Pembaruan.terbaru()).versi;

let prepared = { version: null, how: null };
/** Cara memasang versi baru: 'langsung' (sudah diunduh, tinggal ditekan), 'apk', atau null kalau belum diketahui. */
export const howToUpdate = (next) => (prepared.version === next ? prepared.how : null);
/** Mengunduh versi baru diam-diam. Kalau tidak ada internet, dicoba lagi saat aplikasi dibuka. */
export async function prepareUpdate(next) {
  if (!next || howToUpdate(next)) return;
  try {
    const { siap } = await Pembaruan.siapkan({ versi: next });
    prepared = { version: next, how: siap ? 'langsung' : 'apk' };
  } catch { /* belum bisa diunduh */ }
}
/** Memuat ulang aplikasi dengan halaman baru. */
export const applyUpdate = (next) => Pembaruan.pasang({ versi: next });

export async function start({ onAction, onBack, onChange, onUpdated }) {
  if (!isNative) return;
  document.documentElement.classList.add('native');
  ({ versi: version } = await Pembaruan.info());
  App.addListener('backButton', () => { if (!onBack()) App.minimizeApp(); });
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'pengingat', actions: [{ id: 'done', title: 'Selesai' }, { id: 'snooze', title: 'Tunda 10 menit' }] }],
  });
  LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const { id, key } = notification?.extra ?? {};
    if (id && fromKey(key ?? '').getTime()) onAction(actionId === 'tap' ? 'open' : actionId, id, key);
  });
  const update = async () => { await sync(); onChange(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  await update();
  await cleanUp();
  // Tanpa kabar ini, halaman yang baru diperbarui dianggap rusak dan dikembalikan ke versi sebelumnya.
  const { baru } = await Pembaruan.berhasil();
  if (baru) onUpdated(version);
}

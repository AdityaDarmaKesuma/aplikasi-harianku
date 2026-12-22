// Pemberitahuan versi baru, hanya dipakai di versi APK. Yang dibaca hanya nomor versi terakhir di GitHub.
const LATEST = 'https://api.github.com/repos/AdityaDarmaKesuma/aplikasi-harianku/releases/latest';
export const DOWNLOAD = 'https://harianku.adityadarma.site/download/';
const KEY = 'harianku:versi';
const EVERY = 12 * 60 * 60_000;

const parts = (v) => /^v?(\d+)\.(\d+)\.(\d+)/.exec(v ?? '')?.slice(1).map(Number) ?? null;

/** Apakah versi a lebih baru dari b. Nomor yang tidak dikenali dianggap tidak lebih baru. */
export function isNewer(a, b) {
  const [x, y] = [parts(a), parts(b)];
  if (!x || !y) return false;
  const i = x.findIndex((n, j) => n !== y[j]);
  return i >= 0 && x[i] > y[i];
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}
let saved = read(); // { at, latest, hidden }
function write(changes) {
  saved = { ...saved, ...changes };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* penyimpanan penuh, coba lagi nanti */ }
}

/** Nomor versi baru, atau null kalau yang terpasang sudah terbaru. */
export const available = (current) => (isNewer(saved.latest, current) ? parts(saved.latest).join('.') : null);
export const isHidden = (version) => saved.hidden === version;
export const hide = (version) => write({ hidden: version });

let busy = false;
/** Memeriksa paling sering tiap 12 jam. Kalau gagal (misalnya offline), dicoba lagi saat aplikasi dibuka. */
export async function check(now = Date.now()) {
  if (busy || (now >= saved.at && now - saved.at < EVERY)) return;
  busy = true;
  try {
    const res = await fetch(LATEST, { headers: { accept: 'application/vnd.github+json' } });
    const { tag_name: tag } = res.ok ? await res.json() : {};
    if (parts(tag)) write({ at: now, latest: tag });
  } catch { /* tidak ada internet */ } finally { busy = false; }
}

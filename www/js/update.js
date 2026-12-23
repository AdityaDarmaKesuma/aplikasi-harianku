// Pemberitahuan versi baru, hanya dipakai di versi APK. Yang dibaca hanya nomor versi terakhir di GitHub.
export const DOWNLOAD = 'https://harianku.adityadarma.site/download/';
const KEY = 'harianku:versi';
const EVERY = 60 * 60_000;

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

let running = null;
/**
 * Memeriksa paling sering tiap 1 jam, kecuali `force` (tombol Cek pembaruan). Menghasilkan false kalau gagal,
 * misalnya karena offline, lalu dicoba lagi saat aplikasi dibuka.
 */
export function check(readLatest, now = Date.now(), force = false) {
  if (running) return running;
  if (!force && now >= saved.at && now - saved.at < EVERY) return Promise.resolve(true);
  running = (async () => {
    try {
      const latest = await readLatest();
      if (!parts(latest)) return false;
      write({ at: now, latest });
      return true;
    } catch { return false; } finally { running = null; }
  })();
  return running;
}

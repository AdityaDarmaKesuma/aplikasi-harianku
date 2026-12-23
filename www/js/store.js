// Semua data disimpan di perangkat ini lewat localStorage.
import { addDays, cleanItem, keyOf } from './schedule.js';
import { TONES } from './sound.js';
import { cleanCategories } from './categories.js';

const KEY = 'harianku:v1';
const KEEP_DAYS = 90;
const SOUNDS = [...Object.keys(TONES), 'senyap'];
/** Berapa kali nada diulang. 0 berarti sampai dimatikan. */
export const REPEATS = [1, 3, 5, 10, 0];
export const THEMES = ['auto', 'light', 'dark'];

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

function cleanDone(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, ids] of Object.entries(raw)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key) && Array.isArray(ids)) {
      const ok = ids.filter((x) => typeof x === 'string');
      if (ok.length) out[key] = ok;
    }
  }
  return out;
}

function clean(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const s = r.settings && typeof r.settings === 'object' ? r.settings : {};
  return {
    items: (Array.isArray(r.items) ? r.items : []).map(cleanItem).filter(Boolean),
    categories: cleanCategories(r.categories),
    done: cleanDone(r.done),
    fired: r.fired && typeof r.fired === 'object' ? r.fired : {},
    snoozes: Array.isArray(r.snoozes) ? r.snoozes.filter((x) => x && Number.isFinite(x.at)) : [],
    settings: {
      sound: SOUNDS.includes(s.sound) ? s.sound : 'lonceng',
      repeat: REPEATS.includes(s.repeat) ? s.repeat : 5,
      theme: THEMES.includes(s.theme) ? s.theme : 'auto',
      hideNotifCard: s.hideNotifCard === true,
    },
  };
}

function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(null); }
}

export let state = load();

/** Ubah data lalu simpan. Mengembalikan false kalau penyimpanan gagal. */
export function update(fn) {
  state = load(); // ambil yang terbaru, siapa tahu diubah dari tab lain
  fn(state);
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { ok = false; }
  emit();
  return ok;
}

export function reload() { state = load(); }
window.addEventListener('storage', (e) => {
  if (e.key === KEY || e.key === null) { reload(); emit(); }
});

export const isDone = (id, key) => state.done[key]?.includes(id) ?? false;

export const setDone = (id, key, value) => update((s) => {
  const ids = new Set(s.done[key]);
  if (value) ids.add(id); else ids.delete(id);
  if (ids.size) s.done[key] = [...ids]; else delete s.done[key];
  if (value) s.snoozes = s.snoozes.filter((x) => !(x.id === id && x.key === key));
});

export const saveItem = (item) => update((s) => {
  const i = s.items.findIndex((x) => x.id === item.id);
  if (i < 0) s.items.push(item); else s.items[i] = item;
  s.snoozes = s.snoozes.filter((x) => x.id !== item.id);
});

export const removeItem = (id) => update((s) => {
  s.items = s.items.filter((x) => x.id !== id);
  s.snoozes = s.snoozes.filter((x) => x.id !== id);
});

/** Kategori sebuah jadwal, atau null kalau tidak punya. */
export const categoryOf = (item) => state.categories.find((c) => c.id === item.category) ?? null;

export const saveCategory = (category) => update((s) => {
  const i = s.categories.findIndex((c) => c.id === category.id);
  if (i < 0) s.categories.push(category); else s.categories[i] = category;
});

/** Jadwalnya tidak ikut terhapus. Mengembalikan fungsi untuk mengurungkan, atau null kalau gagal disimpan. */
export function removeCategory(id) {
  const index = state.categories.findIndex((c) => c.id === id);
  const category = state.categories[index];
  const used = state.items.filter((i) => i.category === id).map((i) => i.id);
  const ok = update((s) => {
    s.categories = s.categories.filter((c) => c.id !== id);
    for (const i of s.items) if (i.category === id) i.category = null;
  });
  return ok ? () => update((s) => {
    s.categories.splice(index, 0, category);
    for (const i of s.items) if (used.includes(i.id)) i.category = id;
  }) : null;
}

/** Buang catatan lama supaya penyimpanan tidak membengkak. */
export function prune(now = new Date()) {
  const limit = addDays(keyOf(now), -KEEP_DAYS);
  const oldFire = +now - 3 * 86_400_000;
  const stale = Object.keys(state.done).some((k) => k < limit)
    || Object.values(state.fired).some((t) => t < oldFire);
  if (!stale) return;
  update((s) => {
    for (const k of Object.keys(s.done)) if (k < limit) delete s.done[k];
    for (const [k, t] of Object.entries(s.fired)) if (!(t >= oldFire)) delete s.fired[k];
  });
}

export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const exportData = () => JSON.stringify({
  app: 'harianku', version: 1, exportedAt: new Date().toISOString(),
  items: state.items, categories: state.categories, done: state.done,
}, null, 2);

/** Membaca file backup. Melempar Error dengan pesan yang bisa ditampilkan. */
export function parseBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('File ini bukan backup Harianku.'); }
  if (raw?.app !== 'harianku' || !Array.isArray(raw.items)) throw new Error('File ini bukan backup Harianku.');
  const items = raw.items.map(cleanItem).filter(Boolean);
  const categories = Array.isArray(raw.categories) ? cleanCategories(raw.categories) : []; // backup lama belum punya
  return { items, categories, done: cleanDone(raw.done), skipped: raw.items.length - items.length };
}

export const importData = (data, mode) => update((s) => {
  const known = new Set(s.categories.map((c) => c.id));
  if (mode === 'replace' && data.categories.length) s.categories = data.categories;
  else s.categories.push(...data.categories.filter((c) => !known.has(c.id)));
  if (mode === 'replace') {
    s.items = data.items; s.done = data.done; s.snoozes = [];
    return;
  }
  const map = new Map(s.items.map((i) => [i.id, i]));
  for (const i of data.items) if (!map.has(i.id)) map.set(i.id, i);
  s.items = [...map.values()];
  for (const [k, ids] of Object.entries(data.done)) s.done[k] = [...new Set([...(s.done[k] ?? []), ...ids])];
});

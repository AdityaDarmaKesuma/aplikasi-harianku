// Kategori jadwal. Tidak menyentuh halaman, jadi mudah dites.

/** Pilihan warna. Nilainya ada di style.css sebagai --k-<id> dan --k-<id>-ink. */
export const COLORS = [
  ['biru', 'Biru'], ['toska', 'Toska'], ['hijau', 'Hijau'], ['kuning', 'Kuning'],
  ['jingga', 'Jingga'], ['merah', 'Merah'], ['pink', 'Merah muda'], ['ungu', 'Ungu'],
];
const DEFAULTS = [
  { id: 'kerja', name: 'Kerja', color: 'biru' },
  { id: 'kuliah', name: 'Kuliah', color: 'ungu' },
  { id: 'ibadah', name: 'Ibadah', color: 'hijau' },
  { id: 'olahraga', name: 'Olahraga', color: 'jingga' },
  { id: 'keluarga', name: 'Keluarga', color: 'pink' },
];
export const MAX = 12;
export const NAME_LENGTH = 20;

const isId = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
export const cleanCategoryId = (v) => (isId(v) ? v : null);

/** Merapikan daftar dari penyimpanan atau backup. Kalau belum pernah ada, dipakai daftar bawaan. */
export function cleanCategories(raw) {
  if (!Array.isArray(raw)) return DEFAULTS.map((c) => ({ ...c }));
  const out = new Map();
  for (const c of raw) {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, NAME_LENGTH) : '';
    if (!name || !isId(c.id) || out.has(c.id)) continue;
    out.set(c.id, { id: c.id, name, color: COLORS.some(([id]) => id === c.color) ? c.color : 'biru' });
  }
  return [...out.values()];
}

/** Apakah nama itu sudah dipakai kategori lain. Huruf besar dan kecil dianggap sama. */
export const nameTaken = (categories, name, ownId = null) => categories
  .some((c) => c.id !== ownId && c.name.toLowerCase() === name.trim().toLowerCase());

/** Warna pertama yang belum dipakai, supaya kategori baru langsung berbeda. */
export const freeColor = (categories) => (COLORS.find(([id]) => !categories.some((c) => c.color === id)) ?? COLORS[0])[0];

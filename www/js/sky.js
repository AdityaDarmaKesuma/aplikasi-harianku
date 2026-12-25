// Warna dan letak benda di pemandangan. Hanya hitungan, jadi mudah dites.

// [jam, langit atas (tempat teks), langit bawah, gunung, bukit, sawah]
// Jam 7 dan 16.5 ditulis dua kali: langitnya berpindah antara gelap dan terang tanpa warna tengah yang membuat teks sulit dibaca.
const STOPS = [
  [0, '#0d1238', '#2a2f74', '#232a66', '#171d4c', '#10163c'],
  [4, '#1b1d57', '#5a4596', '#372f74', '#26245c', '#1b1c49'],
  [5.5, '#3a3585', '#f0907a', '#6a4f92', '#3f4478', '#2d4a63'],
  [7, '#2863a3', '#ffd79a', '#5d7fb0', '#3c7d78', '#2f6b52'],
  [7, '#8ccbf0', '#ffe9bf', '#7ea9c9', '#57a08a', '#3f8a5f'],
  [10, '#7cc6f2', '#cfeefc', '#6f9fc4', '#55a37c', '#3f8f57'],
  [14, '#76c1f0', '#d6f0fb', '#6f9fc4', '#57a578', '#429155'],
  [16.5, '#9ccdee', '#ffe3ae', '#8a9cc0', '#6f9d72', '#5a8a4e'],
  [16.5, '#385f9b', '#ffc27d', '#7a7aa8', '#5a7f72', '#44704f'],
  [17.7, '#5a3a86', '#ff8a5c', '#6d4580', '#4a4470', '#35395c'],
  [19, '#231f5c', '#7a4a94', '#3b2f70', '#2a2658', '#1e1d47'],
  [21, '#0f1440', '#30357c', '#262c69', '#191f4f', '#11173e'],
  [24, '#0d1238', '#2a2f74', '#232a66', '#171d4c', '#10163c'],
];

export const LIGHT_INK = '#ffffff';
export const DARK_INK = '#171b3d';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

/** Langitnya cukup terang, jadi teks dan ikon di atasnya harus gelap. */
export const isBright = (hour) => hour > 7 && hour <= 16.5;

export function skyAt(hour) {
  const i = Math.max(1, STOPS.findIndex(([h]) => h >= hour));
  const [h0, ...from] = STOPS[i - 1];
  const [h1, ...to] = STOPS[i];
  const [top, low, mountain, hill, field] = from.map((c, n) => mix(c, to[n], (hour - h0) / (h1 - h0)));
  return { top, low, mountain, hill, field, ink: isBright(hour) ? DARK_INK : LIGHT_INK };
}

/** 0 di siang hari, 1 saat bintang terlihat penuh. */
export const starlight = (hour) => {
  const night = hour < 12 ? (6 - hour) / 1.5 : (hour - 18) / 1.5;
  return Math.min(1, Math.max(0, night));
};

const RISE = 5.5;
const SET = 18.2;
/** Matahari atau bulan: x dari kiri dan y dari garis tanah, keduanya 0 sampai 1. */
export function lightAt(hour) {
  const day = hour >= RISE && hour < SET;
  const t = day ? (hour - RISE) / (SET - RISE) : ((hour - SET + 24) % 24) / (24 - SET + RISE);
  return { day, x: t, y: Math.sin(t * Math.PI) };
}

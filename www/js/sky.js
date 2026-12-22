// Warna langit dan bentuk gelombang hari. Hanya hitungan, jadi mudah dites.

// [jam, warna atas (tempat teks putih), warna bawah]
const STOPS = [
  [0, '#0d1238', '#2a2f74'],
  [4, '#1b1d57', '#5a4596'],
  [5.5, '#3a3585', '#f0907a'],
  [7, '#2468a8', '#ffd79a'],
  [10, '#1a66b0', '#86cdf5'],
  [14, '#1763ad', '#8fd2f6'],
  [16, '#2b62a3', '#ffd08f'],
  [17.7, '#5a3a86', '#ff8a5c'],
  [19, '#231f5c', '#7a4a94'],
  [21, '#0f1440', '#30357c'],
  [24, '#0d1238', '#2a2f74'],
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

export function skyAt(hour) {
  const i = Math.max(1, STOPS.findIndex(([h]) => h >= hour));
  const [h0, top0, low0] = STOPS[i - 1];
  const [h1, top1, low1] = STOPS[i];
  const t = (hour - h0) / (h1 - h0);
  return { top: mix(top0, top1, t), low: mix(low0, low1, t) };
}

/** 0 di siang hari, 1 saat bintang terlihat penuh. */
export const starlight = (hour) => {
  const night = hour < 12 ? (6 - hour) / 1.5 : (hour - 18) / 1.5;
  return Math.min(1, Math.max(0, night));
};

export const WAVE = { width: 360, height: 128, horizon: 74, amp: 46, pad: 14 };
export const waveX = (hour) => WAVE.pad + (hour / 24) * (WAVE.width - 2 * WAVE.pad);
export const waveY = (hour) => WAVE.horizon + WAVE.amp * Math.cos((hour / 24) * 2 * Math.PI);
export const wavePath = () => Array.from({ length: 49 }, (_, i) => i / 2)
  .map((t, i) => `${i ? 'L' : 'M'}${waveX(t).toFixed(1)} ${waveY(t).toFixed(1)}`).join('');

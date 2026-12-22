import test from 'node:test';
import assert from 'node:assert/strict';
import { mix, skyAt, starlight } from '../www/js/sky.js';
import { iconFor } from '../www/js/icons.js';

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const onWhite = (hex) => 1.05 / (lum(hex) + 0.05);

test('teks putih terbaca di langit setiap menit sepanjang hari', () => {
  for (let m = 0; m < 1440; m++) {
    const { top, low } = skyAt(m / 60);
    assert.ok(onWhite(top) >= 4.5, `langit jam ${m / 60}: ${onWhite(top)}`);
    assert.ok(onWhite(mix(low, '#061a52', 0.7)) >= 4.5, `label jam ${m / 60}`);
  }
});

test('bintang hanya malam hari', () => {
  assert.deepEqual([starlight(0), starlight(12), starlight(22)], [1, 0, 1]);
});

test('ikon dari nama kegiatan', () => {
  const cases = { 'Salat Subuh': 'pray', 'Olahraga pagi': 'sport', 'Belajar coding': 'code', 'Beli obat': 'health', 'Minum obat': 'health', 'Minum kopi': 'drink', 'Prakarya': 'event', 'Tidur': 'sleep', 'Kerjakan PR': 'study', 'Lestari ulang tahun': 'event' };
  for (const [title, want] of Object.entries(cases)) assert.equal(iconFor(title), want, title);
});

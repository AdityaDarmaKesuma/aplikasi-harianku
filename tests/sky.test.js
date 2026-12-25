import test from 'node:test';
import assert from 'node:assert/strict';
import { mix, skyAt, starlight, lightAt, isBright } from '../www/js/sky.js';
import { iconFor } from '../www/js/icons.js';

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('teks terbaca di langit setiap menit sepanjang hari', () => {
  for (let m = 0; m < 1440; m++) {
    const { top, low, ink } = skyAt(m / 60);
    assert.ok(contrast(top, ink) >= 4.5, `langit jam ${m / 60}: ${contrast(top, ink)}`);
    assert.ok(contrast(mix(top, low, 0.2), ink) >= 4.5, `bawah teks jam ${m / 60}: ${contrast(mix(top, low, 0.2), ink)}`);
    assert.equal(ink, isBright(m / 60) ? '#171b3d' : '#ffffff');
  }
});

test('matahari terbit dari kiri, tertinggi tengah hari, lalu diganti bulan', () => {
  assert.ok(lightAt(6).day && lightAt(6).x < 0.1 && lightAt(6).y < 0.2);
  assert.ok(lightAt(11.85).y > 0.99);
  assert.ok(lightAt(18).day && lightAt(18).x > 0.95);
  for (const hour of [18.5, 23.9, 0, 5]) assert.ok(!lightAt(hour).day && lightAt(hour).x >= 0 && lightAt(hour).x <= 1, String(hour));
  assert.ok(lightAt(23.99).x < lightAt(0).x);
});

test('bintang hanya malam hari', () => {
  assert.deepEqual([starlight(0), starlight(12), starlight(22)], [1, 0, 1]);
});

test('ikon dari nama kegiatan', () => {
  const cases = { 'Salat Subuh': 'pray', 'Olahraga pagi': 'sport', 'Belajar coding': 'code', 'Beli obat': 'health', 'Minum obat': 'health', 'Minum kopi': 'drink', 'Prakarya': 'event', 'Tidur': 'sleep', 'Kerjakan PR': 'study', 'Lestari ulang tahun': 'event' };
  for (const [title, want] of Object.entries(cases)) assert.equal(iconFor(title), want, title);
});

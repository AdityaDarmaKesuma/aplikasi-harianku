import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const U = await import('../www/js/update.js');

test('membandingkan nomor versi', () => {
  assert.ok(U.isNewer('v1.1.0', '1.0.0'));
  assert.ok(U.isNewer('v1.10.0', '1.9.9'));
  assert.ok(U.isNewer('v2.0.0', '1.9.9'));
  assert.ok(!U.isNewer('v1.0.0', '1.0.0'));
  assert.ok(!U.isNewer('v1.9.9', '2.0.0'));
  assert.ok(!U.isNewer('v1.0.0', '1.0.0-uji'));
  for (const bad of [undefined, null, '', 'uji', 'v1']) assert.ok(!U.isNewer(bad, '1.0.0') && !U.isNewer('v1.0.0', bad));
});

test('memeriksa versi baru: gagal dicoba lagi, berhasil disimpan 1 jam', async () => {
  let calls = 0;
  let answer = () => { throw new TypeError('offline'); };
  const read = async () => { calls += 1; return answer(); };
  const HOUR = 3600_000;
  const t = 1_800_000_000_000;

  await U.check(read, t);
  assert.equal(U.available('1.0.0'), null);
  answer = () => undefined;
  await U.check(read, t);
  assert.equal(U.available('1.0.0'), null);
  answer = () => '1.1.0';
  await U.check(read, t);
  assert.equal(calls, 3);
  assert.equal(U.available('1.0.0'), '1.1.0');
  assert.equal(U.available('1.1.0'), null);

  await U.check(read, t + 0.9 * HOUR);
  assert.equal(calls, 3);
  answer = () => '1.2.0';
  U.hide('1.1.0');
  assert.ok(U.isHidden('1.1.0'));
  await U.check(read, t + 1.1 * HOUR);
  assert.equal(U.available('1.1.0'), '1.2.0');
  assert.ok(!U.isHidden('1.2.0')); // "Nanti saja" hanya berlaku untuk versi itu
  await U.check(read, t - HOUR); // jam HP dimundurkan
  assert.equal(calls, 5);
});

test('tombol Cek pembaruan memeriksa saat itu juga', async () => {
  const now = 1_900_000_000_000;
  let calls = 0;
  const read = async () => { calls += 1; return '3.0.0'; };
  assert.equal(await U.check(read, now), true);
  assert.equal(await U.check(read, now + 1), true);
  assert.equal(calls, 1);
  assert.equal(await U.check(async () => '3.1.0', now + 2, true), true);
  assert.equal(U.available('3.0.0'), '3.1.0');
  assert.equal(await U.check(async () => { throw new TypeError('offline'); }, now + 3, true), false);
  assert.equal(U.available('3.0.0'), '3.1.0'); // yang sudah diketahui tidak hilang
  assert.deepEqual(await Promise.all([U.check(read, now + 4, true), U.check(read, now + 4, true)]), [true, true]);
  assert.equal(calls, 2); // ditekan dua kali, diperiksa sekali
});

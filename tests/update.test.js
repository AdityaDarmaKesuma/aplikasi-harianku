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

test('memeriksa versi baru: gagal dicoba lagi, berhasil disimpan 12 jam', async () => {
  let calls = 0;
  let answer = () => { throw new TypeError('offline'); };
  globalThis.fetch = async () => { calls += 1; return answer(); };
  const HOUR = 3600_000;
  const t = 1_800_000_000_000;

  await U.check(t);
  assert.equal(U.available('1.0.0'), null);
  answer = () => ({ ok: false, json: async () => ({ message: 'rate limit' }) });
  await U.check(t);
  assert.equal(U.available('1.0.0'), null);
  answer = () => ({ ok: true, json: async () => ({ tag_name: 'v1.1.0' }) });
  await U.check(t);
  assert.equal(calls, 3);
  assert.equal(U.available('1.0.0'), '1.1.0');
  assert.equal(U.available('1.1.0'), null);

  await U.check(t + 11 * HOUR);
  assert.equal(calls, 3);
  answer = () => ({ ok: true, json: async () => ({ tag_name: 'v1.2.0' }) });
  U.hide('1.1.0');
  assert.ok(U.isHidden('1.1.0'));
  await U.check(t + 13 * HOUR);
  assert.equal(U.available('1.1.0'), '1.2.0');
  assert.ok(!U.isHidden('1.2.0')); // "Nanti saja" hanya berlaku untuk versi itu
  await U.check(t - HOUR); // jam HP dimundurkan
  assert.equal(calls, 5);
});

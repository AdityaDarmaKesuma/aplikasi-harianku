import test from 'node:test';
import assert from 'node:assert/strict';

const disk = new Map();
globalThis.localStorage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v) };
globalThis.window = { addEventListener() {} };
// Data dari versi 1.2.0, sebelum ada kategori.
const old = { id: 'a', title: 'Rapat', time: '09:00', repeat: 'daily', start: '2026-12-01', remind: 0, note: '', updatedAt: 5 };
disk.set('harianku:v1', JSON.stringify({ items: [old], done: { '2026-12-23': ['a'] }, settings: { sound: 'senyap', repeat: 0 } }));
const C = await import('../www/js/categories.js');
const db = await import('../www/js/store.js');

test('data lama tetap utuh dan mendapat kategori bawaan', () => {
  assert.equal(db.state.items[0].title, 'Rapat');
  assert.equal(db.state.items[0].category, null);
  assert.equal(db.state.settings.sound, 'senyap');
  assert.ok(db.isDone('a', '2026-12-23'));
  assert.equal(db.state.categories.length, 5);
  assert.equal(db.categoryOf(db.state.items[0]), null);
});

test('merapikan kategori dari luar', () => {
  const list = C.cleanCategories([
    { id: 'x', name: '  Kerja  ', color: 'hijau' }, { id: 'x', name: 'Kembar', color: 'biru' },
    { id: 'y', name: '', color: 'biru' }, { id: '<b>', name: 'Aneh', color: 'biru' }, null,
    { id: 'z', name: 'Warna aneh', color: 'red;} body{' },
  ]);
  assert.deepEqual(list, [{ id: 'x', name: 'Kerja', color: 'hijau' }, { id: 'z', name: 'Warna aneh', color: 'biru' }]);
  assert.deepEqual(C.cleanCategories([]), []); // semua boleh dihapus
  assert.ok(C.nameTaken(list, ' kerja '));
  assert.ok(!C.nameTaken(list, 'Kerja', 'x'));
  assert.equal(C.freeColor(list), 'toska');
});

test('mengubah, menghapus, dan mengurungkan', () => {
  db.saveItem({ ...db.state.items[0], category: 'kerja' });
  db.saveCategory({ id: 'kerja', name: 'Kantor', color: 'merah' });
  assert.deepEqual(db.categoryOf(db.state.items[0]), { id: 'kerja', name: 'Kantor', color: 'merah' });
  const before = JSON.stringify(db.state);
  const undo = db.removeCategory('kerja');
  assert.equal(db.state.items[0].category, null);
  assert.equal(db.state.categories.length, 4);
  undo();
  assert.equal(JSON.stringify(db.state), before);
});

test('backup membawa kategori, backup lama tetap bisa dipulihkan', () => {
  const backup = db.parseBackup(db.exportData());
  db.removeCategory('kerja');
  db.importData(backup, 'replace');
  assert.equal(db.categoryOf(db.state.items[0]).name, 'Kantor');

  const { categories, ...lama } = JSON.parse(db.exportData());
  db.importData(db.parseBackup(JSON.stringify(lama)), 'replace');
  assert.equal(db.state.categories.length, 5);
  assert.equal(db.categoryOf(db.state.items[0]).name, 'Kantor');

  const other = { ...JSON.parse(db.exportData()), items: [{ ...old, id: 'b', category: 'musik' }], categories: [{ id: 'musik', name: 'Musik', color: 'toska' }, { id: 'kerja', name: 'Lain', color: 'biru' }] };
  db.importData(db.parseBackup(JSON.stringify(other)), 'merge');
  assert.equal(db.categoryOf(db.state.items.find((i) => i.id === 'b')).name, 'Musik');
  assert.equal(db.categoryOf(db.state.items.find((i) => i.id === 'a')).name, 'Kantor');
  assert.equal(db.state.categories.length, 6);
});

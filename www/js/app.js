import * as S from './schedule.js';
import * as db from './store.js';
import * as cats from './categories.js';
import * as sound from './sound.js';
import * as remind from './reminders.js';
import * as sky from './sky.js';
import * as native from './native.js';
import * as update from './update.js';
import { icon, iconFor, svg } from './icons.js';

const $ = (id) => document.getElementById(id);
const view = $('view');

/** Membuat elemen. Teks selalu dipasang sebagai teks, bukan HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

let selected = S.keyOf(new Date());
let lastToday = selected;
let justDone = null; // supaya hanya centang yang baru ditekan yang beranimasi

// ---------- Hari ini ----------

const hourOf = (time) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;

/** Dua gunung, sawah, dan rumah kecil. Matahari dan bulannya mengikuti jam. */
function scene(now) {
  const hour = hourOf(S.timeOf(now));
  const light = sky.lightAt(hour);
  // Awan bergeser sedikit tiap menit. Animasi terus-menerus membuat layar digambar ulang tanpa henti dan boros baterai.
  const drift = 80 * (1 - Math.abs(1 - (hour % 2)));
  const stars = [[7, 40], [19, 36], [33, 43], [46, 36], [55, 45], [66, 34], [69, 8], [76, 46], [85, 6], [91, 31], [96, 17]];
  const cloud = (name) => svg('svg', { class: `cloud ${name}`, viewBox: '0 0 72 30', style: `transform:translateX(${drift.toFixed(1)}px)` },
    svg('path', { d: 'M12 30a10 10 0 0 1-1-20 15 15 0 0 1 28-4 12 12 0 0 1 19 8 8 8 0 0 1 2 16z' }));
  return h('div', { class: 'scene', 'aria-hidden': 'true' },
    svg('svg', { class: 'stars', style: `opacity:${sky.starlight(hour)}` }, stars.map(([x, y], i) => svg('circle', { cx: `${x}%`, cy: `${y}%`, r: i % 3 ? 1.1 : 1.8 }))),
    svg('svg', { class: light.day ? 'light' : 'light moon', viewBox: '-30 -30 60 60', style: `--x:${light.x.toFixed(3)};--y:${light.y.toFixed(3)}` }, light.day
      ? [svg('circle', { r: 28, fill: '#ffe07a', opacity: 0.45 }), svg('circle', { r: 19, fill: '#ffd23f' })]
      : [svg('circle', { r: 26, fill: '#fff', opacity: 0.1 }), svg('path', { fill: '#f6f1d8', d: 'M5 -15.500A16 16 0 1 0 15.500 6A13.500 13.500 0 0 1 5 -15.500z' })]),
    cloud('one'), cloud('two'),
    svg('svg', { class: 'land', viewBox: '0 0 390 150', preserveAspectRatio: 'none' },
      svg('path', { class: 'mountain', d: 'M-20 92L92 18Q104 10 116 18L212 84L300 9Q312 0 324 9L420 88V150H-20z' }),
      svg('path', { class: 'snow', d: 'M74 30L92 18Q104 10 116 18L134 30.500L122 28L113 36L103 28L93 35L86 28zM281 25L300 9Q312 0 324 9L343 25L330 22L321 31L311 22L301 31L293 22z' }),
      svg('path', { class: 'hill', d: 'M0 76Q58 56 128 72T262 68T390 60V150H0z' }),
      svg('path', { class: 'field', d: 'M0 90Q92 78 196 84T390 80V150H0z' }),
      svg('path', { class: 'rows', d: 'M196 84L-90 124M196 84L10 124M196 84L88 124M196 84L148 124M196 84L196 124M196 84L244 124M196 84L304 124M196 84L382 124M196 84L482 124M0 101Q110 92 196 95T390 91M0 116Q110 109 196 111T390 107' })),
    svg('svg', { class: 'house', viewBox: '0 0 46 40' },
      svg('path', { class: 'wall', d: 'M8 18H38V40H8z' }), svg('path', { class: 'roof', d: 'M2 20L12 5H34L44 20z' }),
      svg('path', { class: 'door', d: 'M27 26H34V40H27z' }), svg('path', { class: 'window', d: 'M13 25H22V33H13z' })),
    svg('svg', { class: 'palm', viewBox: '0 0 60 84' },
      svg('path', { class: 'trunk', d: 'M27 84Q34 56 29 26' }),
      svg('path', { class: 'leaves', d: 'M29 27Q14 12 2 24Q16 18 29 27zM29 27Q10 24 6 42Q14 28 29 27zM29 27Q30 8 46 6Q34 14 29 27zM29 27Q46 14 58 28Q44 20 29 27zM29 27Q48 26 51 45Q42 30 29 27zM29 27Q20 8 12 6Q26 10 29 27z' })));
}

function skyStyle(now) {
  const hour = hourOf(S.timeOf(now));
  const { top, low, mountain, hill, field, ink } = sky.skyAt(hour);
  const bright = sky.isBright(hour);
  const lamp = bright ? '#bfe3f5' : '#ffd766'; // lampu rumah menyala saat gelap
  return `--top:${top};--low:${low};--mountain:${mountain};--hill:${hill};--field:${field};--on-sky:${ink};--lamp:${lamp};--haze:${bright ? 0.6 : 0.2}`;
}

function greeting(now) {
  const part = S.partOf(S.timeOf(now)).id;
  return `Selamat ${part === 'dini' ? 'malam' : part}`;
}

/** Kartu di kaki gunung: kegiatan berikutnya, atau pesan singkat kalau tidak ada. */
function nextCard(now, items, isToday) {
  const plain = (name, title, text, action) => h('section', { class: 'next' },
    h('span', { class: 'node' }, icon(name)), h('div', { class: 'next-text' }, h('strong', {}, title), text && h('span', {}, text)), action);
  if (!isToday) {
    return plain('event', items.length ? `${items.length} kegiatan` : 'Belum ada kegiatan', null,
      h('button', { type: 'button', class: 'btn', 'data-fk': 'today', onclick: () => { selected = S.keyOf(now); render(); } }, 'Ke hari ini'));
  }
  const next = S.nextUp(db.state.items, now, db.isDone);
  if (!next) {
    return db.state.items.length
      ? plain('check', 'Tidak ada kegiatan lagi', 'Waktunya bersantai.')
      : plain('bell', 'Mau mulai dari mana?', 'Susun harimu, nanti Harianku yang mengingatkan.');
  }
  const { item } = next;
  const when = next.key === S.keyOf(now) ? S.showTime(item.time) : `${S.DAY_NAMES[next.when.getDay()]} ${S.showTime(item.time)}`;
  return h('button', { type: 'button', class: 'next', style: itemColor(item), 'data-fk': 'next', onclick: () => openSheet(item) },
    h('span', { class: 'node' }, icon(iconFor(item.title))),
    h('span', { class: 'next-text' }, h('span', {}, 'Berikutnya'), h('strong', {}, item.title),
      h('span', {}, h('time', { datetime: item.time }, when), ` (${S.untilText(next.when, now)})`)));
}

function hero(now, isToday) {
  const d = S.fromKey(selected);
  const date = S.showDate(selected, true);
  return h('header', { class: 'sky hero', style: skyStyle(now) }, scene(now),
    h('div', { class: 'sky-text' },
      h('p', { class: 'sky-date' }, isToday ? `${S.DAY_NAMES[d.getDay()]}, ${date}` : date),
      h('h1', {}, isToday ? greeting(now) : S.DAY_NAMES[d.getDay()])));
}

const band = (now, title, text) => h('header', { class: 'sky band', style: skyStyle(now) }, scene(now),
  h('div', { class: 'sky-text' }, h('h1', {}, title), h('p', { class: 'sky-date' }, text)));

function weekStrip(today) {
  const shift = (n) => () => { selected = S.addDays(selected, n); render(); };
  return h('div', { class: 'week' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Minggu sebelumnya', 'data-fk': 'prev', onclick: shift(-7) }, icon('left')),
    h('div', { class: 'week-days' }, S.weekOf(selected).map((key) => {
      const d = S.fromKey(key);
      return h('button', {
        type: 'button', 'data-fk': `day-${d.getDay()}`,
        class: ['day', key === today && 'today', S.itemsOn(db.state.items, key).length && 'busy'].filter(Boolean).join(' '),
        'aria-pressed': String(key === selected),
        'aria-label': `${S.DAY_NAMES[d.getDay()]}, ${S.showDate(key)}`,
        onclick: () => { selected = key; render(); },
      }, h('span', {}, S.DAY_SHORT[d.getDay()]), h('b', {}, d.getDate()));
    })),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Minggu berikutnya', 'data-fk': 'next', onclick: shift(7) }, icon('right')));
}

const colorVars = (color) => `--c:var(--k-${color});--ci:var(--k-${color}-ink)`;
/** Warna kategorinya. Kalau tidak punya kategori, warnanya mengikuti waktu dalam sehari. */
function itemColor(item) {
  const category = db.categoryOf(item);
  if (category) return colorVars(category.color);
  const { id } = S.partOf(item.time);
  return `--c:var(--${id});--ci:var(--${id}-ink)`;
}

/** Satu kegiatan. `onday` diisi kalau tampil di timeline sebuah tanggal. */
function row(item, { onday = null, today, fk = `edit-${item.id}`, meta } = {}) {
  const done = onday !== null && db.isDone(item.id, onday);
  const pop = justDone === `${item.id}|${onday}`;
  const category = db.categoryOf(item);
  // Tepat waktu adalah yang biasa, jadi hanya pengingat yang berbeda yang ditulis.
  const note = item.remind === null ? 'Tanpa pengingat' : item.remind > 0 && `${item.remind} menit sebelumnya`;
  return h('li', { class: done ? 'row done' : 'row', style: itemColor(item) },
    h('span', { class: 'node' }, icon(iconFor(item.title))),
    h('div', { class: 'row-card' },
      h('button', {
        type: 'button', class: 'row-main', 'data-fk': fk,
        'aria-label': `Ubah ${item.title}, pukul ${S.showTime(item.time)}${category ? `, kategori ${category.name}` : ''}`, onclick: () => openSheet(item),
      },
      h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, item.title),
        item.note && onday && h('span', { class: 'row-note' }, item.note),
        (category || meta || note) && h('span', { class: 'row-meta' }, category && h('span', { class: 'tag' }, category.name), meta && h('span', {}, meta),
          note && h('span', { class: 'ring' }, item.remind !== null && icon('bell'), note))),
      h('time', { datetime: item.time }, S.showTime(item.time))),
      onday !== null && onday <= today && h('button', {
        type: 'button', class: pop ? 'check pop' : 'check', role: 'checkbox', 'aria-checked': String(done), 'data-fk': `done-${item.id}`,
        'aria-label': `${item.title} selesai`,
        onclick: () => { justDone = done ? null : `${item.id}|${onday}`; db.setDone(item.id, onday, !done); justDone = null; },
      }, icon('check'))));
}

function notifCard() {
  const perm = remind.permission();
  if (perm !== 'default' || db.state.settings.hideNotifCard || !db.state.items.length) return null;
  return h('section', { class: 'card' },
    h('p', {}, h('strong', {}, 'Aktifkan notifikasi supaya jadwalmu tidak terlewat.'),
      native.isNative ? ' Pengingat tetap berbunyi walaupun aplikasinya ditutup.' : ' Di versi web, pengingat berbunyi selama halaman ini terbuka.'),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary', 'data-fk': 'notif-on', onclick: enableNotif }, 'Aktifkan'),
      h('button', { type: 'button', class: 'btn', 'data-fk': 'notif-no', onclick: () => db.update((s) => { s.settings.hideNotifCard = true; }) }, 'Nanti saja')));
}

/** Kalimat dan tombol untuk versi baru, sesuai cara memasangnya. */
function updateParts(next) {
  if (native.howToUpdate(next) !== 'langsung') {
    return ['sudah tersedia. Pasang langsung di atas versi lama, jadwalmu tetap ada.',
      h('a', { class: 'btn primary', href: update.DOWNLOAD, 'data-fk': 'unduh-versi' }, 'Unduh')];
  }
  return ['sudah siap. Tidak perlu memasang APK, jadwalmu tetap ada.',
    h('button', { type: 'button', class: 'btn primary', 'data-fk': 'perbarui', onclick: applyUpdate(next) }, 'Perbarui')];
}
const applyUpdate = (next) => async (e) => {
  e.currentTarget.disabled = true;
  try { await native.applyUpdate(next); } catch { render(); toast('Belum bisa diperbarui. Coba buka ulang aplikasinya.'); }
};

function updateCard() {
  const next = native.isNative && update.available(native.appVersion());
  if (!next || update.isHidden(next) || !native.howToUpdate(next)) return null;
  const [text, button] = updateParts(next);
  return h('section', { class: 'card' },
    h('p', {}, h('strong', {}, `Harianku ${next}`), ` ${text}`),
    h('div', { class: 'actions' }, button,
      h('button', { type: 'button', class: 'btn', 'data-fk': 'versi-nanti', onclick: () => { update.hide(next); render(); } }, 'Nanti saja')));
}

function versionCard() {
  if (!native.isNative || !native.appVersion()) return null;
  const next = update.available(native.appVersion());
  const [text, button] = next ? updateParts(next) : [];
  const look = h('button', { type: 'button', class: 'btn', 'data-fk': 'cek-versi', onclick: checkNow }, checking ? 'Memeriksa…' : 'Cek pembaruan');
  look.disabled = checking;
  return h('section', { class: 'card' }, h('h2', {}, 'Versi aplikasi'),
    h('p', {}, `Terpasang: ${native.appVersion()}.`, next && ` Versi ${next} ${text}`),
    h('div', { class: 'actions' }, next && button, look));
}

/** Mencari versi baru lalu menyiapkannya. Aman dipanggil berkali-kali. */
async function lookForUpdate(force = false) {
  const ok = await update.check(native.latestVersion, Date.now(), force);
  await native.prepareUpdate(update.available(native.appVersion()));
  render();
  return ok;
}

let checking = false;
/** Tombol Cek pembaruan: memeriksa saat itu juga dan selalu memberi tahu hasilnya. */
async function checkNow() {
  checking = true;
  render();
  const ok = await lookForUpdate(true);
  checking = false;
  render();
  const next = update.available(native.appVersion());
  if (!ok) toast('Belum bisa memeriksa. Pastikan internetmu menyala.');
  else toast(next ? `Harianku ${next} tersedia` : 'Harianku sudah versi terbaru');
}

function todayView(now) {
  const today = S.keyOf(now);
  const items = S.itemsOn(db.state.items, selected);
  const doneCount = items.filter((i) => db.isDone(i.id, selected)).length;
  const isToday = selected === today;
  const nowTime = S.timeOf(now);
  const nowLine = () => h('li', { class: 'now' }, h('time', { datetime: nowTime }, S.showTime(nowTime)), h('span', {}, 'Sekarang'));

  let placed = !isToday;
  const groups = S.PARTS.map((part) => {
    const mine = items.filter((i) => S.partOf(i.time) === part);
    if (!mine.length) return null;
    const rows = [];
    for (const i of mine) {
      if (!placed && i.time > nowTime) { rows.push(nowLine()); placed = true; }
      rows.push(row(i, { onday: selected, today }));
    }
    if (!placed && S.partOf(nowTime) === part) { rows.push(nowLine()); placed = true; }
    return h('section', { class: 'part', style: `--c:var(--${part.id})` }, h('h2', {}, part.name), h('ul', { class: 'rail' }, rows));
  }).filter(Boolean);
  if (!placed && groups.length) groups.push(h('ul', { class: 'rail' }, nowLine()));

  const allDone = doneCount === items.length;
  return [
    hero(now, isToday),
    h('div', { class: 'body' },
      nextCard(now, items, isToday),
      weekStrip(today),
      notifCard(),
      updateCard(),
      items.length > 0 && selected <= today && h('div', { class: 'progress' },
        h('p', {}, allDone ? 'Semua selesai, mantap!' : `${doneCount} dari ${items.length} selesai`),
        h('div', { class: 'bars', 'aria-hidden': 'true' }, items.map((i) => h('i', {
          class: db.isDone(i.id, selected) && 'on', style: itemColor(i),
        })))),
      groups.length ? groups : emptyDay(isToday)),
  ];
}

const IDEAS = [['Olahraga pagi', '06:00'], ['Sarapan', '07:00'], ['Belajar', '19:00'], ['Tidur', '22:00']];

function emptyDay(isToday) {
  const first = !db.state.items.length;
  return h('section', { class: 'empty' },
    h('h2', {}, first ? 'Belum ada jadwal' : `Tidak ada kegiatan ${isToday ? 'hari ini' : 'pada tanggal ini'}`),
    h('p', {}, 'Pilih salah satu contoh, atau tekan tombol tambah untuk membuat sendiri.'),
    h('div', { class: 'ideas' }, IDEAS.map(([title, time]) => h('button', {
      type: 'button', 'data-fk': `idea-${time}`, style: `--c:var(--${S.partOf(time).id});--ci:var(--${S.partOf(time).id}-ink)`,
      onclick: () => openSheet(null, { title, time, repeat: 'daily' }),
    }, h('span', { class: 'node' }, icon(iconFor(title))), h('span', {}, title, h('small', {}, S.showTime(time)))))));
}

// ---------- Semua jadwal ----------

let onlyCategory = null; // saringan di Semua jadwal

/** Tombol saringan. Hanya kategori yang punya jadwal yang ditampilkan. */
function categoryFilter() {
  const used = db.state.categories.filter((c) => db.state.items.some((i) => i.category === c.id));
  if (!used.some((c) => c.id === onlyCategory)) onlyCategory = null;
  if (!used.length) return null;
  const chip = (id, name, color) => h('button', {
    type: 'button', class: 'chip', style: color && colorVars(color), 'aria-pressed': String(onlyCategory === id), 'data-fk': `saring-${id}`,
    onclick: () => {
      onlyCategory = id;
      render();
      view.querySelector('.filter [aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
    },
  }, color && h('i', { class: 'swatch' }), name);
  return h('div', { class: 'chips filter', role: 'group', 'aria-label': 'Saring kategori' }, chip(null, 'Semua'), used.map((c) => chip(c.id, c.name, c.color)));
}

function allView(now) {
  const filter = categoryFilter();
  const items = db.state.items.filter((i) => !onlyCategory || i.category === onlyCategory);
  const today = S.keyOf(now);
  const section = (title, list, meta) => (list.length ? h('section', { class: 'list' }, h('h2', {}, title),
    h('ul', {}, list.map((i) => row(i, { fk: `${title}-${i.id}`, meta: meta?.(i) })))) : null);
  const once = items.filter((i) => i.repeat === 'once').sort((a, b) => a.date.localeCompare(b.date) || S.byTime(a, b));
  const daily = items.filter((i) => i.repeat === 'daily' || i.days.length === 7).sort(S.byTime);
  const weekly = items.filter((i) => i.repeat === 'weekly' && i.days.length < 7).sort(S.byTime);
  return [
    band(now, 'Semua jadwal', items.length ? `${items.length} jadwal ${onlyCategory ? 'di kategori ini' : 'tersimpan'}` : 'Jadwal rutin dan sekali pakai ada di sini'),
    h('div', { class: 'body' }, !items.length && emptyDay(true), filter,
    section('Setiap hari', daily),
    ...S.WEEK_ORDER.map((d) => section(S.DAY_NAMES[d], weekly.filter((i) => i.days.includes(d)), S.repeatText)),
    section('Tanggal tertentu', once.filter((i) => i.date >= today), S.repeatText),
    section('Sudah lewat', once.filter((i) => i.date < today).reverse(), S.repeatText)),
  ];
}

// ---------- Pengaturan ----------

const NOTIF_TEXT = {
  granted: 'Notifikasi aktif. Di versi web, pengingat berbunyi selama halaman ini terbuka.',
  default: 'Notifikasi belum diaktifkan. Pengingat hanya muncul di dalam halaman ini.',
  denied: 'Notifikasi diblokir. Buka pengaturan situs di browser, lalu izinkan notifikasi untuk halaman ini.',
  unsupported: 'Browser ini tidak mendukung notifikasi. Pengingat tetap muncul di dalam halaman ini.',
};

const NATIVE_NOTIF_TEXT = {
  granted: 'Pengingat aktif dan tetap berbunyi walaupun aplikasinya ditutup. Tes akan muncul 10 detik setelah ditekan, jadi kamu sempat mengunci layar.',
  default: 'Izinkan notifikasi supaya pengingat bisa berbunyi walaupun aplikasinya ditutup.',
  denied: 'Notifikasi diblokir. Buka info aplikasi, pilih Notifikasi, lalu izinkan.',
};

const openSetting = (name) => () => native.openSetting(name).catch(() => toast('Halaman ini tidak bisa dibuka. Cari lewat Pengaturan HP.'));

/** Panduan supaya HP tidak menghentikan pengingat. Hanya di APK. */
function deviceCard() {
  if (!native.isNative) return null;
  const free = native.deviceInfo().bebasBaterai;
  const strict = native.needsAutostart();
  if (free && !strict) return null;
  return h('section', { class: 'card' }, h('h2', {}, 'Supaya tidak dihentikan HP'),
    h('p', {}, free ? 'Harianku sudah boleh berjalan di latar belakang.' : 'Penghemat baterai bisa menunda pengingat. Izinkan Harianku berjalan di latar belakang.'),
    strict && h('p', {}, 'Di HP merek ini, nyalakan juga Mulai otomatis (Autostart) untuk Harianku. Lalu di info aplikasi, atur Penghemat baterai ke Tanpa batasan.'),
    h('div', { class: 'actions' },
      !free && h('button', { type: 'button', class: 'btn primary', 'data-fk': 'baterai', onclick: openSetting('izinkanBaterai') }, 'Izinkan'),
      strict && h('button', { type: 'button', class: 'btn', 'data-fk': 'autostart', onclick: openSetting('mulaiOtomatis') }, 'Mulai otomatis'),
      strict && h('button', { type: 'button', class: 'btn', 'data-fk': 'info-app', onclick: openSetting('infoAplikasi') }, 'Info aplikasi')));
}

function categoryCard() {
  const { categories, items } = db.state;
  return h('section', { class: 'card' }, h('h2', {}, 'Kategori'),
    h('p', {}, 'Tekan kategori untuk mengubah nama atau warnanya. Jadwal tanpa kategori memakai warna sesuai jamnya.'),
    categories.length > 0 && h('ul', { class: 'cats' }, categories.map((c) => {
      const count = items.filter((i) => i.category === c.id).length;
      return h('li', { style: colorVars(c.color) }, h('button', { type: 'button', 'data-fk': `kategori-${c.id}`, onclick: () => openCategory(c) },
        h('i', { class: 'swatch' }), h('span', {}, c.name), h('small', {}, count ? `${count} jadwal` : 'Belum dipakai'), icon('right')));
    })),
    categories.length < cats.MAX && h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', 'data-fk': 'kategori-baru', onclick: () => openCategory() }, 'Tambah kategori')));
}

function choice(name, options, current, onpick) {
  return h('div', { class: 'segment', role: 'radiogroup', 'aria-label': name }, options.map(([value, label]) => {
    const input = h('input', { type: 'radio', name, value, 'data-fk': `${name}-${value}`, onchange: () => onpick(value) });
    input.checked = value === current;
    return h('label', {}, input, h('span', {}, label));
  }));
}

const REPEAT_LABEL = { 1: '1 kali', 3: '3 kali', 5: '5 kali', 10: '10 kali', 0: 'Sampai dimatikan' };

function toggleSound(name) {
  if (sound.playing() === name) { sound.stop(); return; }
  sound.unlock();
  sound.whenReady().then(() => {
    if (!sound.play(name, db.state.settings.repeat)) toast('Nada tidak bisa diputar di browser ini');
  });
}

function soundList(current) {
  const all = [...Object.entries(sound.TONES), ['senyap', { name: 'Senyap', about: 'Tanpa nada dan getar' }]];
  return h('div', { class: 'sounds', role: 'radiogroup', 'aria-label': 'Nada pengingat' }, all.map(([id, tone]) => {
    const input = h('input', { type: 'radio', name: 'Nada', value: id, 'data-fk': `nada-${id}`, onchange: () => { sound.stop(); db.update((st) => { st.settings.sound = id; }); } });
    input.checked = id === current;
    const on = sound.playing() === id;
    return h('div', { class: on ? 'sound playing' : 'sound' },
      h('label', {}, input, h('span', { class: 'radio' }), h('span', {}, tone.name, h('small', {}, tone.about))),
      id !== 'senyap' && h('button', {
        type: 'button', class: 'play', 'data-fk': `putar-${id}`, 'aria-label': `${on ? 'Hentikan' : 'Putar'} ${tone.name}`, onclick: () => toggleSound(id),
      }, icon(on ? 'stop' : 'play')));
  }));
}

function settingsView(now) {
  const perm = remind.permission();
  const { settings } = db.state;
  const { repeat } = settings;
  return [
    band(now, 'Pengaturan', 'Nada, tampilan, dan backup'),
    h('div', { class: 'body' }, h('section', { class: 'card' }, h('h2', {}, 'Notifikasi'), h('p', {}, (native.isNative ? NATIVE_NOTIF_TEXT : NOTIF_TEXT)[perm]),
      h('div', { class: 'actions' },
        perm === 'default' && h('button', { type: 'button', class: 'btn primary', 'data-fk': 'notif-on', onclick: enableNotif }, 'Aktifkan notifikasi'),
        h('button', { type: 'button', class: 'btn', 'data-fk': 'test', onclick: testNotif }, 'Tes notifikasi'),
        native.isNative && perm === 'denied' && h('button', { type: 'button', class: 'btn primary', 'data-fk': 'info-notif', onclick: openSetting('infoAplikasi') }, 'Info aplikasi'))),
    deviceCard(),
    h('section', { class: 'card' }, h('h2', {}, 'Nada pengingat'), soundList(settings.sound)),
    settings.sound !== 'senyap' && h('section', { class: 'card' }, h('h2', {}, 'Ulangi nada'),
      h('p', {}, repeat ? `Nada diputar ${repeat} kali setiap pengingat berbunyi, atau berhenti saat kamu menekan Selesai atau Tunda.`
        : `Nada terus berbunyi sampai kamu menekan Selesai atau Tunda${native.isNative ? ', atau membuka panel notifikasi' : ''}. Paling lama ${sound.MAX_MINUTES} menit.`),
      choice('Ulangi nada', db.REPEATS.map((n) => [String(n), REPEAT_LABEL[n]]), String(repeat), (v) => { sound.stop(); db.update((s) => { s.settings.repeat = Number(v); }); })),
    categoryCard(),
    h('section', { class: 'card' }, h('h2', {}, 'Tampilan'),
      choice('Tema', [['auto', 'Ikuti HP'], ['light', 'Terang'], ['dark', 'Gelap']], settings.theme, (v) => db.update((s) => { s.settings.theme = v; }))),
    h('section', { class: 'card' }, h('h2', {}, 'Backup'),
      h('p', {}, `Jadwalmu hanya tersimpan di perangkat ini. Unduh backup sebelum ganti HP atau menghapus ${native.isNative ? 'aplikasi' : 'data browser'}.`),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', 'data-fk': 'export', onclick: exportFile }, 'Unduh backup'),
        h('button', { type: 'button', class: 'btn', 'data-fk': 'import', onclick: () => $('file').click() }, 'Pulihkan backup'))),
      versionCard()),
  ];
}

async function enableNotif() {
  const perm = await remind.askPermission();
  render();
  toast({ granted: 'Notifikasi aktif', denied: native.isNative ? 'Notifikasi belum diizinkan' : 'Notifikasi diblokir oleh browser', unsupported: 'Browser ini tidak mendukung notifikasi', default: 'Notifikasi belum diizinkan' }[perm]);
}

async function testNotif() {
  sound.unlock();
  if (remind.permission() === 'default') await remind.askPermission();
  await sound.whenReady();
  const shown = await remind.test();
  render();
  if (native.isNative) { toast(shown ? 'Tes muncul 10 detik lagi. Coba kunci layarnya.' : 'Notifikasi belum diizinkan'); return; }
  toast(shown ? 'Notifikasi tes dikirim' : 'Nada tetap bunyi, tapi notifikasi belum diizinkan',
    sound.playing() && { label: 'Hentikan nada', run: sound.stop });
}

function exportFile() {
  const name = `harianku-${S.keyOf(new Date())}.json`;
  if (native.isNative) { native.shareFile(name, db.exportData()).catch(() => {}); return; } // ditolak juga saat pilihan berbagi ditutup
  const url = URL.createObjectURL(new Blob([db.exportData()], { type: 'application/json' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast('Backup diunduh');
}

let pendingRestore = null;
$('file').addEventListener('change', async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  try {
    pendingRestore = db.parseBackup(await file.text());
    const { items, skipped } = pendingRestore;
    if (!items.length) throw new Error('Tidak ada jadwal di file backup ini.');
    $('restore-text').textContent = `File ini berisi ${items.length} jadwal.${skipped ? ` ${skipped} data rusak akan dilewati.` : ''} `
      + `Gabungkan dengan ${db.state.items.length} jadwal yang ada, atau ganti semuanya?`;
    $('restore').showModal();
  } catch (err) { toast(err.message); }
});
$('restore').addEventListener('click', (e) => {
  const mode = e.target.closest('button')?.value;
  if (!mode) return;
  closeDialog($('restore'));
  if (mode === 'cancel') return;
  const before = structuredClone(db.state);
  saved(db.importData(pendingRestore, mode), 'Backup dipulihkan', () => db.update((s) => Object.assign(s, before)));
});

// ---------- Formulir ----------

const form = $('form');
const sheet = $('sheet');
let editing = null;

$('f-days').append(...S.WEEK_ORDER.map((d) => h('label', {},
  h('input', { type: 'checkbox', name: 'days', value: d, 'aria-label': S.DAY_NAMES[d] }), h('span', { 'aria-hidden': 'true' }, S.DAY_SHORT[d]))));

function syncRepeat() {
  $('g-date').hidden = form.repeat.value !== 'once';
  $('g-days').hidden = form.repeat.value !== 'weekly';
}
form.addEventListener('change', syncRepeat);
form.addEventListener('input', (e) => {
  const err = $(`e-${e.target.name}`);
  if (err) setError(e.target.name, false);
});

function setError(name, on) {
  $(`e-${name}`).hidden = !on;
  form.querySelectorAll(`[name=${name}]`).forEach((el) => (on ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid')));
}

// ---------- Kategori ----------

/** Pilihan kategori di formulir jadwal. */
function drawCategories(current) {
  const option = (id, name, color) => {
    const input = h('input', { type: 'radio', name: 'category', value: id });
    input.checked = id === (current ?? '');
    return h('label', { class: 'chip', style: color && colorVars(color) }, input, color && h('i', { class: 'swatch' }), h('span', {}, name));
  };
  const { categories } = db.state;
  if (!categories.some((c) => c.id === current)) current = null;
  $('f-category').replaceChildren(option('', 'Tanpa'), ...categories.map((c) => option(c.id, c.name, c.color)),
    ...(categories.length < cats.MAX ? [h('button', { type: 'button', class: 'chip', onclick: () => openCategory(null, drawCategories) }, icon('plus'), 'Baru')] : []));
}

const catDialog = $('cat');
const catForm = $('cat-form');
let editingCategory = null;
let afterCategory = null; // dipanggil dengan ID kategori yang baru disimpan

function setNameError(text) {
  $('e-name').textContent = text;
  $('e-name').hidden = !text;
  if (text) $('c-name').setAttribute('aria-invalid', 'true'); else $('c-name').removeAttribute('aria-invalid');
}

function openCategory(category = null, onsaved = null) {
  editingCategory = category;
  afterCategory = onsaved;
  setNameError('');
  $('cat-title').textContent = category ? 'Ubah kategori' : 'Kategori baru';
  $('cat-delete').hidden = !category;
  $('c-name').value = category?.name ?? '';
  const color = category?.color ?? cats.freeColor(db.state.categories);
  $('c-colors').replaceChildren(...cats.COLORS.map(([id, name]) => {
    const input = h('input', { type: 'radio', name: 'color', value: id, 'aria-label': name });
    input.checked = id === color;
    return h('label', { style: colorVars(id), title: name }, input, h('span', {}, icon('check')));
  }));
  catDialog.showModal();
  if (!category) $('c-name').focus();
}

catForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('c-name').value.trim();
  const problem = !name ? 'Isi nama kategorinya dulu.' : cats.nameTaken(db.state.categories, name, editingCategory?.id) ? 'Nama ini sudah dipakai.' : '';
  setNameError(problem);
  if (problem) { $('c-name').focus(); return; }
  const id = editingCategory?.id ?? db.newId();
  const ok = db.saveCategory({ id, name, color: catForm.querySelector('[name=color]:checked').value });
  closeDialog(catDialog);
  if (ok) afterCategory?.(id);
  saved(ok, 'Kategori disimpan');
});
$('cat-delete').addEventListener('click', () => {
  const { id, name } = editingCategory;
  closeDialog(catDialog);
  const undo = db.removeCategory(id);
  saved(!!undo, `Kategori "${name}" dihapus, jadwalnya tetap ada`, undo);
});
$('cat-close').addEventListener('click', () => closeDialog(catDialog));

function openSheet(item = null, idea = null) {
  editing = item;
  const now = new Date();
  const today = S.keyOf(now);
  form.reset();
  ['title', 'time', 'date', 'days'].forEach((n) => setError(n, false));
  $('sheet-title').textContent = item ? 'Ubah jadwal' : 'Tambah jadwal';
  $('delete').hidden = !item;
  const nextHour = `${String((now.getHours() + 1) % 24).padStart(2, '0')}:00`;
  const base = selected >= today ? selected : today;
  form.title.value = item?.title ?? idea?.title ?? '';
  form.time.value = item?.time ?? idea?.time ?? nextHour;
  form.repeat.value = item?.repeat ?? idea?.repeat ?? 'once';
  form.date.value = item?.date ?? (base === today && nextHour === '00:00' ? S.addDays(today, 1) : base);
  const days = item?.days.length ? item.days : [S.fromKey(base).getDay()];
  form.querySelectorAll('[name=days]').forEach((el) => { el.checked = days.includes(Number(el.value)); });
  form.remind.value = item ? String(item.remind ?? '') : '0';
  form.note.value = item?.note ?? '';
  drawCategories(item?.category ?? null);
  syncRepeat();
  sheet.showModal();
  sheet.scrollTop = 0;
  if (!item && !idea) form.title.focus();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const repeat = form.repeat.value;
  const days = [...form.querySelectorAll('[name=days]:checked')].map((el) => Number(el.value));
  const bad = [
    !form.title.value.trim() && 'title',
    !form.time.value && 'time',
    repeat === 'once' && !form.date.value && 'date',
    repeat === 'weekly' && !days.length && 'days',
  ].filter(Boolean);
  ['title', 'time', 'date', 'days'].forEach((n) => setError(n, bad.includes(n)));
  if (bad.length) { form.querySelector(`[name=${bad[0]}]`).focus(); return; }

  const now = new Date();
  const item = S.cleanItem({
    id: editing?.id ?? db.newId(),
    title: form.title.value,
    time: form.time.value.slice(0, 5),
    repeat, days, date: form.date.value,
    start: editing?.start ?? S.keyOf(now),
    remind: form.remind.value === '' ? null : Number(form.remind.value),
    note: form.note.value,
    category: form.querySelector('[name=category]:checked')?.value,
    updatedAt: +now,
  });
  if (!item) { setError('date', true); return; }
  const ok = db.saveItem(item);
  closeDialog(sheet);
  let text = 'Jadwal disimpan';
  if (item.repeat === 'once' && item.remind !== null) {
    const when = +S.at(item.date, item.time);
    if (when <= +now) text = 'Jadwal disimpan, tapi waktunya sudah lewat';
    else if (when - item.remind * 60_000 <= +now) text = 'Jadwal disimpan, tapi waktu pengingatnya sudah lewat';
  }
  saved(ok, text);
});

$('delete').addEventListener('click', () => {
  const item = editing;
  closeDialog(sheet);
  saved(db.removeItem(item.id), `"${item.title}" dihapus`, () => db.saveItem(item));
});
$('close').addEventListener('click', () => closeDialog(sheet));
for (const dialog of [sheet, catDialog]) {
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) closeDialog(dialog);
  });
}
$('add').addEventListener('click', () => openSheet());

// ---------- Pesan ----------

let toastTimer;
const stack = $('stack');
/** Pesan harus ikut masuk ke dialog yang terbuka, karena dialog menutupi halaman. */
const topDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1); // formulir kategori bisa terbuka di atas formulir jadwal
const placeStack = () => (topDialog() ?? document.body).append(stack);
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', placeStack)); // tombol Esc atau Kembali
function closeDialog(dialog) { dialog.close(); placeStack(); }

function toast(text, action) {
  clearTimeout(toastTimer);
  placeStack();
  const hide = () => $('toast').replaceChildren();
  $('toast').replaceChildren(h('div', { class: 'toast' }, h('span', {}, text),
    action && h('button', { type: 'button', onclick: () => { hide(); action.run(); } }, action.label)));
  toastTimer = setTimeout(hide, action ? 7000 : 3500);
}
const saved = (ok, text, undo) => (ok ? toast(text, undo && { label: 'Urungkan', run: undo }) : toast('Gagal menyimpan. Penyimpanan browser penuh atau dimatikan.'));

function closeAlert(id, key) {
  [...$('alerts').children].filter((el) => el.dataset.key === `${id}|${key}`).forEach((el) => el.remove());
}
function act(action, id, key) {
  sound.stop();
  closeAlert(id, key);
  if (native.isNative) native.dismiss(id, key).catch(() => {});
  if (!db.state.items.some((i) => i.id === id)) return;
  if (action === 'done') { db.setDone(id, key, true); toast('Ditandai selesai'); }
  if (action === 'snooze') { remind.snooze(id, key); toast(`Diingatkan lagi ${remind.SNOOZE_MINUTES} menit lagi`); }
  if (action === 'open') { selected = key; location.hash = '#hari-ini'; render(); }
}
function showAlert(item, key) {
  closeAlert(item.id, key);
  placeStack();
  $('alerts').append(h('div', { class: 'alert', 'data-key': `${item.id}|${key}`, style: skyStyle(new Date()) },
    h('span', { class: 'bell' }, icon('bell')),
    h('div', { class: 'alert-text' }, h('strong', {}, item.title), h('span', {}, `Pukul ${S.showTime(item.time)}`)),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Tutup pengingat', onclick: () => act('close', item.id, key) }, icon('close')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary', onclick: () => act('done', item.id, key) }, 'Selesai'),
      h('button', { type: 'button', class: 'glass', onclick: () => act('snooze', item.id, key) }, `Tunda ${remind.SNOOZE_MINUTES} menit`))));
}

// ---------- Jalankan ----------

const VIEWS = { '#hari-ini': todayView, '#semua': allView, '#pengaturan': settingsView };
const route = () => (VIEWS[location.hash] ? location.hash : '#hari-ini');

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
let painted = null;
function applyTheme() {
  const { theme } = db.state.settings;
  const t = theme === 'auto' ? (darkQuery.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = t;
  const { top } = sky.skyAt(hourOf(S.timeOf(new Date())));
  document.querySelector('meta[name=theme-color]').content = top;
  document.documentElement.style.setProperty('--bar', top);
  const bright = sky.isBright(hourOf(S.timeOf(new Date())));
  if (`${t} ${bright}` !== painted) { painted = `${t} ${bright}`; native.paintBars(t, bright); }
}
darkQuery.addEventListener('change', applyTheme);

let lastMinute = '';
function render() {
  const now = new Date();
  lastMinute = S.timeOf(now);
  applyTheme();
  const focus = view.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
  view.dataset.view = route().slice(1);
  view.replaceChildren(...VIEWS[route()](now));
  if (focus) [...view.querySelectorAll('[data-fk]')].find((el) => el.dataset.fk === focus)?.focus({ preventScroll: true });
  document.querySelectorAll('.nav a').forEach((a) => (a.getAttribute('href') === route() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
}

function tick() {
  const now = new Date();
  const today = S.keyOf(now);
  if (today !== lastToday) {
    if (selected === lastToday) selected = today; // hari berganti
    lastToday = today;
  }
  remind.check(showAlert, now);
  if (S.timeOf(now) !== lastMinute) render();
}

db.onChange(render);
db.onChange(native.sync);
sound.onState(() => {
  document.body.classList.toggle('ringing', sound.playing() !== null);
  if (route() === '#pengaturan') render();
});
window.addEventListener('hashchange', () => { if (!$('alerts').children.length) sound.stop(); onlyCategory = null; render(); scrollTo(0, 0); });
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, sound.unlock, { passive: true });

if ('serviceWorker' in navigator && !native.isNative) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'notif' && e.data.id) act(e.data.action, e.data.id, e.data.key);
  });
}

db.prune();
render();
const params = new URLSearchParams(location.search);
if (params.has('aksi')) {
  history.replaceState(null, '', location.pathname + location.hash);
  if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('key'))) act(params.get('aksi'), params.get('id'), params.get('key'));
}
remind.startTicker(tick);
tick();
native.start({
  onAction: act,
  onChange() { render(); lookForUpdate(); },
  onUpdated: (version) => toast(`Harianku sudah diperbarui ke ${version}`),
  /** Tombol Kembali. Mengembalikan false kalau sudah di halaman utama. */
  onBack() {
    const dialog = topDialog();
    if (dialog) { closeDialog(dialog); return true; }
    if (route() === '#hari-ini') return false;
    location.hash = '#hari-ini';
    return true;
  },
}).catch((err) => console.error('Gagal memulai bagian Android', err));

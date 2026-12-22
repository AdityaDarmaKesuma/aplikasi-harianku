// Uji pengingat di Android sungguhan atau emulator: node tests/android.mjs <file.apk> [ulang|tumpuk|terus|resmi]
// "ulang" membunyikan pengingat dan menekan tombol Kembali berkali-kali, untuk mencari masalah yang kadang muncul.
// "tumpuk" membiarkan beberapa pengingat menumpuk, semuanya harus tetap berbunyi.
// "terus" menguji pilihan nada "Sampai dimatikan".
// "resmi" menguji APK resmi lewat layar, karena halamannya tidak bisa dibuka dari luar.
// Aplikasinya dimatikan dulu, jadi yang diuji adalah alarm Android, bukan halamannya.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [apk, mode = 'utama'] = process.argv.slice(2);
const APP = `site.adityadarma.harianku${mode === 'resmi' ? '' : '.uji'}`;
const shots = 'hasil-uji';
mkdirSync(shots, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64e6, timeout: 120_000 });
const sh = (cmd) => { try { return adb('shell', cmd); } catch (e) { return `${e.stdout ?? ''}`; } };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const shot = (name) => writeFileSync(`${shots}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }));

let failed = 0;
const results = [];
/** GitHub hanya menampilkan 10 catatan per langkah, jadi semuanya digabung menjadi satu. */
const report = (level, text) => process.env.CI && console.log(`::${level} title=Uji Android::${text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  const text = `${ok ? 'LOLOS' : 'GAGAL'}: ${name}${detail === '' ? '' : ` (${detail})`}`;
  console.log(text);
  results.push(text);
}
async function until(fn, seconds, every = 1000) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    let value;
    try { value = await fn(); } catch { /* coba lagi */ }
    if (value || Date.now() > end) return value;
    await wait(every);
  }
}

/** Membuka aplikasi lalu menyambung ke halamannya. */
async function open() {
  sh(`am start -W -n ${APP}/site.adityadarma.harianku.MainActivity`);
  return attach();
}
async function attach() {
  const page = await until(async () => {
    const pid = sh(`pidof ${APP}`).trim();
    if (!pid) return null;
    adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
    const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
    return pages.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  }, 60);
  if (!page) throw new Error('Halaman aplikasi tidak terbuka');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable');
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  await until(() => run(`document.documentElement.classList.contains('native') && !!document.querySelector('h1')`), 30);
  await run(`import('/js/native.js').then((m) => m.sync())`);
  return { run, errors, close: () => ws.close() };
}

/** Menyimpan jadwal lewat kode aplikasi sendiri. Mengembalikan waktu bunyinya. */
const save = (app, title, minutes, extra = '{}') => app.run(`(async () => {
  const [S, db, native] = await Promise.all(['schedule', 'store', 'native'].map((f) => import('/js/' + f + '.js')));
  const when = new Date(Math.ceil((Date.now() + ${minutes} * 60000) / 60000) * 60000);
  db.saveItem(S.cleanItem({ id: ${JSON.stringify(title.replace(/\W/g, ''))}, title: ${JSON.stringify(title)}, time: S.timeOf(when),
    repeat: 'once', date: S.keyOf(when), remind: 0, updatedAt: Date.now(), ...${extra} }));
  await native.sync();
  return +when;
})()`);
const alarms = (app) => app.run(`Capacitor.Plugins.LocalNotifications.getAll({ state: 'SCHEDULED' }).then((r) => r.notifications.length)`);
const deviceNow = () => Number(sh('date +%s%3N').trim());
const shown = (title) => sh('dumpsys notification --noredact').split('NotificationRecord(').slice(1).find((r) => r.includes(APP) && r.includes(title));

/** Menunggu notifikasi, lalu mengembalikan keterlambatannya dalam detik. */
async function delay(title, when) {
  const record = await until(() => shown(title), (when - deviceNow()) / 1000 + 45);
  return record ? { late: (deviceNow() - when) / 1000, record } : null;
}
/** Pemutar suara notifikasi yang sedang aktif, atau undefined. */
const playing = () => sh('dumpsys audio').split('\n').find((l) => /usage=USAGE_NOTIFICATION/.test(l) && /state:started/.test(l))?.trim();
const details = [];
const grep = (cmd, re, n) => sh(cmd).split('\n').filter((l) => re.test(l)).slice(-n).map((l) => l.trim().slice(0, 330)).join('\n');
/** Keputusan Android sendiri: [kunci, getar, bunyi, lampu, sopan, alasan dibungkam]. */
const soundFacts = () => [
  grep('logcat -b events -d', /notification_alert/, 4),
  `volume notifikasi: ${sh('cmd media_session volume --stream 5 --get').match(/volume is.*/)?.[0]}, mode dering: ${sh('settings get global mode_ringer').trim()}, DND: ${sh('settings get global zen_mode').trim()}`,
  grep('dumpsys audio', /new player.*NOTIFICATION|usage=USAGE_NOTIFICATION content/, 6),
  grep('logcat -d', /RingtonePlayer|NotificationPlayer|lonceng_\d/, 8),
].join('\n');
async function kill() {
  sh('input keyevent KEYCODE_HOME');
  await wait(3000);
  // Sama seperti saat Android kehabisan memori: prosesnya mati, alarmnya tetap ada.
  const dead = () => !sh(`pidof ${APP}`).trim();
  await until(() => { if (!dead()) sh(`run-as ${APP} kill -9 $(pidof ${APP})`); return dead(); }, 15);
  await wait(2000);
  return dead();
}

const wake = async () => { sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await wait(1000); };
/** Tekan Kembali dari Pengaturan. Kalau gagal, catat jendela mana yang menerima tombolnya. */
async function pressBack(app) {
  await app.run(`location.hash = '#pengaturan'`);
  await wait(1200);
  const focus = grep('dumpsys window', /mCurrentFocus|mFocusedApp/, 2);
  sh('input keyevent KEYCODE_BACK');
  const ok = await until(() => app.run(`location.hash === '#hari-ini'`), 6, 300);
  if (!ok) details.push(`Kembali gagal. Fokus: ${focus} | sekarang: ${grep('dumpsys window', /mCurrentFocus/, 1)}`);
  return ok;
}

async function repeated() {
  let app = await open();
  let back = 0;
  for (let i = 0; i < 8; i++) if (await pressBack(app)) back += 1;
  check('tombol Kembali, 8 kali', back === 8, `${back} berhasil`);
  details.push('Awal:', soundFacts());
  const TIMES = 12;
  let seen = 0;
  let heard = 0;
  for (let i = 1; i <= TIMES; i++) {
    const asleep = i % 2 === 1;
    sh('logcat -b events -c');
    const when = await app.run(`import('/js/native.js').then(async (m) => { await m.test(); return Date.now() + 10000; })`);
    app.close();
    const dead = await kill();
    if (asleep) { sh('input keyevent KEYCODE_SLEEP'); sh('dumpsys battery unplug'); sh('dumpsys deviceidle force-idle'); }
    const hit = await delay('Tes pengingat', when);
    const sound = hit && await until(() => playing(), 6, 300);
    if (hit) seen += 1;
    if (sound) heard += 1;
    details.push(`${i}. ${asleep ? 'tidur' : 'layar hidup'}, mati=${dead}, muncul=${hit ? `${hit.late.toFixed(1)}s` : 'TIDAK'}, nada=${sound ? 'ya' : 'TIDAK'} ${grep('logcat -b events -d', /notification_alert.*harianku/, 1).replace(/.*notification_alert: /, '')}`);
    if (!sound) details.push(soundFacts());
    if (asleep) { sh('dumpsys deviceidle unforce'); sh('dumpsys battery reset'); await wake(); }
    app = await open();
  }
  check(`pengingat muncul, ${TIMES} kali`, seen === TIMES, `${seen} muncul`);
  check(`nada berbunyi, ${TIMES} kali`, heard === TIMES, `${heard} berbunyi`);
  app.close();
}

/** Matikan aplikasi dan tidurkan HP. Aplikasinya tidak boleh dibutuhkan supaya nada jalan atau berhenti. */
async function sleepPhone(app) {
  app.close();
  const dead = await kill();
  sh('input keyevent KEYCODE_SLEEP');
  sh('dumpsys battery unplug');
  sh('dumpsys deviceidle force-idle');
  return dead;
}
async function wakePhone() {
  sh('dumpsys deviceidle unforce');
  sh('dumpsys battery reset');
  await wake();
}
/** Mendengarkan selama sekian detik. Jeda sesaat saat nadanya diulang tidak dihitung diam. */
async function listen(seconds) {
  const end = Date.now() + seconds * 1000;
  let quiet = 0;
  let longest = 0;
  while (Date.now() < end) {
    quiet = playing() ? 0 : quiet + 1;
    longest = Math.max(longest, quiet);
    await wait(700);
  }
  return longest < 3;
}
/** Keadaan lengkap kalau nadanya tidak terdengar: apa yang tampil, apa yang diputar, dan alasan Android. */
const facts = (label) => details.push(`--- ${label}`, sh('cmd notification list').split('\n').filter((l) => l.includes('harianku')).join('\n') || '(tidak ada notifikasi)',
  grep('logcat -b events -d', /notification_(alert|cancel|panel|enqueue).*harianku|notification_panel/, 14),
  grep('logcat -d', /RingtonePlayer|NotificationPlayer|Muting|Capacitor.*(rror|removeDelivered)/, 16),
  grep('dumpsys audio', /usage=USAGE_NOTIFICATION content/, 4), grep('dumpsys window', /mCurrentFocus/, 1));
/** Pengingat biasa, aplikasi tetap terbuka. Dipakai untuk mencari langkah mana yang membuat bisu. */
async function probe(app, label) {
  const when = await app.run(`import('/js/native.js').then(async (m) => { await m.test(); return Date.now() + 10000; })`);
  const hit = await delay('Tes pengingat', when);
  const heard = hit && await until(() => playing(), 6, 300);
  details.push(`### ${label}: muncul=${!!hit} nada=${!!heard}`);
  if (!heard) facts(label);
  await app.run(`Capacitor.Plugins.LocalNotifications.removeDeliveredNotificationsById({ ids: [1] })`);
  details.push(`    setelah dihapus: nada berhenti=${!!await silent(6)}`);
}
const silent = (seconds) => until(() => !playing(), seconds, 500);

/** Pengingat lama dibiarkan tampil. Android 16 pernah membungkam yang datang sesudahnya. */
async function stacked() {
  let app = await open();
  const names = ['Tumpuk satu', 'Tumpuk dua', 'Tumpuk tiga', 'Tumpuk empat'];
  const times = [];
  for (const [i, name] of names.entries()) times.push(await save(app, name, 0.7 + i));
  check('aplikasi benar-benar dimatikan', await sleepPhone(app));
  let heard = 0;
  for (const [i, name] of names.entries()) {
    const hit = await delay(name, times[i]);
    const sound = hit && await until(() => playing(), 8, 300);
    if (sound) heard += 1;
    details.push(`${name}: muncul=${hit ? `${hit.late.toFixed(1)}s` : 'TIDAK'} nada=${sound ? 'ya' : 'TIDAK'}`);
    if (!sound) facts(name);
    await silent(30);
  }
  check('semua pengingat yang menumpuk berbunyi', heard === names.length, `${heard} dari ${names.length}`);
  check('semuanya masih tampil', names.every((n) => shown(n)));
  await wakePhone();
  sh('cmd statusbar expand-notifications');
  await wait(2500);
  shot('tumpuk-1-panel');
  sh('cmd statusbar collapse');
  app = await open();
  await updateNotice(app);
}

/** Pemberitahuan versi baru: nomornya dibaca dari GitHub, tombolnya membuka halaman unduhan di browser. */
async function updateNotice(app) {
  const card = () => app.run(`document.querySelector('[data-fk="unduh-versi"]')?.closest('.card').textContent ?? ''`);
  const latest = await until(() => app.run(`import('/js/update.js').then(async (u) => { await u.check(); return u.available('0.0.1'); })`), 30, 5000);
  check('nomor versi terbaru terbaca dari GitHub', /^\d+\.\d+\.\d+$/.test(latest ?? ''), latest);
  const pretend = (tag) => app.run(`localStorage.setItem('harianku:versi', JSON.stringify({ at: Date.now(), latest: '${tag}' })); setTimeout(() => location.reload(), 100); 1`);
  await pretend('v0.0.1');
  await wait(4000);
  check('tidak ada pemberitahuan kalau sudah terbaru', await card() === '', await card());
  await pretend('v9.9.9');
  check('pemberitahuan versi baru tampil', await until(async () => /9\.9\.9/.test(await card()), 15), await card());
  shot('tumpuk-2-versi-baru');
  check('tidak ada error di halaman', app.errors.length === 0, app.errors.join(' | '));
  sh('logcat -c');
  await app.run(`document.querySelector('[data-fk="unduh-versi"]').click()`);
  const opened = await until(() => grep('logcat -d', /START u0.*harianku\.adityadarma\.site\/download/, 1) || grep('logcat -d', /START u0.*action\.VIEW.*dat=https/, 1), 10);
  check('tombol Unduh membuka browser', !!opened, opened);
  app.close();
}

async function endless() {
  let app = await open();
  await app.run(`Promise.all([import('/js/store.js'), import('/js/native.js')]).then(async ([db, n]) => { db.update((s) => { s.settings.repeat = 0; }); location.hash = '#pengaturan'; await n.sync(); })`);
  await wait(1500);
  check('pilihan Sampai dimatikan tersedia dan terpilih', await app.run(`document.querySelector('[name="Ulangi nada"][value="0"]')?.checked === true`));
  await app.run(`document.querySelector('[name="Ulangi nada"]').closest('.card').scrollIntoView({ block: 'center' })`);
  await wait(500);
  shot('terus-1-pengaturan');
  await probe(app, 'awal, aplikasi terbuka');

  // 1. Nadanya 28 detik. Kalau masih terdengar setelah 65 detik, berarti memang diulang.
  let when = await save(app, 'Terus satu', 0.4);
  // Android menulis file ini sesaat kemudian, jadi ditunggu.
  const saved = await until(() => sh(`run-as ${APP} sh -c 'cat shared_prefs/*.xml'`).match(/bunyiTerus[^,}]*/g)?.join(' '), 10) ?? '';
  check('batas 5 menit ikut dititipkan', /:5\b/.test(saved), saved);
  check('aplikasi benar-benar dimatikan', await sleepPhone(app));
  let hit = await delay('Terus satu', when);
  check('pengingat muncul saat HP tidur', hit && hit.late < 20, hit ? `terlambat ${hit.late.toFixed(1)} detik` : 'tidak muncul');
  check('nada mulai berbunyi', await until(() => playing(), 8, 300));
  check('nada terus berulang selama 65 detik', await listen(65));
  details.push(soundFacts());
  await wakePhone();
  details.push(`setelah layar dinyalakan, nada masih jalan: ${!!playing()}`);
  sh('cmd statusbar expand-notifications');
  check('nada berhenti saat panel notifikasi dibuka', await silent(8));
  check('notifikasinya tetap ada', !!shown('Terus satu'));
  shot('terus-2-panel');
  sh('cmd statusbar collapse');
  app = await open();
  await probe(app, 'setelah panel dibuka lalu ditutup');
  app.close();

  // 2. Selesai atau Tunda di dalam aplikasi memakai native.dismiss.
  app = await open();
  when = await save(app, 'Terus dua', 0.4);
  hit = await delay('Terus dua', when);
  check('nada berbunyi saat aplikasi terbuka', hit && await until(() => playing(), 8, 300));
  facts('aplikasi terbuka');
  await wait(1500);
  shot('terus-3-aplikasi');
  const pressed = await app.run(`(() => { const b = [...document.querySelectorAll('.alert')].find((a) => a.textContent.includes('Terus dua'))?.querySelector('.btn.primary'); b?.click(); return !!b; })()`);
  check('nada berhenti saat menekan Selesai di aplikasi', pressed && await silent(8), pressed ? '' : 'tombolnya tidak ada');
  check('notifikasinya ikut hilang', await until(() => !shown('Terus dua'), 8));
  facts('setelah Selesai');
  await probe(app, 'setelah Selesai');

  // 3. Batas waktu, dipersingkat menjadi 1 menit supaya cepat diuji.
  when = await app.run(`(async () => { const at = Date.now() + 15000;
    await Capacitor.Plugins.LocalNotifications.schedule({ notifications: [{ id: 77, title: 'Uji batas', body: 'Satu menit', channelId: 'nada-lonceng_terus', group: 'pengingat-77', smallIcon: 'ic_pengingat', bunyiTerus: 1, extra: {}, schedule: { at: new Date(at).toISOString(), allowWhileIdle: true } }] });
    return at; })()`);
  await sleepPhone(app);
  hit = await delay('Uji batas', when);
  check('nada masih berbunyi sebelum batasnya', hit && await until(() => playing(), 8, 300) && await listen(35));
  facts('sebelum batas');
  const stopped = await silent(60);
  const lasted = (deviceNow() - when) / 1000;
  check('nada berhenti sendiri di batas waktu', stopped && lasted > 50 && lasted < 85, `setelah ${lasted.toFixed(0)} detik`);
  await wait(8000);
  check('nada tidak menyala lagi', !playing());
  check('notifikasinya tetap ada setelah batas waktu', !!shown('Uji batas'));
  await wakePhone();

  // 4. Setelah semua itu, pengingat berikutnya tetap harus berbunyi.
  app = await open();
  when = await app.run(`import('/js/native.js').then(async (m) => { await m.test(); return Date.now() + 10000; })`);
  await sleepPhone(app);
  hit = await delay('Tes pengingat', when);
  check('pengingat berikutnya tetap berbunyi', hit && await until(() => playing(), 8, 300));
  facts('pengingat berikutnya');
  await wakePhone();
}

async function tap(text) {
  const box = await until(() => {
    sh('uiautomator dump /sdcard/ui.xml');
    return sh('cat /sdcard/ui.xml').match(new RegExp(`(?:text|content-desc)="[^"]*${text}[^"]*"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`));
  }, 40);
  if (!box) return false;
  const [x1, y1, x2, y2] = box.slice(1).map(Number);
  sh(`input tap ${(x1 + x2) / 2} ${(y1 + y2) / 2}`);
  await wait(2000);
  return true;
}

async function official() {
  sh(`am start -W -n ${APP}/site.adityadarma.harianku.MainActivity`);
  check('versi terpasang', /versionName=\d/.test(sh(`dumpsys package ${APP}`)), grep(`dumpsys package ${APP}`, /versionName|versionCode/, 2).replace(/\n/g, ' '));
  // Capacitor membuka akses pemeriksaan hanya kalau aplikasinya debuggable. Soket WebView tidak bisa dipakai
  // sebagai patokan, karena di emulator (Android versi pengembang) selalu terbuka untuk semua aplikasi.
  const flags = sh(`dumpsys package ${APP}`).match(/^\s*(?:pkgFlags|flags)=\[.*\]/m)?.[0].trim() ?? '';
  const runAs = sh(`run-as ${APP} id 2>&1`).trim();
  check('APK resmi tidak bisa diperiksa dari luar', flags && !flags.includes('DEBUGGABLE') && /not debuggable/.test(runAs),
    `${flags} | ${runAs} | emulator: ${sh('getprop ro.build.type').trim()}`);
  check('contoh jadwal bisa dipilih', await tap('Sarapan'));
  shot('1-formulir');
  check('jadwal bisa disimpan', await tap('Simpan jadwal'));
  await wait(4000);
  shot('2-tersimpan');
  const count = sh('dumpsys alarm').split('\n').filter((l) => /RTC_WAKEUP|ELAPSED/.test(l) && l.includes(`${APP}}`)).length
    || sh('dumpsys alarm').split(`${APP}/com.capacitorjs`).length - 1;
  check('alarm terpasang di Android', count > 50, `${count} alarm`);
  const channel = grep('dumpsys notification --noredact', /mId='nada-/, 1);
  check('nada resmi terpasang', channel.includes(`android.resource://${APP}/raw/lonceng_5`));
  const crash = grep('logcat -d', /FATAL EXCEPTION/, 3);
  check('aplikasi tidak berhenti mendadak', !crash && sh(`pidof ${APP}`).trim(), crash);
}

async function main() {
  let app = await open();
  const web = JSON.parse(await app.run(`Capacitor.Plugins.SystemBars && import('/js/native.js').then(async (m) => JSON.stringify({
    izin: m.permission(), alarm: (await Capacitor.Plugins.LocalNotifications.checkExactNotificationSetting()).exact_alarm,
    perangkat: m.deviceInfo(), chrome: navigator.userAgent.match(/Chrome\\/(\\d+)/)[1],
    atas: getComputedStyle(document.body, '::before').height, layar: innerWidth + 'x' + innerHeight, geser: document.documentElement.scrollWidth > innerWidth }))`));
  check('aplikasi terbuka', true, JSON.stringify(web));
  check('izin notifikasi dan alarm tepat waktu', web.izin === 'granted' && web.alarm === 'granted');
  check('halaman tidak melebar', !web.geser);
  shot('1-kosong');

  // Jadwal rutin harus terpasang berhari-hari ke depan, lalu hilang saat dihapus.
  await save(app, 'Rutin', 5, `{ repeat: 'daily', start: '2026-01-01' }`);
  const many = await alarms(app);
  await app.run(`Promise.all([import('/js/store.js'), import('/js/native.js')]).then(async ([db, n]) => { db.removeItem('Rutin'); await n.sync(); })`);
  check('jadwal harian dipasang jauh hari, lalu dibatalkan saat dihapus', many > 50 && await alarms(app) === 0, `${many} alarm`);

  // 1. Aplikasi mati, layar mati, HP dalam mode tidur.
  let when = await save(app, 'Minum obat', 1.2, `{ note: 'Setelah makan' }`);
  shot('2-jadwal');
  check('tidak ada error di halaman', app.errors.length === 0, app.errors.join(' | '));
  app.close();
  check('aplikasi benar-benar dimatikan', await kill());
  sh('input keyevent KEYCODE_SLEEP');
  sh('dumpsys battery unplug');
  check('HP masuk mode tidur', /forced in to deep idle|Now forced/i.test(sh('dumpsys deviceidle force-idle')));
  let hit = await delay('Minum obat', when);
  check('pengingat muncul saat aplikasi ditutup dan HP tidur', hit && hit.late < 20, hit ? `terlambat ${hit.late.toFixed(1)} detik` : 'tidak muncul');
  const sounding = await until(() => playing(), 8, 500);
  const channel = sh('dumpsys notification --noredact').match(/NotificationChannel\{mId='nada-[^\n]*/)?.[0] ?? '';
  check('nada yang dipasang benar', /raw\/lonceng_5/.test(channel), channel.match(/mId='[^']*'|mSound=[^,]*/g)?.join(' '));
  check('nada sedang diputar', sounding, sounding || 'tidak terlihat');
  if (!sounding) details.push('Saat HP tidur:', soundFacts());
  sh('dumpsys deviceidle unforce');
  sh('dumpsys battery reset');

  // 2. Tombol Selesai di notifikasi, saat aplikasinya masih mati.
  sh('input keyevent KEYCODE_WAKEUP');
  sh('wm dismiss-keyguard');
  await wait(1500);
  sh('cmd statusbar expand-notifications');
  await wait(2500);
  shot('3-notifikasi');
  const button = await until(() => {
    sh('uiautomator dump /sdcard/ui.xml');
    const b = sh('cat /sdcard/ui.xml').match(/text="Selesai"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/i);
    if (!b) sh('input swipe 540 500 540 1100 300'); // buka notifikasi yang terlipat
    return b;
  }, 25);
  check('tombol Selesai ada di notifikasi', !!button);
  if (button) {
    const [x1, y1, x2, y2] = button.slice(1).map(Number);
    sh(`input tap ${(x1 + x2) / 2} ${(y1 + y2) / 2}`);
    app = await attach();
    const done = await until(() => app.run(`import('/js/store.js').then((db) => Object.values(db.state.done).flat().includes('Minumobat'))`), 15);
    check('tombol Selesai menandai jadwalnya', done);
    check('notifikasinya ikut hilang', await until(() => !shown('Minum obat'), 10));
    shot('4-selesai');
  } else app = await open();

  // Pembanding kalau nadanya tidak terdengar: volume dipastikan menyala, layar hidup, aplikasi tetap mati.
  if (!sounding) {
    sh('cmd media_session volume --stream 5 --set 5');
    sh(`cmd notification post -t Pembanding tes-bawaan 'Notifikasi bawaan Android'`);
    await wait(1500);
    details.push('Pembanding bawaan Android:', grep('logcat -b events -d', /notification_alert/, 1));
    when = await save(app, 'Uji nada', 0.5);
    app.close();
    await kill();
    await delay('Uji nada', when);
    const second = await until(() => playing(), 8, 500);
    check('nada diputar saat volume menyala', second, second || 'tidak terlihat');
    details.push('Volume 5, layar hidup:', soundFacts());
    app = await open();
  }

  // 3. HP dinyalakan ulang, aplikasi tidak dibuka lagi.
  when = await save(app, 'Setelah restart', 4);
  app.close();
  await wait(2000);
  adb('reboot');
  await wait(8000);
  adb('wait-for-device');
  await until(() => sh('getprop sys.boot_completed').trim() === '1', 150, 2000);
  const left = (when - deviceNow()) / 1000;
  hit = left > 0 ? await delay('Setelah restart', when) : null;
  check('pengingat tetap muncul setelah HP dinyalakan ulang', hit && hit.late < 30, hit ? `terlambat ${hit.late.toFixed(1)} detik` : `tidak muncul, sisa waktu saat menyala ${left.toFixed(0)} detik`);

  // 4. Halaman pengaturan dan tombol Kembali.
  await wake();
  app = await open();
  let back = 0;
  for (let i = 0; i < 5; i++) if (await pressBack(app)) back += 1;
  check('tombol Kembali pulang ke Hari ini, 5 kali', back === 5, `${back} berhasil`);
  await app.run(`location.hash = '#pengaturan'`);
  await wait(1200);
  shot('5-pengaturan');
  check('tidak ada error setelah dibuka lagi', app.errors.length === 0, app.errors.join(' | '));
  app.close();
}

try {
  adb('install', '-r', '-g', apk);
  await ({ ulang: repeated, tumpuk: stacked, terus: endless, resmi: official }[mode] ?? main)();
} catch (err) {
  check('uji selesai dijalankan', false, err.stack);
  try { shot('gagal'); } catch { /* layar tidak bisa diambil */ }
}
writeFileSync(`${shots}/logcat.txt`, sh('logcat -d -t 4000'));
if (details.length) { console.log(details.join('\n')); report('warning', details.join('\n').slice(0, 3900)); }
report(failed ? 'error' : 'notice', results.join('\n'));
process.exit(failed ? 1 : 0);

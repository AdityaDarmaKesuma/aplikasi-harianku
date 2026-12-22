// Mengubah nada di www/js/sound.js menjadi file suara untuk APK: node tools/buat-nada.mjs
// Butuh Chrome dan ffmpeg. Jalankan lagi hanya kalau nadanya diubah.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMES = [1, 3, 5, 10]; // sama dengan pilihan "Ulangi nada" di APK
const RATE = 44100;
const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'android/app/src/main/res/raw');
const chrome = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync);
if (!chrome) throw new Error('Chrome tidak ditemukan. Isi lokasinya di variabel CHROME.');
mkdirSync(out, { recursive: true });

function encode(name, pcm) {
  const file = join(out, `${name}.ogg`);
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0',
      '-c:a', 'libvorbis', '-q:a', '2', '-map_metadata', '-1', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    p.on('error', reject);
    p.on('close', (code) => (code ? reject(new Error(`ffmpeg gagal: ${name}`)) : resolve(statSync(file).size)));
    p.stdin.end(pcm);
  });
}

const profile = mkdtempSync(join(tmpdir(), 'harianku-'));
const server = spawn(process.execPath, [join(root, 'dev-server.mjs'), '5191'], { stdio: 'ignore' });
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=9335', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const limit = setTimeout(() => { console.error('Kelamaan, dihentikan.'); browser.kill(); server.kill(); process.exit(1); }, 90_000);

try {
  let info;
  for (let i = 0; i < 60 && !info; i++) {
    try { info = await (await fetch('http://127.0.0.1:9335/json/version')).json(); } catch { await wait(250); }
  }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const send = (method, params = {}, sessionId) => new Promise((r) => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  const { result: { targetId } } = await send('Target.createTarget', { url: 'http://localhost:5191/' });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  await wait(1500);
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };

  let total = 0;
  for (const name of await run("import('/js/sound.js').then((m) => Object.keys(m.TONES))")) {
    const base64 = await run(`import('/js/sound.js').then(async (m) => {
      const data = (await m.renderTone('${name}')).getChannelData(0);
      const bytes = new Uint8Array(Int16Array.from(data, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)).buffer);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(text);
    })`);
    const once = Buffer.from(base64, 'base64');
    const sizes = await Promise.all(TIMES.map((t) => encode(`${name}_${t}`, Buffer.concat(Array(t).fill(once)))));
    total += sizes.reduce((a, b) => a + b);
    console.log(`${name.padEnd(11)} ${(once.length / 2 / RATE).toFixed(1)} detik, ${Math.round(sizes.at(-1) / 1024)} KB untuk 10 kali`);
  }
  // Android memakai nada bawaan kalau suaranya kosong, jadi "Senyap" butuh file hening.
  total += await encode('senyap', Buffer.alloc(RATE));
  console.log(`Total ${(total / 1048576).toFixed(1)} MB`);
  await send('Browser.close');
} finally {
  clearTimeout(limit);
  server.kill();
  browser.kill();
  await wait(1000);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* dibersihkan sistem */ }
}

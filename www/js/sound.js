// Nada dibuat langsung oleh browser, jadi tidak perlu file audio.
// Satu putaran nada digambar sekali ke buffer, lalu diulang sebanyak yang diminta.

/** Batas untuk pilihan "sampai dimatikan". */
export const MAX_MINUTES = 5;
const RATE = 44100;

const seq = (freqs, step, from = 0) => freqs.map((f, i) => [f, from + i * step]);

/**
 * notes: [frekuensi, mulai (detik), frekuensi akhir?]
 * partials: [pengali frekuensi, keras-lembut]
 * decay: lama bunyi tiap not, attack: lama naik ke volume penuh
 * hold: volume ditahan, bukan langsung meluruh seperti dipukul
 * volume: puncak suara, 0 sampai 1
 * length: panjang satu putaran termasuk jeda
 */
export const TONES = {
  lonceng: { name: 'Lonceng', about: 'Tiga dentang lembut', length: 2.8, decay: 1.6,
    notes: [[659, 0], [523, 0.4], [784, 0.8]], partials: [[1, 1], [2, 0.3], [2.76, 0.25], [5.4, 0.08]] },
  marimba: { name: 'Marimba', about: 'Ceria dan ringan', length: 2.0, decay: 0.45,
    notes: seq([523, 659, 784, 1047, 784, 1047], 0.17), partials: [[1, 1], [4, 0.25], [9.2, 0.06]] },
  gamelan: { name: 'Gamelan', about: 'Nada pelog yang bergaung', length: 3.4, decay: 1.5,
    notes: seq([294, 311, 349, 440, 466, 440, 349], 0.3), partials: [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.16, 0.18]] },
  angklung: { name: 'Angklung', about: 'Bambu yang digetarkan', length: 2.6, decay: 0.12,
    notes: [523, 659, 784].flatMap((f, i) => seq(Array(8).fill(f), 0.065, i * 0.62)), partials: [[1, 1], [2, 0.6], [6.1, 0.08]] },
  kotakmusik: { name: 'Kotak musik', about: 'Kecil dan menenangkan', length: 3.2, decay: 0.9,
    notes: seq([1319, 1047, 1175, 784, 1175, 1319, 1047], 0.3), partials: [[1, 1], [3, 0.2], [6.3, 0.07]] },
  harpa: { name: 'Harpa', about: 'Petikan naik perlahan', length: 2.8, decay: 1.1, type: 'triangle',
    notes: seq([262, 330, 392, 494, 523, 659, 784, 988], 0.11), partials: [[1, 1], [2, 0.25]] },
  seruling: { name: 'Seruling', about: 'Tiupan panjang yang halus', length: 3.4, decay: 0.62, attack: 0.08, hold: true, volume: 0.45,
    notes: [[587, 0], [698, 0.6], [784, 1.2], [698, 1.8]], partials: [[1, 1], [2, 0.18], [3, 0.06]] },
  burung: { name: 'Kicau burung', about: 'Suasana pagi hari', length: 2.4, decay: 0.12, attack: 0.02,
    notes: [[2400, 0, 3400], [2600, 0.16, 3600], [3400, 0.32, 2300], [2500, 0.8, 3500], [2500, 0.94, 3500], [2500, 1.08, 3500], [3500, 1.24, 2200]], partials: [[1, 1]] },
  tetes: { name: 'Tetes air', about: 'Pelan, cocok saat fokus', length: 2.2, decay: 0.16,
    notes: [[520, 0, 1250], [430, 0.42, 1050], [620, 0.62, 1450], [480, 1.2, 1150]], partials: [[1, 1]] },
  digital: { name: 'Digital', about: 'Bip jam tangan', length: 1.6, decay: 0.09, hold: true, volume: 0.35, type: 'square',
    notes: [...seq([1976, 1976, 1976, 1976], 0.13), ...seq([1976, 1976, 1976, 1976], 0.13, 0.75)], partials: [[1, 1]] },
  weker: { name: 'Weker', about: 'Berdering cepat dan nyaring', length: 1.9, decay: 0.09,
    notes: Array.from({ length: 28 }, (_, i) => [i % 2 ? 1760 : 1480, i * 0.05]), partials: [[1, 1], [2.4, 0.5], [4.1, 0.25]] },
  sirene: { name: 'Sirene', about: 'Paling kuat, untuk yang susah bangun', length: 1.8, decay: 0.44, attack: 0.02, hold: true, volume: 0.9, type: 'sawtooth',
    notes: [[620, 0, 1240], [1240, 0.45, 620], [620, 0.9, 1240], [1240, 1.35, 620]], partials: [[1, 1]] },
};

let ctx = null;
let current = null; // { name, source }
const buffers = new Map();
const listeners = new Set();
export const onState = (fn) => listeners.add(fn);
export const playing = () => current?.name ?? null;
const setCurrent = (value) => { current = value; listeners.forEach((fn) => fn()); };

/** Browser baru mengizinkan suara setelah halaman disentuh. */
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

/** Menunggu suara siap setelah tombol pertama ditekan, paling lama 0,3 detik. */
export const whenReady = () => Promise.race([
  ctx && ctx.state !== 'running' ? ctx.resume().catch(() => {}) : Promise.resolve(),
  new Promise((done) => { setTimeout(done, 300); }),
]);

/** Menggambar satu putaran nada ke buffer dengan volume yang disamakan. */
export async function renderTone(name) {
  if (buffers.has(name)) return buffers.get(name);
  const tone = TONES[name];
  const off = new OfflineAudioContext(1, Math.round(tone.length * RATE), RATE);
  const attack = tone.attack ?? 0.006;
  for (const [freq, t, to] of tone.notes) {
    for (const [mult, level] of tone.partials) {
      const osc = off.createOscillator();
      const gain = off.createGain();
      osc.type = tone.type ?? 'sine';
      osc.frequency.setValueAtTime(freq * mult, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to * mult, t + tone.decay);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + attack);
      if (tone.hold) gain.gain.setValueAtTime(level, t + tone.decay * 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + tone.decay);
      osc.connect(gain).connect(off.destination);
      osc.start(t);
      osc.stop(t + tone.decay + 0.02);
    }
  }
  const buffer = await off.startRendering();
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const loud = tone.volume ?? 0.85;
  for (let i = 0; i < data.length; i++) data[i] *= loud / peak;
  buffers.set(name, buffer);
  return buffer;
}

export function stop() {
  navigator.vibrate?.(0);
  if (!current) return;
  const { source } = current;
  setCurrent(null);
  try { source?.stop(); } catch { /* sudah berhenti */ }
}

/**
 * Bunyikan nada `times` kali. 0 berarti sampai dimatikan.
 * Mengembalikan true kalau suaranya benar-benar bisa dibunyikan.
 */
export function play(name, times = 1) {
  stop();
  if (!TONES[name] || ctx?.state !== 'running') return false;
  const mine = { name, source: null };
  setCurrent(mine);
  renderTone(name).then((buffer) => {
    if (current !== mine) return; // keburu dihentikan
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(ctx.destination);
    source.onended = () => { if (current === mine) setCurrent(null); };
    mine.source = source;
    source.start();
    source.stop(ctx.currentTime + (times ? times * buffer.duration : MAX_MINUTES * 60));
  }).catch(() => { if (current === mine) setCurrent(null); });
  return true;
}

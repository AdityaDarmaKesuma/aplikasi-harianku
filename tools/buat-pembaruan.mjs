// Paket halaman untuk memperbarui aplikasi tanpa memasang APK lagi. Dijalankan oleh GitHub Actions.
// node tools/buat-pembaruan.mjs mesin              menampilkan sidik bagian Android
// node tools/buat-pembaruan.mjs paket <versi>      membuat tampilan.zip dan tampilan.zip.sig
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));

/** Berubah kalau ada yang berubah di bagian Android, termasuk nada dan pustakanya. Perubahan di www tidak dihitung. */
export function engine() {
  const files = execFileSync('git', ['ls-files', '-s', 'android', 'patches', 'capacitor.config.json'], { cwd: project, encoding: 'utf8' });
  const { packages } = JSON.parse(readFileSync(join(project, 'package-lock.json'), 'utf8'));
  const libraries = Object.entries(packages).filter(([name]) => name).map(([name, p]) => `${name} ${p.version} ${p.integrity}`).sort();
  return `m-${createHash('sha256').update(files + libraries.join('\n')).digest('hex').slice(0, 20)}`;
}

/** edit(folder) dipakai pengujian untuk mengubah isinya sebelum dibungkus. */
export function pack({ version, out = '.', keystore, password, about = {}, edit = () => {} }) {
  const temp = mkdtempSync(join(tmpdir(), 'pembaruan-'));
  const web = join(temp, 'www');
  const zip = resolve(out, 'tampilan.zip');
  try {
    cpSync(join(project, 'www'), web, { recursive: true });
    writeFileSync(join(web, 'pembaruan.json'), JSON.stringify({ versi: version, mesin: engine(), ...about }));
    edit(web);
    rmSync(zip, { force: true });
    execFileSync('zip', ['-qrX', zip, '.'], { cwd: web });
    const key = execFileSync('openssl', ['pkcs12', '-in', keystore, '-nocerts', '-nodes', '-passin', 'env:SANDI'], { env: { ...process.env, SANDI: password } });
    writeFileSync(join(temp, 'kunci.pem'), key, { mode: 0o600 });
    execFileSync('openssl', ['dgst', '-sha256', '-sign', join(temp, 'kunci.pem'), '-out', `${zip}.sig`, zip]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

const [command, version] = process.argv[1] === fileURLToPath(import.meta.url) ? process.argv.slice(2) : [];
if (command === 'mesin') console.log(engine());
if (command === 'paket') {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('Isi versinya, misalnya 1.2.0');
  pack({ version, keystore: process.env.FILE_KUNCI, password: process.env.SANDI_KUNCI });
}

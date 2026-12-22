// Membuat kunci tanda tangan APK resmi. Cukup sekali seumur aplikasi: node tools/buat-kunci.mjs
// Sandinya diketik langsung ke openssl, tidak disimpan dan tidak ditampilkan di mana pun.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const folder = process.env.FOLDER_KUNCI ?? join(dirname(join(project, '.')), 'Kunci Harianku'); // di luar proyek, jadi tidak ikut ke GitHub
const file = join(folder, 'harianku.p12');
const temp = ['sementara.cnf', 'sementara.key', 'sementara.crt'].map((n) => join(folder, n));
const [config, key, cert] = temp;
const openssl = ['C:/Program Files/Git/mingw64/bin/openssl.exe', 'C:/Program Files/Git/usr/bin/openssl.exe'].find(existsSync) ?? 'openssl';

const copy = () => {
  const text = readFileSync(file).toString('base64');
  const [cmd, args] = process.platform === 'win32' ? ['clip', []] : process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
  return spawnSync(cmd, args, { input: text }).status === 0;
};

if (existsSync(file)) {
  console.log(`Kuncinya sudah ada dan tidak diubah: ${file}`);
} else {
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(config, '[req]\ndistinguished_name = dn\n[dn]\n');
    const made = spawnSync(openssl, ['req', '-config', config, '-x509', '-newkey', 'rsa:4096', '-nodes', '-days', '10950', '-subj', '/CN=Harianku', '-keyout', key, '-out', cert]);
    if (made.status !== 0) throw new Error(`Kunci gagal dibuat. ${made.stderr ?? made.error}`);
    console.log('Buat sandi untuk kunci ini, minimal 8 karakter. Ketik dua kali, hurufnya memang tidak terlihat.\n');
    const test = process.env.SANDI_UJI ? ['-passout', 'env:SANDI_UJI'] : [];
    const packed = spawnSync(openssl, ['pkcs12', '-export', '-inkey', key, '-in', cert, '-name', 'harianku', '-out', file, ...test], { stdio: 'inherit' });
    if (packed.status !== 0) {
      rmSync(file, { force: true });
      throw new Error('Sandinya tidak cocok atau dibatalkan. Jalankan lagi perintahnya.');
    }
  } catch (err) {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
  } finally {
    for (const f of temp) rmSync(f, { force: true });
  }
  if (!process.exitCode) console.log(`\nKunci tersimpan di: ${file}`);
}

if (!process.exitCode) {
  console.log(copy() ? 'Isi kunci sudah disalin ke clipboard. Tempel ke secret KUNCI_APK di GitHub.' : 'Isi kunci gagal disalin ke clipboard.');
  console.log('\nSimpan salinan file ini dan sandinya di tempat aman. Kalau hilang, pembaruan aplikasi tidak bisa dipasang di HP pengguna.');
}

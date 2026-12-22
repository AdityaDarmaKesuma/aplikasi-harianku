// Membuat ikon Android dari bentuk yang sama dengan www/icons/icon.svg: node tools/buat-ikon.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const res = fileURLToPath(new URL('../android/app/src/main/res', import.meta.url));
const arcs = [
  ['M116,312A140,140 0,0 1,154.9 215.1', '#f0b429'],
  ['M161.3,208.7A140,140 0,0 1,251.5 172.1', '#3d9be0'],
  ['M260.5,172.1A140,140 0,0 1,350.7 208.7', '#ec6f4b'],
  ['M357.1,215.1A140,140 0,0 1,396 312', '#7d83e6'],
];
const vector = (size, view, group, white) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${view}"
    android:viewportHeight="${view}">
    <group ${group}>
${arcs.map(([d, c]) => `        <path android:pathData="${d}" android:strokeColor="${white ? '#ffffff' : c}" android:strokeWidth="44" />`).join('\n')}
        <path android:pathData="M206,312a50,50 0,1 1,100 0a50,50 0,1 1,-100 0z" android:fillColor="#ffffff" />
    </group>
</vector>
`;
const inIcon = 'android:scaleX="0.18" android:scaleY="0.18" android:translateX="7.92" android:translateY="7.92"';
const inBar = 'android:pivotX="256" android:pivotY="256" android:scaleX="1.45" android:scaleY="1.45"';
writeFileSync(`${res}/drawable/ic_launcher_foreground.xml`, vector(108, 108, inIcon));
writeFileSync(`${res}/drawable/ic_launcher_monochrome.xml`, vector(108, 108, inIcon, true));
writeFileSync(`${res}/drawable/ic_pengingat.xml`, vector(24, 512, inBar, true));

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/malam" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;
for (const name of ['ic_launcher', 'ic_launcher_round']) writeFileSync(`${res}/mipmap-anydpi-v26/${name}.xml`, adaptive);

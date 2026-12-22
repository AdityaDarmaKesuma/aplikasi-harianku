// Ikon kegiatan dipilih otomatis dari kata di nama jadwal.
const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  play: 'M8 5.5v13l10.5-6.500z',
  stop: 'M7 7h10v10H7z',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4',
  event: 'M5 6.500h14V20H5zM5 10.500h14M8.500 4v4M15.500 4v4',
  pray: 'M19 14.500A8 8 0 1 1 11.500 4.200a6.300 6.300 0 0 0 7.500 10.300zM17.500 4.500v4M15.500 6.500h4',
  sleep: 'M3.500 19v-12M3.500 15.500h17V19M20.500 15.500v-2a3 3 0 0 0-3-3H10v5M6.800 12.300h.01',
  wake: 'M12 7a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM12 10.500v3.300l2 1.500M4 7l3-2.500M20 7l-3-2.500',
  sport: 'M7 7.500v9M17 7.500v9M4 10v4M20 10v4M7 12h10',
  eat: 'M8 4v16M5 4v4.500a3 3 0 0 0 6 0V4M17 20V4c-2.500 1.500-3 4.500-3 8.500h3',
  drink: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v1.500M12.500 3.500v1.500',
  study: 'M12 7c-2-1.700-4.500-2-8-2v13c3.500 0 6 .3 8 2 2-1.700 4.500-2 8-2V5c-3.500 0-6 .3-8 2zM12 7v13',
  work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  code: 'M8.500 8L4.500 12l4 4M15.500 8l4 4-4 4M13.500 5.500l-3 13',
  bath: 'M12 3.500c3.500 4.200 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.800 5.500-10z',
  travel: 'M5 16.500V11l2-5h10l2 5v5.500zM5 11h14M7.500 16.500V19M16.500 16.500V19M8 13.800h.01M16 13.800h.01',
  shop: 'M5 8.500h14l-1 11.500H6zM9 11V7a3 3 0 0 1 6 0v4',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 19a5.500 5.500 0 0 1 11 0M16 5.300a3 3 0 0 1 0 5.400M17.500 14a5.500 5.500 0 0 1 3 5',
  money: 'M4 7h16v11H4zM4 11h16M7.500 15h3',
  health: 'M12 20C7 16 4 13 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 13 17 16 12 20z',
  home: 'M4 11.500L12 5l8 6.500M6.500 10v9.500h11V10M10 19.500v-5h4v5',
  phone: 'M8 3.500h8v17H8zM11 17.500h2',
  play2: 'M7.500 8h9a4.500 4.500 0 0 1 4 6.500c-1 2.500-3 2.500-4 .5h-9c-1 2-3 2-4-.5A4.500 4.500 0 0 1 7.500 8zM8.500 10.500v2.500M7.300 11.700h2.500M15.500 11.800h.01',
};

const WORDS = [
  ['pray', 'salat|sholat|shalat|solat|subuh|zuhur|dzuhur|duhur|asar|ashar|magrib|maghrib|isya|tahajud|dhuha|duha|ngaji|mengaji|quran|doa|ibadah|gereja|misa|kajian|puasa|sahur'],
  ['wake', 'bangun|alarm'],
  ['sleep', 'tidur|istirahat|rebahan'],
  ['sport', 'olahraga|gym|lari|jogging|senam|futsal|badminton|bulutangkis|renang|sepeda|yoga|workout|basket|voli'],
  ['health', 'obat|dokter|vitamin|terapi|klinik|posyandu'],
  ['drink', 'kopi|minum|teh|ngopi'],
  ['eat', 'makan|sarapan|masak|memasak|buka puasa|camilan'],
  ['code', 'coding|ngoding|program|programming|website|aplikasi'],
  ['study', 'belajar|baca|membaca|kuliah|sekolah|kelas|les|kursus|tugas|pr|ujian|skripsi'],
  ['people', 'rapat|meeting|kumpul|keluarga|teman|arisan|acara|reuni'],
  ['bath', 'mandi|cuci|wudu'],
  ['travel', 'berangkat|pulang|jemput|antar|perjalanan|kereta|bandara'],
  ['shop', 'belanja|pasar|beli'],
  ['money', 'bayar|tagihan|listrik|cicilan|transfer|gaji'],
  ['home', 'bersih|bersihkan|beres|menyapu|nyapu|setrika|rumah|pel'],
  ['phone', 'telepon|telpon|hubungi|video call|konten|posting'],
  ['play2', 'main|game|nonton|film|musik'],
  ['work', 'kerja|kantor|proyek|laporan|email|shift'],
].map(([name, words]) => [name, new RegExp(`(^|[^a-z])(${words})(?![a-z])`, 'i')]);

export const iconFor = (title) => WORDS.find(([, re]) => re.test(title))?.[0] ?? 'event';

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.flat().filter(Boolean));
  return el;
}
export const icon = (name) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: `i-${name}` },
  svg('path', { d: PATHS[name] }));

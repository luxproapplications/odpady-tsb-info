// Pobiera terminy odbioru z wyszukiwarki MZGO Dąbrowa Górnicza i zapisuje harmonogram.json.
// Gdy cokolwiek wygląda podejrzanie, kończy się błędem i zostawia poprzedni plik.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const BASE = 'https://mzgodg.pl';
const HEADERS = { 'X-Requested-With': 'XMLHttpRequest', 'User-Agent': 'odpady-harmonogram' };
const FRACTIONS = [
  { kod: 'ZM', nazwa: 'Odpady zmieszane', kolor: '#424242', mzgo: 'Zmieszane' },
  { kod: 'TW', nazwa: 'Plastik', kolor: '#F9A825', mzgo: 'Plastik' },
  { kod: 'PA', nazwa: 'Papier', kolor: '#1565C0', mzgo: 'Papier' },
  { kod: 'SZ', nazwa: 'Szkło', kolor: '#2E7D32', mzgo: 'Szkło' },
  { kod: 'BIO', nazwa: 'Bioodpady', kolor: '#6D4C2F', mzgo: 'Kuchenne' },
  { kod: 'ZIE', nazwa: 'Odpady zielone', kolor: '#7CB342', mzgo: 'Zielone' },
  { kod: 'GAB', nazwa: 'Odpady wielkogabarytowe', kolor: '#8E24AA', mzgo: 'Wielkogabarytowe' },
];

async function get(path) {
  const response = await fetch(BASE + path, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

async function scheduleFor(street, from, to) {
  const name = street.mzgo ?? street.nazwa;
  const found = JSON.parse(await get(`/waste-management/schedule/ajax-load-street/?term=${encodeURIComponent(name)}`));
  const match = found.results.find((r) => r.text === name);
  if (!match) throw new Error(`Brak ulicy w MZGO: ${name}`);

  const numbers = JSON.parse(await get(`/waste-management/schedule/ajax-load-street-number/?streetId=${match.id}&typeId=1`));
  if (numbers.results.length !== 1) {
    throw new Error(`${name}: MZGO dzieli ulicę na ${numbers.results.length} części, trzeba uzupełnić ulice.json`);
  }

  const html = await get(`/harmonogram/zabudowa-niska/?number=${numbers.results[0].id}&start=${from}&end=${to}`);
  const days = new Map();
  for (const [table] of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const title = table.match(/<th[^>]*>\s*([^<]+?)\s*<\/th>/)?.[1];
    const dates = [...table.matchAll(/datetime="(\d{4}-\d\d-\d\d)/g)].map((m) => m[1]);
    if (dates.length === 0) continue;
    const fraction = FRACTIONS.find((f) => f.mzgo === title);
    if (!fraction) throw new Error(`Nieznana frakcja w MZGO: ${title}`);
    for (const date of dates) {
      if (!days.has(date)) days.set(date, new Set());
      days.get(date).add(fraction.kod);
    }
  }
  const order = FRACTIONS.map((f) => f.kod);
  return [...days.keys()].sort().map((data) => ({
    data,
    frakcje: order.filter((kod) => days.get(data).has(kod)),
  }));
}

const streets = JSON.parse(readFileSync('ulice.json', 'utf8'));
const now = new Date();
const today = now.toISOString().slice(0, 10);
const from = Math.floor(now.getTime() / 1000) - 86400;
const to = Math.floor(Date.UTC(now.getUTCFullYear() + 1, 11, 31, 22) / 1000);

const zones = new Map();
const list = [];
for (const street of streets) {
  const days = await scheduleFor(street, from, to);
  if (days.filter((d) => d.data > today).length === 0) throw new Error(`${street.nazwa}: brak przyszłych terminów`);
  const key = JSON.stringify(days);
  if (!zones.has(key)) zones.set(key, { kod: `R${zones.size + 1}`, odbiory: days });
  const { mzgo, ...rest } = street;
  list.push({ ...rest, rejon: zones.get(key).kod });
}

const content = {
  przykladowe: false,
  zrodlo: 'MZGO Dąbrowa Górnicza (mzgodg.pl), zabudowa jednorodzinna',
  frakcje: FRACTIONS.map(({ mzgo, ...f }) => f),
  ulice: list,
  rejony: [...zones.values()],
};

const previous = existsSync('harmonogram.json') ? JSON.parse(readFileSync('harmonogram.json', 'utf8')) : null;
// Sam upływ czasu (znikające minione daty) nie jest zmianą, którą trzeba wysyłać na telefony.
const futureOnly = (data) => JSON.stringify([
  data.ulice,
  data.rejony.map((z) => [z.kod, z.odbiory.filter((d) => d.data > today)]),
]);
if (previous && futureOnly(previous) === futureOnly(content)) {
  console.log('Bez zmian w terminach.');
} else {
  const stamp = Number(today.replaceAll('-', ''));
  const wersja = Math.max(stamp, (previous?.wersja ?? 0) + 1);
  writeFileSync('harmonogram.json', JSON.stringify({ wersja, ...content }, null, 1) + '\n');
  const last = content.rejony.flatMap((z) => z.odbiory.map((d) => d.data)).sort().at(-1);
  console.log(`Zapisano wersję ${wersja}: ${list.length} ulic, ${zones.size} rejony, do ${last}.`);
}

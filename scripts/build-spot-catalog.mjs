import { writeFileSync } from 'node:fs';

const query = `[out:json][timeout:180];area["name"="岡山県"]["boundary"="administrative"]->.okayama;(
  nwr(area.okayama)["name"]["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|theme_park|artwork|information)$"];
  nwr(area.okayama)["name"]["historic"~"^(castle|ruins|monument|memorial|archaeological_site|fort|heritage)$"];
  nwr(area.okayama)["name"]["natural"~"^(peak|waterfall|cave_entrance|beach|spring)$"];
  nwr(area.okayama)["name"]["leisure"~"^(park|garden|nature_reserve)$"];
);out center tags;`;
const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: new URLSearchParams({ data: query }),
  headers: { 'User-Agent': 'OKATRI catalog builder (https://github.com/3125227-sketch/okayama-plus-trip)' },
  signal: AbortSignal.timeout(240000)
});
if (!response.ok) throw new Error(`Overpass HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
const data = await response.json();
const entries = data.elements.map(item => {
  const tags = item.tags || {};
  const name = tags['name:ja'] || tags.name;
  const lat = item.lat ?? item.center?.lat;
  const lng = item.lon ?? item.center?.lon;
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const area = tags['addr:city'] || tags['addr:municipality'] || '';
  const address = ['岡山県', area, tags['addr:suburb'], tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join('');
  return { name, area, address: address === '岡山県' ? '' : address, lat: +lat.toFixed(6), lng: +lng.toFixed(6), osm: `${item.type}/${item.id}` };
}).filter(Boolean);
const seen = new Set();
const unique = entries.filter(item => {
  const key = `${item.name.normalize('NFKC').replace(/\s/g, '')}:${item.lat.toFixed(3)}:${item.lng.toFixed(3)}`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
writeFileSync('src/tourist-spots.json', JSON.stringify(unique));
console.log(`Saved ${unique.length} spots`);

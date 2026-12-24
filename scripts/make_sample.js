// Builds data/sample.js: an invented hospital stockroom holding real recalled products, so every match can be checked against FDA.
const fs = require('node:fs'), path = require('node:path');
global.window = {};
const at = (f) => path.join(__dirname, '..', f);
require(at('data/recalls-1.js')); require(at('data/recalls-2.js'));
const M = require(at('src/match.js')), idx = M.index(window.RECALLS);
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const PLACES = ['Central supply', 'Operating room 3', 'Emergency', 'ICU', 'Cath lab', 'Consignment closet'];
const short = (s) => s.replace(/^(?:brand name|product name|product|description|generic name|medline (?:convenience )?kits?[^:]*)\s*[:;]\s*/i, '').split(/[;:(]|, (?:REF|Model|Catalog)|\s{2,}| REF| Model| Catalog| UDI| Item| Generic Name|,? Part Number|,? Product Code/)[0].trim().replace(/[ ,]+$/, '').replace(/ ,/g, ',');
const NAME = /catheter|tray|cannula|needle|suture|pump|syringe|electrode|stapl|guide ?wire|drape|tube|mask|sensor|implant|forceps/i;
const pick = [];
for (const r of window.RECALLS) {
  if (r.cut) continue;
  const m = /(?<!\d)(\d{14})(?!\d)[^A-Z0-9]{0,4}(?:LOTS?|LOT NUMBERS?)[ :#]*([A-Z0-9]{6,12})(?![A-Z0-9])/.exec(r.codes.toUpperCase());
  const name = short(r.product);
  if (m && /\d/.test(m[2]) && NAME.test(name) && name.length > 12 && name.length < 58) pick.push({ r, gtin: m[1], lot: m[2], name });
}
const firms = new Set(), use = pick.sort((a, b) => (a.r.cls > b.r.cls) - (a.r.cls < b.r.cls)).filter((p) => !firms.has(p.r.firm) && firms.add(p.r.firm)).slice(0, 15);
const rows = [];
const add = (o) => rows.push({ place: PLACES[Math.floor(rnd() * 6)], count: 1 + Math.floor(rnd() * 24), ...o });
use.forEach((p, i) => {
  const base = { name: p.name, maker: p.r.firm, gtin: p.gtin };
  if (i % 5 < 2) add({ ...base, lot: p.lot, ...(i === 0 ? { place: 'Consignment closet' } : {}) });
  else if (i % 5 < 4) add({ ...base, lot: `${p.lot.slice(0, 2)}${String(100000 + Math.floor(rnd() * 899999)).slice(0, p.lot.length - 2)}` });
  else add({ ...base, lot: '' });
});
const PLAIN = ['Exam gloves, nitrile, medium', 'Gauze sponge 4 x 4', 'Saline flush 10 mL', 'Pulse oximeter probe, adult', 'Foley catheter 16 Fr', 'IV start kit', 'Blood pressure cuff, adult', 'Sharps container 5 qt', 'Oxygen mask, adult', 'Suction tubing 10 ft', 'Alcohol prep pads', 'Surgical drape, large', 'ECG electrodes, 50 pack', 'Tracheostomy tube 8.0', 'Elastic bandage 4 in', 'Specimen cup, sterile', 'Feeding tube 12 Fr', 'Scalpel No. 10', 'Isolation gown, large', 'Bone wax', 'Chest drainage unit', 'Temperature probe', 'Skin stapler, 35 wide', 'Nasal cannula, adult', 'Endotracheal tube 7.5', 'Wound dressing 6 x 6', 'Needle 22 G x 1.5 in', 'Biopsy forceps', 'Warming blanket', 'Suture 3-0, 27 in'];
PLAIN.forEach((name, i) => add({ name, maker: ['Alder Supply', 'Birchwood Devices', 'Cedar Clinical'][i % 3], gtin: `0999${String(1000000000 + i * 7717).slice(1)}0`.padEnd(14, '0').slice(0, 14), lot: `T${40000 + Math.floor(rnd() * 59999)}` }));
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const text = ['Location,Item name,Manufacturer,GTIN,Lot,Qty', ...rows.sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place)).map((r) => [r.place, r.name, r.maker, r.gtin, r.lot, r.count].map(String).map(q).join(','))].join('\n');
fs.writeFileSync(at('data/sample.csv'), text + '\n');
fs.writeFileSync(at('data/sample.js'), `window.SAMPLE=${JSON.stringify(text)};\n`);
const out = M.match(M.parse(text), idx), tally = {};
for (const o of out) tally[o.verdict] = (tally[o.verdict] || 0) + 1;
console.log(rows.length, tally);
for (const o of out) if (o.hits.length) console.log(o.verdict, '|', o.row.place, '|', o.row.name, '|', o.row.lot, '|', o.hits[0].recall.id, o.hits[0].recall.cls, '|', o.hits[0].why);

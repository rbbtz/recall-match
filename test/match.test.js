const test = require('node:test'), assert = require('node:assert/strict');
global.window = {}; require('../data/recalls-1.js'); require('../data/recalls-2.js');
const M = require('../src/match.js');
const make = (codes, more = {}) => ({ id: 'Z-1', cls: 'Class II', firm: 'Alder Devices Inc', date: '20260101', product: 'Tray', reason: '', codes, ...more });
const run = (codes, row, more) => M.match([row], M.index([make(codes, more)]))[0];

test('reads scanned barcodes with and without parentheses', () => {
  assert.deepEqual(M.gs1('(01)08719189137118(17)240222(10)QCAB6AN505'), { gtin: '08719189137118', expires: '240222', lot: 'QCAB6AN505' });
  assert.deepEqual(M.gs1('01087191891371181724022210QCAB6AN505\x1d21SN7'), { gtin: '08719189137118', expires: '240222', lot: 'QCAB6AN505', serial: 'SN7' });
});
test('a listed lot is pulled and an unlisted one is clear', () => {
  const c = 'UDI-DI 10884389891360 Lots 21GBI377 21IBL299';
  assert.equal(run(c, { gtin: '10884389891360', lot: '21gbi377' }).verdict, 'pull');
  assert.equal(run(c, { gtin: '10884389891360', lot: '21GBI378' }).verdict, 'clear');
});
test('the case, box and unit of one product all match', () => assert.equal(run('UDI-DI 50888439967812 (cs) Lot 540480', { gtin: '10888439967814', lot: '540480' }).verdict, 'pull'));
test('ranges are read as numbers', () => {
  const c = 'REF 21-7346-24: UDI/DI 35019517161957; Lot Numbers: 3776356 through 4320785;';
  assert.equal(run(c, { gtin: '35019517161957', lot: '4000000' }).verdict, 'pull');
  assert.equal(run(c, { gtin: '35019517161957', lot: '4320786' }).verdict, 'clear');
});
test('a lot listed under another product is a check, not a clear', () => {
  const c = 'UDI-DI 10198459146961 Lot 25KBH332 UDI-DI 10198459625008 Lot 25LMF684';
  assert.equal(run(c, { gtin: '10198459146961', lot: '25LMF684' }).verdict, 'check');
});
test('a product listed twice is searched in both places', () => assert.equal(run('GTIN 10888439038620 LOT J43U76; GTIN 10888439038620 LOT J43U77', { gtin: '10888439038620', lot: 'J43U77' }).verdict, 'pull'));
test('never says clear when the recall cannot rule the lot out', () => {
  const row = { gtin: '08719189137118', lot: 'QQ771299' };
  for (const c of ['08719189137118 lots beginning with QQ', '08719189137118 Lot AB1234 and higher', '08719189137118 Lots 23XX', '08719189137118 Lot A123 through B99', '08719189137118 units manufactured before 05/2024 lot AB1234', '08719189137118 Software version 2.5.1']) assert.equal(run(c, row).verdict, 'check', c);
  assert.equal(run('08719189137118 Lot AB1234', row, { cut: 1 }).verdict, 'check');
  assert.equal(run('08719189137118 Lot AB1234', { gtin: '08719189137118' }).verdict, 'check');
});
test('a recall of every lot is a pull', () => assert.equal(run('Model 66800164 UDI 08719189137118; All pumps of this model are affected.', { gtin: '08719189137118', lot: 'X9999' }).verdict, 'pull'));
test('a short number needs the maker to agree', () => {
  assert.equal(run('Catalog 50001 Lot AB1234', { catalog: '50001', lot: 'AB1234', maker: 'Birch Supply' }).verdict, 'none');
  assert.equal(run('Catalog 50001 Lot AB1234', { catalog: '50001', lot: 'AB1234', maker: 'Alder Devices' }).verdict, 'pull');
});
test('a row with no product number is reported, not passed', () => assert.equal(run('Lot 1', { name: 'Gauze' }).verdict, 'blind'));
test('real recalls: every product and lot pair is caught, and altered lots are never pulled', () => {
  const idx = M.index(window.RECALLS); let n = 0;
  for (const r of window.RECALLS) for (const m of r.cut ? [] : r.codes.toUpperCase().matchAll(/(?<!\d)(\d{14})(?!\d)[^A-Z0-9]{0,4}(?:LOTS?|LOT NUMBERS?|LOT\/SERIAL NUMBERS?|LOT CODES?)[ :#]*([A-Z0-9]{5,14})(?![A-Z0-9])/g)) {
    if (!/\d/.test(m[2])) continue; n++;
    const at = (lot) => M.match([{ gtin: m[1], lot }], idx)[0].hits.find((h) => h.recall === r).verdict;
    assert.equal(at(m[2]), 'pull', `${r.id} ${m[2]}`); assert.notEqual(at(`ZZ9${m[2].slice(3)}Q`), 'pull');
  }
  assert.ok(n > 1000);
});
test('explains a file with no product column', () => assert.throws(() => M.parse('Name,Qty\nGauze,3'), /UDI, GTIN/));

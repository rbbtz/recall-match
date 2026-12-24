/* Matches stock on the shelf to FDA device recalls. No page code, so it runs in a browser, in Node and in tests.
   The rule it follows everywhere: never say "clear" unless the recall was read well enough to rule the lot out. */
(function (root) {
  'use strict';

  const clean = (s) => String(s ?? '').toUpperCase().trim();
  const bare = (s) => clean(s).replace(/[^A-Z0-9]/g, '');
  // The first digit of a GTIN is the packaging level and the last is a check digit, so each, box and case share the middle twelve.
  const core = (s) => { const d = String(s ?? '').replace(/\D/g, ''); return d.length >= 11 && d.length <= 14 ? d.padStart(14, '0').slice(1, 13) : ''; };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Reads the string a barcode scanner types, with or without the printed parentheses.
  function gs1(text) {
    const out = {}, name = { '01': 'gtin', '10': 'lot', '21': 'serial', '17': 'expires', '11': 'made' };
    let s = String(text).trim().replace(/^\](?:C1|d2|Q3)/, '');
    if (/\(01\)/.test(s)) { for (const m of s.matchAll(/\((01|10|21|17|11)\)\s*([^()]+)/g)) out[name[m[1]]] = m[2].trim(); return out; }
    if (!/^01\d{14}/.test(s)) return out;
    while (s) {
      const ai = s.slice(0, 2); s = s.slice(2);
      const fixed = { '01': 14, '17': 6, '11': 6 }[ai];
      if (fixed) { out[name[ai]] = s.slice(0, fixed); s = s.slice(fixed).replace(/^\x1d/, ''); }
      else if (name[ai]) { const end = s.indexOf('\x1d'); out[name[ai]] = end < 0 ? s : s.slice(0, end); s = end < 0 ? '' : s.slice(end + 1); }
      else break;
    }
    return out;
  }

  const GTIN = /(?<![A-Z0-9])\(?0?1?\)?(\d{11,14})(?![A-Z0-9])/g;
  const ALL = /\b(?:all|every)\s+(?:[\w/-]+\s+){0,3}?(?:lots?|lot numbers?|serials?|serial numbers?|batch(?:es)?|units?|devices?|products?|codes?|pumps?|systems?)\b/i;

  function index(recalls) {
    const byCore = new Map(), byToken = new Map();
    const add = (map, k, i) => { const l = map.get(k); if (!l) map.set(k, [i]); else if (l[l.length - 1] !== i) l.push(i); };
    recalls.forEach((r, i) => {
      const text = `${clean(r.codes)} ${clean(r.product)}`;
      for (const m of text.matchAll(GTIN)) add(byCore, core(m[1]), i);
      for (const t of new Set(text.split(/[\s,;:()]+|\/(?=\d{11,14}\b)|(?<=\b\d{11,14})\//))) { const b = bare(t); if (b.length >= 4 && /\d/.test(b)) add(byToken, b, i); }
    });
    return { recalls, byCore, byToken };
  }

  // The part of a recall that belongs to one product: from its number to the next product's number.
  function section(codes, at, len) {
    const after = codes.slice(at + len), found = [...after.matchAll(GTIN)];
    for (const m of found) {
      const before = after.slice(0, m.index);
      if (/\b(LOTS?|BATCH(?:ES)?|SERIALS?|S\/N|SN)\b/.test(before) || lots(before).length) return after.slice(0, m.index);
    }
    return after;
  }
  const NOISE = /^(?:UDI|DI|PI|GTIN|REF|LOTS?|NUMBERS?|MODEL|CATALOG|ITEM|SERIAL|BATCH|UNKNOWN|CASE|EACH|EXP|US|OUS|\d{1,3}|\d{11,14})$/;
  const lots = (s) => s.split(/[\s,;:()/]+/).map(bare).filter((t) => t.length >= 4 && /\d/.test(t) && !NOISE.test(t));

  function hasLot(text, lot) {
    const plain = clean(lot);
    if (new RegExp(`(?<![A-Z0-9])${esc(plain)}(?![A-Z0-9])`).test(text)) return 'listed';
    const b = bare(lot);
    if (b.length >= 5 && text.split(/[\s,;:()]+/).some((t) => bare(t) === b)) return 'listed';
    const p = /^([A-Z]*)(\d{4,})([A-Z]*)$/.exec(b);
    if (p) for (const m of text.matchAll(/(?<![A-Z0-9])([A-Z]*)(\d{4,})([A-Z]*)\s*(?:THROUGH|THRU|TO|–|-)\s*([A-Z]*)(\d{4,})([A-Z]*)(?![A-Z0-9])/g)) {
      if (m[1] === p[1] && m[4] === p[1] && m[3] === p[3] && m[2].length === m[5].length && p[2].length === m[2].length && +p[2] >= +m[2] && +p[2] <= +m[5]) return 'range';
    }
    return '';
  }

  // Wording that sets a boundary this code cannot test. It blocks a "clear".
  const VAGUE = /\b(?:BEGINNING|STARTING|ENDING|PREFIX|SUFFIX)\b|\b(?:AND|OR) (?:ABOVE|BELOW|HIGHER|LOWER|LATER|EARLIER|PRIOR|NEWER|OLDER)\b|\bUP TO\b|\b(?:LOWER|HIGHER|GREATER|LESS|EARLIER|LATER) THAN\b|\bNOT LIMITED TO\b|[A-Z0-9]{2,}(?:XX+|\*)(?![A-Z0-9])/;
  function oddRange(text) {
    for (const m of text.matchAll(/(?<![A-Z0-9])([A-Z0-9.-]*\d[A-Z0-9.-]*)\s*(?:THROUGH|THRU|TO|–)\s*([A-Z0-9.-]*\d[A-Z0-9.-]*)/g)) {
      const a = /^([A-Z]*)(\d{4,})([A-Z]*)$/.exec(bare(m[1])), b = /^([A-Z]*)(\d{4,})([A-Z]*)$/.exec(bare(m[2]));
      if (!a || !b || a[2].length !== b[2].length || a[1] !== b[1]) return true;
    }
    return false;
  }

  const firmWords = (s) => clean(s).replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !/^(INC|LLC|LTD|CORP|CORPORATION|COMPANY|THE|MEDICAL|HEALTH|HEALTHCARE|SYSTEMS|INDUSTRIES|INTERNATIONAL|GMBH|USA|AMERICA|AND|SURGICAL|DEVICES|PRODUCTS|TECHNOLOGIES)$/.test(w));
  const sameFirm = (a, b) => { const w = new Set(firmWords(b)); return firmWords(a).some((x) => w.has(x)); };

  // One stock row against one recall that names its product.
  function judge(row, r, how) {
    const codes = clean(r.codes), numbers = [clean(row.lot), clean(row.serial)].filter(Boolean), lot = numbers[0];
    // A recall can list the same product several times with different lots, so every mention counts.
    const at = [];
    if (how === 'gtin') { const c = core(row.gtin); for (const m of codes.matchAll(GTIN)) if (core(m[1]) === c) at.push([m.index, m[0].length]); }
    if (!at.length && row.catalog) for (const m of codes.matchAll(new RegExp(`(?<![A-Z0-9])${esc(clean(row.catalog))}(?![A-Z0-9])`, 'g'))) at.push([m.index, m[0].length]);
    const part = at.length ? at.map(([i, n]) => section(codes, i, n)).join(' ; ') : codes;
    const own = lots(part).length > 0, scope = own ? part : codes;
    const show = (t, k) => { const i = Math.max(0, t.indexOf(clean(k))); return t.slice(Math.max(0, i - 70), i + 90).trim(); };
    const make = (verdict, why, quote) => ({ verdict, why, quote: quote || (at.length ? codes.slice(Math.max(0, at[0][0] - 30)) : codes).slice(0, 170).trim(), recall: r, how });

    for (const n of numbers) {
      const hit = hasLot(scope, n);
      if (hit && how !== 'lot') return make('pull', hit === 'range' ? `Lot ${n} falls inside a recalled range.` : `Lot ${n} is on the recall.`, show(scope, n));
      if (how === 'lot') return make('check', `Lot ${n} is on a recall from this maker, but the product number differs.`, show(codes, n));
      if (own && hasLot(codes, n)) return make('check', `Lot ${n} is on this recall under a different product.`, show(codes, n));
    }
    if (ALL.test(part) || (!own && ALL.test(codes))) return make('pull', 'The recall covers every lot of this product.');
    if (r.cut) return make('check', 'The recall is too long to hold here in full. Read the FDA record.');
    if (!lot) return make('check', 'This product is recalled for some lots. Read the lot on the box.');
    if (!lots(scope).length) return make('check', 'The recall names this product but gives no lots that can be read.');
    if (/\b(?:MANUFACTURED|DISTRIBUTED|SHIPPED|EXPIR\w*|SOLD)\b[^.;]{0,30}\b(?:BEFORE|AFTER|BETWEEN|FROM|PRIOR|ON OR)\b/.test(codes)) return make('check', 'This recall is defined by date, not by lot.');
    if (VAGUE.test(scope) || oddRange(scope)) return make('check', 'The recall describes its lots in words this tool cannot test.');
    if (/\bSOFTWARE\b|\bVERSIONS?\b/.test(codes) && !/\b(LOT|SERIAL|BATCH)/.test(codes)) return make('check', 'This recall depends on the software version.');
    return make('clear', `The recall covers other lots of this product. Lot ${lot} is not on it.`);
  }

  const RANK = { pull: 0, check: 1, clear: 2 };
  const CLASS = { 'Class I': 0, 'Class II': 1, 'Class III': 2 };

  function match(rows, idx) {
    return rows.map((raw) => {
      const row = { ...raw, ...(raw.scan ? gs1(raw.scan) : {}) }, seen = new Map();
      const put = (i, how) => { if (!seen.has(i)) seen.set(i, how); };
      for (const i of idx.byCore.get(core(row.gtin)) || []) put(i, 'gtin');
      const cat = bare(row.catalog);
      if (cat.length >= 4 && /\d/.test(cat)) for (const i of idx.byToken.get(cat) || []) {
        // A short all-digit number can belong to anyone, so the maker has to agree too.
        const weak = /^\d+$/.test(cat) || cat.length < 6;
        if (row.maker ? sameFirm(row.maker, idx.recalls[i].firm) || (!weak && !row.gtin) : !weak) put(i, 'catalog');
      }
      const lot = bare(row.lot) || bare(row.serial);
      if (lot.length >= 6 && row.maker) for (const i of idx.byToken.get(lot) || []) if (sameFirm(row.maker, idx.recalls[i].firm)) put(i, 'lot');
      const hits = [...seen].map(([i, how]) => judge(row, idx.recalls[i], how))
        .sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || (CLASS[a.recall.cls] ?? 3) - (CLASS[b.recall.cls] ?? 3));
      const none = !core(row.gtin) && !row.catalog;
      return { row, hits, verdict: hits.length ? hits[0].verdict : none ? 'blind' : 'none' };
    });
  }

  const COLUMNS = { gtin: /gtin|udi|barcode|di\b/i, catalog: /catalog|ref\b|model|item ?(?:no|num|#|code)|sku|part/i, lot: /lot|batch/i, serial: /serial/i, maker: /maker|manufact|vendor|brand|firm|supplier/i, name: /desc|name|product|item$/i, place: /loca|room|shelf|bin|dept|department|unit$|place/i, count: /qty|quant|count|on.?hand/i, scan: /scan/i };
  function csv(text) {
    const rows = [[]]; let cell = '', q = false; const s = text.replace(/^\uFEFF/, '');
    const sep = (s.split('\n')[0].match(/\t/g) || []).length ? '\t' : ',';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
    }
    rows[rows.length - 1].push(cell); return rows.filter((r) => r.some((c) => c.trim()));
  }
  function parse(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.every((l) => gs1(l).gtin)) return lines.map((l, i) => ({ id: i, scan: l.trim(), ...gs1(l), name: '', place: 'Scanned', count: 1 }));
    const [head, ...body] = csv(text), at = {}, used = new Set();
    for (const [k, re] of Object.entries(COLUMNS)) { const i = head.findIndex((h, j) => !used.has(j) && re.test(h.trim())); if (i >= 0) { at[k] = i; used.add(i); } }
    if (at.gtin === undefined && at.catalog === undefined && at.scan === undefined) throw new Error('Needs a column for the UDI, GTIN, catalog number or scanned barcode.');
    return body.map((r, i) => { const o = { id: i }; for (const k in at) o[k] = (r[at[k]] || '').trim(); o.count = +o.count || 1; o.place ||= 'No location'; return o; });
  }

  const api = { gs1, core, index, match, judge, parse, csv, hasLot, lots, section };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Recall = api;
})(typeof window === 'undefined' ? globalThis : window);

(() => {
  const { index, match, parse, judge, core } = Recall;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const date = (s) => new Date(Date.UTC(+s.slice(0, 4), s.slice(4, 6) - 1, +s.slice(6, 8))).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const LEVEL = { 'Class I': 'Class I, the most serious', 'Class II': 'Class II', 'Class III': 'Class III, the least serious' };
  const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
  const idx = index(RECALLS);
  let rows = parse(SAMPLE), out, open = null, sample = true;
  const gone = new Set();

  function draw(fresh) {
    if (fresh) { out = match(rows, idx); gone.clear(); }
    const by = (v) => out.filter((o) => o.verdict === v);
    const pull = by('pull'), check = by('check'), clear = by('clear'), blind = by('blind');
    if (fresh) open = (pull.find((o) => o.hits[0].recall.cls === 'Class I') || pull[0] || check[0] || {}).row?.id ?? null;
    $('headline').textContent = pull.length ? `${many(pull.length, 'product')} on these shelves ${pull.length === 1 ? 'is' : 'are'} under recall.` : check.length ? `${many(check.length, 'product')} ${check.length === 1 ? 'needs' : 'need'} a closer look.` : 'No recalled lots on these shelves.';
    $('sub').textContent = `${many(out.length, 'product')} checked against ${many(RECALLS.length, 'ongoing recall')}. ${pull.some((o) => o.hits[0].recall.cls === 'Class I') ? 'At least one is Class I, where use could cause serious injury or death.' : ''}`;
    $('key').innerHTML = [['pull', pull.length, 'Pull now'], ['check', check.length, 'Check by hand'], ['clear', clear.length, 'Recalled, but not your lot'], ['none', by('none').length, 'No recall found'], ...(blind.length ? [['blind', blind.length, 'No product number']] : [])].map(([c, n, l]) => `<li class="${c}"><i></i><b>${n}</b> ${l}</li>`).join('');
    const places = [...new Set(out.map((o) => o.row.place))], rank = { pull: 0, check: 1, clear: 2, blind: 3, none: 4 };
    $('shelves').innerHTML = places.map((p) => {
      const here = out.filter((o) => o.row.place === p).sort((a, b) => rank[a.verdict] - rank[b.verdict]);
      const sel = here.find((o) => o.row.id === open);
      return `<section class="shelf"><h2>${esc(p)}</h2><div class="boxes">${here.slice(0, 60).map(box).join('')}${here.length > 60 ? `<p>${here.length - 60} more with nothing to do.</p>` : ''}</div><div class="board"></div>${sel ? slip(sel) : ''}</section>`;
    }).join('');
    list(pull, check);
    $('source').innerHTML = `Source: <a href="https://open.fda.gov/apis/device/enforcement/">openFDA device recall reports</a>, updated ${esc(RECALL_META.updated)}.`;
  }

  // The bars come from the product number, so two boxes of one product look alike.
  const bars = (n) => { const d = String(n || '').replace(/\D/g, '').padEnd(14, '3'); let x = 0, g = ''; for (const c of d) { const w = 1 + (+c % 3); g += `<rect x="${x}" width="${w}" height="16"/>`; x += w + 1 + (+c % 2); } return `<svg viewBox="0 0 ${x} 16" preserveAspectRatio="none" aria-hidden="true">${g}</svg>`; };
  const TAG = { pull: 'Pull', check: 'Check' };
  function box(o) {
    const off = gone.has(o.row.id);
    return `<button type="button" class="box ${o.verdict}${off ? ' gone' : ''}" data-i="${o.row.id}" aria-expanded="${open === o.row.id}">${TAG[o.verdict] ? `<em>${off ? 'Pulled' : TAG[o.verdict]}</em>` : ''}<span><b>${esc(o.row.name || o.row.catalog || o.row.gtin)}</b>${bars(o.row.gtin || o.row.catalog)}<small>${o.row.lot ? `Lot ${esc(o.row.lot)}` : 'No lot recorded'}</small></span></button>`;
  }
  const link = (r) => `https://api.fda.gov/device/enforcement.json?search=recall_number:%22${encodeURIComponent(r.id)}%22`;
  function mark(q, row) { const k = (row.lot || row.serial || '').toUpperCase(), e = esc(q); return k && e.includes(esc(k)) ? e.replace(esc(k), `<mark>${esc(k)}</mark>`) : e; }
  function slip(o) {
    const h = o.hits[0], r = o.row;
    if (!h) return `<div class="slip"><h3>${esc(r.name || r.gtin)}</h3><p>${o.verdict === 'blind' ? 'This row has no UDI, GTIN or catalog number, so it cannot be checked.' : 'No ongoing recall since January 2026 names this product. Older recalls can be checked below.'}</p></div>`;
    return `<div class="slip ${h.verdict}"><h3>${esc(r.name || r.gtin)}</h3><p class="why">${esc(h.why)}</p><dl><dt>Why it was recalled</dt><dd>${esc(h.recall.reason)}</dd><dt>Recall</dt><dd><a href="${link(h.recall)}">${esc(h.recall.id)}</a>, ${LEVEL[h.recall.cls] || 'not yet classified'}, reported ${date(h.recall.date)}</dd><dt>From the recall</dt><dd class="quote">${mark(h.quote, r)}</dd><dt>On the shelf</dt><dd>${many(r.count, 'unit')}, ${esc(r.maker || 'maker not recorded')}</dd></dl>${o.hits.length > 1 ? `<p class="small">${many(o.hits.length - 1, 'other recall')} also ${o.hits.length === 2 ? 'names' : 'name'} this product: ${o.hits.slice(1, 6).map((x) => `<a href="${link(x.recall)}">${esc(x.recall.id)}</a>`).join(', ')}.</p>` : ''}</div>`;
  }

  function list(pull, check) {
    const todo = [...pull, ...check];
    $('listsay').textContent = todo.length ? `${many(pull.reduce((t, o) => t + o.row.count, 0), 'unit')} to pull. ${check.length ? `${many(check.length, 'product')} to check by hand.` : ''}` : 'Nothing to pull.';
    $('save').hidden = !todo.length;
    $('pull').innerHTML = todo.length ? `<thead><tr><th scope="col">Done</th><th scope="col">Where</th><th scope="col">Product</th><th scope="col">Lot</th><th scope="col">Do</th></tr></thead><tbody>${todo.map((o) => `<tr class="${o.verdict}"><td><input type="checkbox" data-c="${o.row.id}" aria-label="${esc(o.row.name)} done"${gone.has(o.row.id) ? ' checked' : ''}></td><td>${esc(o.row.place)}</td><td>${esc(o.row.name || o.row.gtin)}</td><td>${esc(o.row.lot || 'None')}</td><td>${o.verdict === 'pull' ? `Pull ${o.row.count}` : 'Check'}</td></tr>`).join('')}</tbody>` : '';
  }

  $('shelves').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const id = +b.dataset.i; open = open === id ? null : id; draw(); document.querySelector(`[data-i="${id}"]`)?.focus({ preventScroll: true }); };
  $('pull').onchange = (e) => { const id = +e.target.dataset.c; gone.has(id) ? gone.delete(id) : gone.add(id); draw(); document.querySelector(`[data-c="${id}"]`)?.focus({ preventScroll: true }); };
  $('save').onclick = () => {
    const q = (s) => (/[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : s), safe = (s) => (/^[=+@-]/.test(String(s)) ? `'${s}` : s);
    const lines = [['Action', 'Location', 'Product', 'Manufacturer', 'GTIN', 'Lot', 'Units', 'Recall', 'Class', 'Reason', 'Why', 'Done'], ...out.filter((o) => TAG[o.verdict]).map((o) => [o.verdict === 'pull' ? 'Pull' : 'Check', o.row.place, o.row.name, o.row.maker, o.row.gtin, o.row.lot, o.row.count, o.hits[0].recall.id, o.hits[0].recall.cls, o.hits[0].recall.reason, o.hits[0].why, gone.has(o.row.id) ? 'Yes' : ''])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.map((l) => l.map((c) => q(safe(c ?? ''))).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'pull-list.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // FDA answers one product at a time and allows 240 questions a minute without a key.
  $('older').onclick = async () => {
    const ask = out.filter((o) => core(o.row.gtin) && !['pull'].includes(o.verdict)).slice(0, 200); let done = 0, found = 0, failed = 0;
    $('older').disabled = true;
    const one = async (o) => {
      const g = String(o.row.gtin).replace(/\D/g, '');
      try {
        const res = await fetch(`https://api.fda.gov/device/enforcement.json?limit=25&search=status:%22Ongoing%22+AND+code_info:%22${g}%22`);
        if (res.ok) for (const x of (await res.json()).results) {
          if (o.hits.some((h) => h.recall.id === x.recall_number)) continue;
          const h = judge(o.row, { id: x.recall_number, cls: x.classification, firm: x.recalling_firm, date: x.report_date, product: x.product_description, reason: x.reason_for_recall, codes: x.code_info }, 'gtin');
          o.hits.push(h); found++;
        } else if (res.status !== 404) failed++;
        const rank = { pull: 0, check: 1, clear: 2 }; o.hits.sort((a, b) => rank[a.verdict] - rank[b.verdict]); if (o.hits.length) o.verdict = o.hits[0].verdict;
      } catch { failed++; }
      $('said').textContent = `Asked FDA about ${++done} of ${ask.length}.`;
    };
    const queue = [...ask]; await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
    $('older').disabled = false; draw();
    $('said').textContent = `${many(ask.length, 'product')} checked with FDA. ${found ? `${many(found, 'older recall')} found.` : 'No older recall names them.'}${failed ? ` ${failed} could not be checked. Try again in a minute.` : ''}`;
  };

  const load = (text, mine) => { try { const r = parse(text); if (!r.length) throw new Error('No rows found.'); rows = r; sample = !mine; $('error').textContent = ''; $('reset').hidden = sample; draw(true); scrollTo({ top: 0 }); } catch (e) { $('error').textContent = e.message; } };
  $('file').onchange = async (e) => { const f = e.target.files[0]; if (f) load(await f.text(), true); };
  $('go').onclick = () => { const t = $('scan').value.trim(); t ? load(t, true) : ($('error').textContent = 'Scan or paste at least one barcode.'); };
  $('reset').onclick = () => { $('file').value = ''; load(SAMPLE, false); };
  draw(true);
})();

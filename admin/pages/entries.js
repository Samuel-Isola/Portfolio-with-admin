import { html, raw, setHtml, on, debounce, download, pickFile } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox, sheet, dialog } from '../core/ui.js';
import { plural, num, dayKey, fmt } from '../core/format.js';
import { thumb, statusPill } from '../core/entry-ui.js';
import { lockedView } from '../core/access.js';
import { STATUS_LABEL, entryTitle, entrySubtitle, firstImage, toCsvRow, fromCsvRow } from '../../shared/content.js';
import { validateEntry } from '../../shared/checks.js';
import { objectsToCsv, csvToObjects } from '../../shared/csv.js';

const FILTERS = ['all', 'live', 'ready', 'draft', 'hidden'];

export default async function entries(page, ctx) {
  const { store, access, kit } = ctx;
  const allowed = store.allowedTypes();
  const allTypes = store.allowedTypes(true);
  const typeKey = allTypes.includes(ctx.params[0]) ? ctx.params[0] : allowed[0];
  const type = store.types[typeKey];
  const isAllowed = allowed.includes(typeKey);

  const chips = allTypes.length > 1 ? html`<nav class="chips" aria-label="Content types">${allTypes.map((t) => html`
    <a class="chip" href="#/entries/${t}" ${t === typeKey ? raw('aria-current="page"') : ''}>${store.types[t].label}${allowed.includes(t) ? '' : html` ${icon('lock', 12)}`}</a>`)}</nav>` : '';

  if (!isAllowed) {
    setHtml(page, html`${chips}<div>${lockedView(ctx, 'allTypes')}</div>`);
    ctx.top({ title: type.label });
    return;
  }

  ctx.top({
    title: type.label,
    actions: html`<button type="button" class="icon-btn" data-act="more" aria-label="More options">${icon('more')}</button>
      <a class="btn btn-primary btn-sm" href="#/edit/${typeKey}/new">${icon('plus', 18)} Add<span class="hide-m">&nbsp;${type.one}</span></a>`,
  });

  const [list, liveTotal] = await Promise.all([
    store.entries(typeKey),
    Promise.all(allowed.map((t) => store.entries(t))).then((ls) => ls.flat().filter((e) => e.status === 'live').length),
  ]);
  if (!ctx.alive) return;

  const hasSold = Object.entries(type.fields).find(([, f]) => f.type === 'toggle' && /sold/i.test(f.label))?.[0];
  const state = { q: '', filter: FILTERS.includes(ctx.query.get('status')) ? ctx.query.get('status') : 'all', mode: 'list', sel: new Set(), live: liveTotal };
  const limit = store.plan.limits.liveEntries;

  setHtml(page, html`
    ${chips}
    <div class="stack-sm">
      <div class="field"><label class="sr-only" for="q">Search ${type.label.toLowerCase()}</label>
        <input id="q" class="input" type="search" placeholder="Search ${type.label.toLowerCase()}" autocomplete="off"></div>
      <div class="chips" data-filters role="group" aria-label="Filter by status"></div>
      <p class="tiny muted" data-limit></p>
    </div>
    <div data-bar></div>
    <div data-list></div>`);

  const $list = page.querySelector('[data-list]');
  const $bar = page.querySelector('[data-bar]');

  const counts = () => {
    const c = { all: list.length, live: 0, ready: 0, draft: 0, hidden: 0, sold: 0 };
    for (const e of list) { c[e.status || 'draft']++; if (hasSold && e[hasSold]) c.sold++; }
    return c;
  };

  const visible = () => {
    const q = state.q.trim().toLowerCase();
    return list.filter((e) => {
      if (state.mode !== 'reorder') {
        if (state.filter === 'sold') { if (!e[hasSold]) return false; }
        else if (state.filter !== 'all' && (e.status || 'draft') !== state.filter) return false;
      }
      if (!q) return true;
      return `${entryTitle(type, e)} ${entrySubtitle(type, e, fmt())}`.toLowerCase().includes(q);
    });
  };

  const drawFilters = () => {
    const c = counts();
    const keys = [...FILTERS, ...(hasSold ? ['sold'] : [])];
    setHtml(page.querySelector('[data-filters]'), html`${keys.map((k) => html`
      <button type="button" class="chip" data-filter="${k}" aria-pressed="${state.filter === k}" ${state.mode === 'reorder' ? 'disabled' : ''}>${k === 'all' ? 'All' : k === 'sold' ? 'Sold out' : STATUS_LABEL[k]} <span class="n">${c[k]}</span></button>`)}`);
    const p = page.querySelector('[data-limit]');
    p.textContent = `${num(state.live)} of ${num(limit)} live entries on your plan${allowed.length > 1 ? ' (all lists)' : ''}.`;
    p.classList.toggle('err-text', state.live > limit);
  };

  const pills = (e) => html`${hasSold && e[hasSold] ? html`<span class="pill s-sold">Sold out</span>` : ''}${statusPill(e)}`;
  const main = (e) => html`${thumb(kit, firstImage(type, e))}<span class="li-main"><span class="li-title">${entryTitle(type, e)}</span><span class="li-sub">${entrySubtitle(type, e, fmt()) || ' '}</span><span class="li-pills">${pills(e)}</span></span>`;

  const drawList = () => {
    const rows = visible();
    if (!list.length) {
      setHtml($list, html`<div class="card empty">${icon('list', 32)}<p class="h2">No ${type.label.toLowerCase()} yet</p><p class="small">Add your first ${type.one}. It stays a draft until you make it live.</p><a class="btn btn-primary" href="#/edit/${typeKey}/new">${icon('plus', 18)} Add ${type.one}</a></div>`);
      return;
    }
    if (!rows.length) {
      setHtml($list, html`<div class="card empty">${icon('search', 28)}<p class="small">Nothing matches. <button type="button" class="linkish" data-act="clear">Clear the search and filters</button></p></div>`);
      return;
    }
    if (state.mode === 'select') {
      setHtml($list, html`<div class="list">${rows.map((e) => html`
        <label class="li ${state.sel.has(e.id) ? 'is-selected' : ''}"><input type="checkbox" class="tick" data-sel value="${e.id}" ${state.sel.has(e.id) ? 'checked' : ''} aria-label="Select ${entryTitle(type, e)}">${main(e)}</label>`)}</div>`);
    } else if (state.mode === 'reorder') {
      setHtml($list, html`<p class="tiny muted">Drag a row, or use the arrows. The site shows them in this order.</p><div class="list" data-sortable>${rows.map((e, i) => html`
        <div class="li" draggable="${state.q ? 'false' : 'true'}" data-id="${e.id}"><span class="hide-m">${icon('drag', 18)}</span>${main(e)}
          <button type="button" class="icon-btn" data-act="move" data-id="${e.id}" data-dir="-1" aria-label="Move ${entryTitle(type, e)} up" ${i === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
          <button type="button" class="icon-btn" data-act="move" data-id="${e.id}" data-dir="1" aria-label="Move ${entryTitle(type, e)} down" ${i === rows.length - 1 ? 'disabled' : ''}>${icon('down', 18)}</button></div>`)}</div>`);
    } else {
      setHtml($list, html`<div class="list">${rows.map((e) => html`
        <div class="li" data-id="${e.id}"><a class="li-link" href="#/edit/${typeKey}/${e.id}">${main(e)}</a>
          <button type="button" class="icon-btn" data-act="row" data-id="${e.id}" aria-label="Actions for ${entryTitle(type, e)}">${icon('more', 18)}</button></div>`)}</div>
        <p class="tiny muted hide-m">Tip: press and hold a row for quick actions.</p>`);
    }
  };

  const drawBar = () => {
    if (state.mode === 'select') {
      const n = state.sel.size;
      setHtml($bar, html`<div class="card bulkbar">
        <div class="row between"><span class="strong small" aria-live="polite">${n ? plural(n, 'selected', 'selected') : 'Tap rows to select'}</span>
          <span class="row"><button type="button" class="btn btn-sm btn-ghost" data-act="sel-all">Select all</button><button type="button" class="btn btn-sm" data-act="mode" data-mode="list">Done</button></span></div>
        <div class="row-wrap">
          ${access.canPublish ? html`<button type="button" class="btn btn-sm" data-act="bulk" data-status="live" ${n ? '' : 'disabled'}>Make live</button>` : ''}
          <button type="button" class="btn btn-sm" data-act="bulk" data-status="ready" ${n ? '' : 'disabled'}>Mark ready</button>
          ${access.canPublish ? html`<button type="button" class="btn btn-sm" data-act="bulk" data-status="hidden" ${n ? '' : 'disabled'}>Hide</button>` : ''}
          ${hasSold ? html`<button type="button" class="btn btn-sm" data-act="bulk-sold" ${n ? '' : 'disabled'}>Sold out</button>` : ''}
          <button type="button" class="btn btn-sm btn-danger" data-act="bulk-delete" ${n ? '' : 'disabled'}>${icon('trash', 16)} Delete</button>
        </div></div>`);
    } else if (state.mode === 'reorder') {
      setHtml($bar, html`<div class="card card-soft row between"><span class="small strong">Changing the order</span><button type="button" class="btn btn-sm btn-primary" data-act="mode" data-mode="list">Done</button></div>`);
    } else setHtml($bar, '');
  };

  const draw = () => { drawFilters(); drawBar(); drawList(); };
  draw();

  const find = (id) => list.find((e) => e.id === id);
  const canDelete = (e) => access.canPublish || e.status !== 'live';
  const recountLive = async () => { state.live = (await Promise.all(allowed.map((t) => store.entries(t)))).flat().filter((e) => e.status === 'live').length; };

  async function setStatus(ids, status) {
    let targets = ids.map(find).filter(Boolean);
    let skipped = 0;
    if (status === 'live') {
      const ok = targets.filter((e) => !validateEntry(type, e).length);
      skipped = targets.length - ok.length;
      targets = ok;
      const adding = targets.filter((e) => e.status !== 'live').length;
      if (state.live + adding > limit) return toast(`That would make ${state.live + adding} live entries and your plan allows ${limit}. Hide some first.`, { tone: 'bad' });
    }
    if (!targets.length) return toast(skipped ? 'The selected entries are missing required details. Open each one to see what to fill in.' : 'The selected entries already have that status.', { tone: skipped ? 'bad' : 'info' });
    const before = targets.map((e) => ({ id: e.id, status: e.status }));
    await store.bulk(typeKey, targets.map((e) => e.id), { status });
    await recountLive();
    state.sel.clear();
    draw();
    const msg = `${plural(targets.length, type.one)} set to ${STATUS_LABEL[status].toLowerCase()}${skipped ? `. ${skipped} skipped because ${skipped === 1 ? 'it needs' : 'they need'} fixing first` : ''}.`;
    toast(msg, { action: { label: 'Undo', run: async () => {
      for (const s of new Set(before.map((b) => b.status))) await store.bulk(typeKey, before.filter((b) => b.status === s).map((b) => b.id), { status: s });
      await recountLive(); draw();
    } } });
  }

  async function del(items) {
    const blocked = items.filter((e) => !canDelete(e));
    items = items.filter(canDelete);
    if (!items.length) return toast('Only the owner can delete live entries. Ask them, or hide it instead.', { tone: 'bad' });
    const one = items.length === 1;
    const ok = await confirmBox({
      title: one ? `Delete ${entryTitle(type, items[0])}?` : `Delete ${plural(items.length, type.one)}?`,
      body: `${access.can('history') ? 'You can bring it back from History for a while.' : 'This can’t be undone. Hide it instead if you might want it back.'}${blocked.length ? ` ${blocked.length} live ${blocked.length === 1 ? 'one stays' : 'ones stay'}: only the owner can delete those.` : ''}`,
      ok: 'Delete', danger: true,
    });
    if (!ok) return;
    if (one) await store.deleteEntry(typeKey, items[0]); else await store.bulkDelete(typeKey, items);
    state.sel.clear();
    await recountLive();
    draw();
    toast(one ? 'Deleted.' : `${plural(items.length, type.one)} deleted.`);
  }

  async function rowActions(e) {
    const actions = [];
    if (access.canPublish && e.status !== 'live') actions.push({ label: 'Make live', icon: 'rocket', sub: 'Goes on the site at the next publish', run: () => setStatus([e.id], 'live') });
    if (e.status !== 'ready' && e.status !== 'live') actions.push({ label: 'Mark ready', icon: 'check', sub: access.canPublish ? '' : 'Tells the owner it can go live', run: () => setStatus([e.id], 'ready') });
    if (access.canPublish && e.status === 'live') actions.push({ label: 'Hide from the site', icon: 'eyeOff', run: () => setStatus([e.id], 'hidden') });
    if (hasSold) actions.push({ label: e[hasSold] ? 'Back in stock' : 'Mark sold out', icon: 'tag', run: async () => { await store.saveEntry(typeKey, e.id, { [hasSold]: !e[hasSold] }, { ...e }); draw(); toast(e[hasSold] ? 'Marked sold out.' : 'Back in stock.'); } });
    actions.push({ label: 'Duplicate', icon: 'copyPlus', run: async () => { const id = await store.duplicate(typeKey, e); toast('Copy made as a draft.', { action: { label: 'Edit the copy', run: () => ctx.nav(`#/edit/${typeKey}/${id}`) } }); draw(); } });
    actions.push({ label: 'Move to top', icon: 'up', run: async () => { await store.reorder(typeKey, [e.id, ...list.filter((x) => x.id !== e.id).map((x) => x.id)]); draw(); toast('Moved to the top.'); } });
    if (canDelete(e)) actions.push({ label: 'Delete', icon: 'trash', danger: true, run: () => del([e]) });
    await sheet(entryTitle(type, e), actions);
  }

  const offs = [];
  const search = debounce(() => drawList(), 120);
  offs.push(on(page, 'input', '#q', (el) => { state.q = el.value; search(); }));
  offs.push(on(page, 'click', '[data-filter]', (b) => { state.filter = b.dataset.filter; drawFilters(); drawList(); }));
  offs.push(on(page, 'change', '[data-sel]', (el) => {
    el.checked ? state.sel.add(el.value) : state.sel.delete(el.value);
    el.closest('.li').classList.toggle('is-selected', el.checked);
    drawBar();
  }));

  let timer = null; let start = null; let fired = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  offs.push(on(page, 'pointerdown', '[data-list] .li[data-id]', (row, ev) => {
    if (state.mode !== 'list' || ev.button > 0 || ev.target.closest('button')) return;
    fired = false; start = [ev.clientX, ev.clientY];
    timer = setTimeout(() => { fired = true; navigator.vibrate?.(15); const e = find(row.dataset.id); if (e) rowActions(e); }, 500);
  }));
  offs.push(on(page, 'pointermove', '[data-list]', (_, ev) => { if (timer && start && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > 10) cancel(); }));
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => offs.push(on(page, t, '[data-list]', cancel)));
  offs.push(on(page, 'click', '[data-list] .li-link', (_, ev) => { if (fired) { ev.preventDefault(); fired = false; } }, true));
  offs.push(on(page, 'contextmenu', '[data-list] .li[data-id]', (row, ev) => { if (state.mode !== 'list') return; ev.preventDefault(); cancel(); const e = find(row.dataset.id); if (e) rowActions(e); }));

  let dragId = null;
  offs.push(on(page, 'dragstart', '[data-sortable] .li', (row, ev) => { dragId = row.dataset.id; row.classList.add('is-dragging'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', dragId); }));
  offs.push(on(page, 'dragover', '[data-sortable] .li', (row, ev) => { ev.preventDefault(); page.querySelectorAll('.li.is-over').forEach((x) => x !== row && x.classList.remove('is-over')); row.classList.add('is-over'); }));
  offs.push(on(page, 'dragend', '[data-sortable] .li', () => { dragId = null; page.querySelectorAll('.is-over, .is-dragging').forEach((x) => x.classList.remove('is-over', 'is-dragging')); }));
  offs.push(on(page, 'drop', '[data-sortable] .li', async (row, ev) => {
    ev.preventDefault();
    if (!dragId || dragId === row.dataset.id) return;
    const ids = list.map((e) => e.id).filter((id) => id !== dragId);
    ids.splice(ids.indexOf(row.dataset.id), 0, dragId);
    await store.reorder(typeKey, ids);
    drawList();
  }));

  ctx.act({
    clear: () => { state.q = ''; state.filter = 'all'; page.querySelector('#q').value = ''; draw(); },
    row: (b) => { const e = find(b.dataset.id); if (e) rowActions(e); },
    mode: (b) => { state.mode = b.dataset.mode; state.sel.clear(); draw(); },
    'sel-all': () => { const rows = visible(); const all = rows.every((e) => state.sel.has(e.id)); rows.forEach((e) => (all ? state.sel.delete(e.id) : state.sel.add(e.id))); drawBar(); drawList(); },
    bulk: (b) => setStatus([...state.sel], b.dataset.status),
    'bulk-sold': async () => { await store.bulk(typeKey, [...state.sel], { [hasSold]: true }); state.sel.clear(); draw(); toast('Marked sold out.'); },
    'bulk-delete': () => del([...state.sel].map(find).filter(Boolean)),
    move: async (b) => {
      const ids = list.map((e) => e.id);
      const i = ids.indexOf(b.dataset.id); const j = i + Number(b.dataset.dir);
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await store.reorder(typeKey, ids);
      drawList();
      page.querySelector(`[data-act="move"][data-id="${b.dataset.id}"][data-dir="${b.dataset.dir}"]`)?.focus();
    },
    more: () => sheet(type.label, [
      { label: 'Select several', icon: 'checkCircle', sub: 'Change or delete many at once', run: () => { state.mode = 'select'; draw(); } },
      { label: 'Change the order', icon: 'drag', sub: 'The order they appear on the site', run: () => { state.mode = 'reorder'; state.q = ''; page.querySelector('#q').value = ''; draw(); } },
      ...(access.can('csv') ? [
        { label: 'Download a CSV backup', icon: 'download', sub: 'Opens in Excel or Google Sheets', run: exportCsv },
        { label: 'Import from CSV', icon: 'upload', sub: 'Add or update many at once', run: importCsv },
      ] : []),
    ]),
  });

  function exportCsv() {
    if (!list.length) return toast('Nothing to download yet.');
    const csv = objectsToCsv(list.map((e) => toCsvRow(type, e)), ['id', 'status', ...Object.keys(type.fields)]);
    download(`${typeKey}-${dayKey(Date.now())}.csv`, `﻿${csv}`, 'text/csv');
    toast('CSV downloaded.');
  }

  async function importCsv() {
    const [file] = await pickFile({ accept: '.csv,text/csv' });
    if (!file) return;
    let rows;
    try { rows = csvToObjects(await file.text()); } catch { return toast('That file couldn’t be read as a CSV.', { tone: 'bad' }); }
    const parsed = rows.map((r) => ({ id: r.id || '', ...fromCsvRow(type, r) })).filter((r) => Object.keys(r).length > 1);
    if (!parsed.length) return toast(`No ${type.label.toLowerCase()} found. The first row should have the column names, like a downloaded backup.`, { tone: 'bad' });
    const updates = parsed.filter((r) => r.id && list.some((e) => e.id === r.id)).length;
    const creates = parsed.length - updates;
    const ok = await dialog(html`
      <h2 class="h2">Import ${plural(parsed.length, 'row')}?</h2>
      <ul class="stack-sm small">
        ${creates ? html`<li>${plural(creates, `new ${type.one}`)}, added as drafts</li>` : ''}
        ${updates ? html`<li>${plural(updates, `existing ${type.one}`)} updated (status stays the same)</li>` : ''}
      </ul>
      <p class="tiny muted">Photos in a CSV are only references. Add new photos in the editor.</p>
      <div class="dlg-foot"><button type="button" class="btn" data-done="false">Cancel</button><button type="button" class="btn btn-primary" data-done="true">Import</button></div>`, { label: 'Import CSV' });
    if (ok !== true) return;
    const r = await store.importRows(typeKey, parsed.map((p) => { const { id, ...rest } = p; return updates && id && list.some((e) => e.id === id) ? { id, ...rest } : rest; }));
    ctx.nav(`#/entries/${typeKey}?t=${Date.now()}`);
    toast(`Imported: ${r.created} new, ${r.updated} updated.`);
  }

  return () => { cancel(); offs.forEach((f) => f()); };
}

import { html, raw, setHtml, on, pickFile, bytes, pct, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox, dialog } from '../core/ui.js';
import { uploadPhotos, pickFocus } from '../core/photo-ui.js';
import { dateShort, plural } from '../core/format.js';
import { imageUrl } from '../../shared/cloudinary.js';

const FILTERS = [['all', 'All'], ['unused', 'Not used'], ['noalt', 'No description'], ['gif', 'GIFs']];

export default async function media(page, ctx) {
  const { store, kit } = ctx;
  ctx.top({ title: 'Media', actions: html`<button type="button" class="btn btn-primary btn-sm" data-act="upload">${icon('upload', 18)} Upload</button>` });

  const [items, lists, usage] = await Promise.all([
    store.media(),
    Promise.all(store.allowedTypes(true).map((t) => store.entries(t).catch(() => []))),
    store.mediaUsage().catch(() => null),
  ]);
  if (!ctx.alive) return;
  const used = new Set(lists.flat().flatMap((e) => e.imageIds || []));
  const state = { filter: ctx.query.get('f') || 'all', busy: [] };
  const isGif = (m) => /gif/i.test(m.format || '');
  const test = { all: () => true, unused: (m) => !used.has(m.publicId), noalt: (m) => !m.alt?.trim(), gif: isGif };

  const usageCard = () => {
    if (!usage) return '';
    const p = pct(usage.credits, usage.limit);
    return html`<section class="card" aria-labelledby="u-h">
      <div class="row between"><h2 class="h2" id="u-h">Photo storage and delivery</h2><span class="tiny muted">Last 30 days</span></div>
      <div class="usage"><div class="usage-head"><span>Free allowance used</span><span>${usage.credits} of ${usage.limit} credits</span></div>
        <div class="meter ${p >= 100 ? 'is-full' : p >= 80 ? 'is-warn' : ''}" role="img" aria-label="${p}% used"><i data-css="--w:${p}%"></i></div></div>
      <p class="tiny muted">${p >= 80 ? 'Getting close. Clearing out photos nothing uses helps, and so does keeping uploads under 500 KB.' : 'Plenty left. Photos are served in the lightest format each phone can show, which keeps this low.'}</p>
      ${p >= 80 ? ctx.careNudge('Want me to keep an eye on this?') : ''}
    </section>`;
  };

  setHtml(page, html`
    <div data-usage>${usageCard()}</div>
    <div class="row-wrap between">
      <div class="chips" role="group" aria-label="Filter photos" data-filters></div>
      <button type="button" class="btn btn-sm btn-ghost" data-act="clear-unused" hidden>${icon('trash', 16)} Clear out unused</button>
    </div>
    <div data-grid></div>`);

  const draw = () => {
    setHtml($('[data-filters]', page), html`${FILTERS.map(([k, label]) => html`<button type="button" class="chip" data-filter="${k}" aria-pressed="${state.filter === k}">${label} <span class="n">${items.filter(test[k]).length}</span></button>`)}`);
    const unused = items.filter(test.unused).length;
    const clear = $('[data-act="clear-unused"]', page);
    clear.hidden = !unused;
    setHtml(clear, html`${icon('trash', 16)} Clear out ${plural(unused, 'unused photo')}`);
    const rows = items.filter(test[state.filter] || test.all);
    if (!items.length && !state.busy.length) {
      return setHtml($('[data-grid]', page), html`<div class="card empty">${icon('image', 32)}<p class="h2">No photos yet</p><p class="small">Photos you add to entries show up here too.</p><button type="button" class="btn btn-primary" data-act="upload">${icon('upload', 18)} Upload photos</button></div>`);
    }
    setHtml($('[data-grid]', page), html`<div class="tiles">
      ${state.busy.map((b) => html`<div class="tile tile-busy"><span class="tiny">${b}</span></div>`)}
      ${rows.map((m) => html`<button type="button" class="tile" data-act="open" data-id="${m.id}" aria-label="${m.alt || 'Photo with no description'}">
        <img src="${imageUrl(kit.cloudinary.cloudName, m, { w: 240, h: 240 })}" alt="" loading="lazy" decoding="async">
        <span class="flags">${!m.alt?.trim() ? html`<span class="pill s-ready">No description</span>` : ''}${!used.has(m.publicId) ? html`<span class="pill plain">Not used</span>` : ''}${isGif(m) ? html`<span class="pill plain">GIF</span>` : ''}</span>
      </button>`)}
    </div>${!rows.length ? html`<div class="card empty"><p class="small">Nothing here. ${state.filter === 'noalt' ? 'Every photo has a description.' : ''}</p></div>` : ''}`);
  };
  draw();

  async function open(m) {
    const usedBy = await store.usedBy(m.publicId);
    if (!ctx.alive) return;
    const src = imageUrl(kit.cloudinary.cloudName, m, { w: 900, crop: 'limit' });
    let altEl;
    const result = await dialog(html`
      <img class="prep-img" src="${src}" alt="${m.alt || ''}">
      <div class="field"><label class="label" for="m-alt">Description</label>
        <input id="m-alt" class="input" value="${m.alt || ''}" maxlength="120" placeholder="What is in the photo?">
        <p class="help">Saved to every entry that uses this photo.</p></div>
      <dl class="kv">
        <dt>Size</dt><dd>${m.w}×${m.h}${m.bytes ? ` · ${bytes(m.bytes)}` : ''}${m.format ? ` · ${m.format.toUpperCase()}` : ''}</dd>
        <dt>Added</dt><dd>${dateShort(m.createdAt)}</dd>
        <dt>Used in</dt><dd>${usedBy.length ? html`${usedBy.map((u, i) => html`${i ? ', ' : ''}<a href="#/edit/${u.type}/${u.id}" data-done="">${u.title}</a>`)}` : 'Nothing yet'}</dd>
      </dl>
      <div class="dlg-foot">
        <button type="button" class="btn btn-danger" data-done="delete" ${usedBy.some((u) => u.status === 'live') ? raw('disabled title="A live entry uses it"') : ''}>${icon('trash', 16)} Delete</button>
        <button type="button" class="btn" data-done="focus">${icon('crop', 16)} Focus point</button>
        <button type="button" class="btn btn-primary" data-done="save">Save</button>
      </div>`, {
      label: 'Photo details',
      onMount(d) { altEl = d.querySelector('#m-alt'); altEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); d.querySelector('[data-done="save"]').click(); } }); },
      sheet: true,
    }).then((v) => ({ v, alt: altEl?.value }));
    const alt = (result.alt ?? '').trim();
    if (result.v === 'save' || (result.v === 'focus' && alt !== (m.alt || ''))) {
      if (alt !== (m.alt || '')) { await store.saveMedia(m, { alt }); toast(usedBy.length ? `Saved, and updated in ${plural(usedBy.length, 'entry', 'entries')}.` : 'Saved.'); ctx.refreshPending(); }
    }
    if (result.v === 'focus') {
      const focus = await pickFocus(kit, m, 0.8);
      if (focus) { await store.saveMedia(m, { focus }); toast('Focus point saved.'); ctx.refreshPending(); }
    }
    if (result.v === 'delete') {
      if (!(await confirmBox({ title: 'Delete this photo?', body: usedBy.length ? `It is removed from ${plural(usedBy.length, 'draft entry', 'draft entries')} too. This can’t be undone.` : 'It is removed from your photo storage for good.', ok: 'Delete', danger: true }))) return draw();
      await store.deleteMedia(m);
      for (const u of usedBy) {
        const e = await store.entry(u.type, u.id);
        const def = store.types[u.type];
        const changes = {};
        for (const [k, f] of Object.entries(def.fields)) if (f.type === 'images' && Array.isArray(e?.[k])) changes[k] = e[k].filter((img) => img.id !== m.publicId);
        if (Object.keys(changes).length) await store.saveEntry(u.type, u.id, changes, { ...e });
      }
      toast('Photo deleted.');
    }
    draw();
  }

  ctx.act({
    open: (b) => { const m = items.find((x) => x.id === b.dataset.id); if (m) open(m); },
    upload: async () => {
      const files = await pickFile({ accept: 'image/*', multiple: true });
      if (!files.length) return;
      state.busy = files.map(() => 'Waiting');
      draw();
      const { done, failed } = await uploadPhotos(store, files, { onState: (i, s) => { state.busy[i] = s; const el = page.querySelectorAll('.tile-busy .tiny')[i]; if (el) el.textContent = s; } });
      state.busy = [];
      if (!ctx.alive) return;
      const fresh = await store.media({ fresh: true });
      items.splice(0, items.length, ...fresh);
      state.filter = done.length ? 'noalt' : state.filter;
      draw();
      if (failed.length) toast(`${failed.length} didn't upload: ${failed[0].message}`, { tone: 'bad', ms: 9000 });
      else toast(`${plural(done.length, 'photo')} added. Add a description to each.`);
    },
    'clear-unused': async () => {
      const unused = items.filter(test.unused);
      if (!(await confirmBox({ title: `Delete ${plural(unused.length, 'unused photo')}?`, body: 'No entry uses them. They are removed from your photo storage for good, which frees up space.', ok: 'Delete them', danger: true }))) return;
      let n = 0;
      for (const m of unused) { try { await store.deleteMedia(m); n++; } catch {} }
      toast(`${plural(n, 'photo')} deleted.`);
      draw();
    },
  });
  const off = on(page, 'click', '[data-filter]', (b) => { state.filter = b.dataset.filter; draw(); });
  return off;
}

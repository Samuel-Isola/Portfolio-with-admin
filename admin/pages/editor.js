import { html, raw, setHtml, on, debounce, pickFile, $ } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox, sheet, askText } from '../core/ui.js';
import { fieldHtml, bindFields } from '../core/fields.js';
import { uploadPhotos, pickFocus } from '../core/photo-ui.js';
import { dateTime, plural, fmt } from '../core/format.js';
import { STATUS_LABEL, entryTitle, entrySubtitle, firstImage } from '../../shared/content.js';
import { validateEntry, checkField } from '../../shared/checks.js';
import { imageUrl } from '../../shared/cloudinary.js';
import { tierFor, TIER_LABEL } from '../../shared/plans.js';

const toLocalInput = (ms) => {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default async function editor(page, ctx) {
  const { store, access, kit } = ctx;
  const [typeKey, idParam] = ctx.params;
  const type = store.types[typeKey];
  if (!type) { ctx.nav('#/entries'); return; }
  if (!store.allowedTypes().includes(typeKey)) { ctx.nav(`#/entries/${typeKey}`); return; }

  let id = idParam && idParam !== 'new' ? idParam : null;
  const found = id ? await store.entry(typeKey, id) : {};
  if (!ctx.alive) return;
  if (id && !found) {
    setHtml(page, html`<div class="card empty">${icon('search', 28)}<p class="h2">This ${type.one} isn't here any more</p><p class="small">It may have been deleted.</p><a class="btn" href="#/entries/${typeKey}">Back to ${type.label.toLowerCase()}</a></div>`);
    return;
  }

  const prev = id ? structuredClone({ ...found }) : null;
  const draft = structuredClone({ ...found });
  draft.status ||= 'draft';
  const back = `#/entries/${typeKey}`;
  const fields = Object.entries(type.fields);
  const plainFields = Object.fromEntries(fields.filter(([, f]) => f.type !== 'images'));

  const top = () => ctx.top({
    title: id ? entryTitle(type, draft) : `New ${type.one}`,
    back,
    actions: html`<span class="tiny muted save-state" data-saved aria-live="polite"></span>
      <button type="button" class="icon-btn" data-act="more" aria-label="More options">${icon('more')}</button>`,
  });
  top();

  let pendingPatch = {};
  let chain = Promise.resolve();
  let lastError = '';
  const savedEl = () => document.querySelector('[data-saved]');
  const setSaved = (s) => {
    const el = savedEl(); if (!el) return;
    el.classList.toggle('err-text', s === 'error');
    el.textContent = { typing: '', saving: 'Saving…', saved: 'Saved', error: 'Not saved' }[s] ?? '';
    if (s === 'error') el.title = lastError;
  };
  async function doSave() {
    const patch = pendingPatch;
    pendingPatch = {};
    if (!Object.keys(patch).length) return;
    setSaved('saving');
    try {
      if (!id) {
        const data = { ...draft };
        delete data.id;
        id = await store.createEntry(typeKey, data);
        history.replaceState(null, '', `#/edit/${typeKey}/${id}`);
        top();
      } else {
        await store.saveEntry(typeKey, id, patch, prev);
      }
      setSaved('saved');
      ctx.refreshPending();
    } catch (e) {
      pendingPatch = { ...patch, ...pendingPatch };
      lastError = e.message;
      setSaved('error');
      toast(e.message || 'Couldn’t save. Check your connection.', { tone: 'bad', action: { label: 'Try again', run: () => flush() } });
    }
  }
  const flush = () => (chain = chain.then(doSave));
  const queue = debounce(flush, 1200);
  const change = (key, value, { now = false } = {}) => {
    draft[key] = value;
    pendingPatch[key] = value;
    setSaved('typing');
    if (now) { queue.cancel(); flush(); } else queue();
    refreshSide();
    if (key === type.title) top();
  };

  const onUnload = (e) => { if (Object.keys(pendingPatch).length) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);
  ctx.guard(async () => {
    queue.cancel();
    await flush();
    if (!Object.keys(pendingPatch).length) return true;
    const leave = await confirmBox({ title: 'Leave without saving?', body: `The last change didn't save: ${lastError || 'connection problem'}.`, ok: 'Leave', cancel: 'Stay' });
    if (!leave) history.replaceState(null, '', `#/edit/${typeKey}/${id || 'new'}`);
    return leave;
  });

  const errorsOnLoad = ['live', 'ready'].includes(draft.status) ? Object.fromEntries(validateEntry(type, draft).map((p) => [p.field, p.message])) : {};
  setHtml(page, html`
    <div class="editor">
      <form class="stack" data-form novalidate autocomplete="off">
        <div class="card stack">
          ${fields.map(([k, f]) => (f.type === 'images'
            ? html`<fieldset class="field"><div class="label-row"><legend class="label">${f.label}${f.min ? html` <span class="req">*</span>` : ''}</legend><span class="count" data-photo-count="${k}"></span></div>
                <p class="help">Add up to ${f.max}. Each one is shrunk on your phone before upload, so it loads fast on the site. Then describe it in a few words for Google and screen readers.</p>
                <div class="photo-strip" data-photos="${k}"></div></fieldset>`
            : fieldHtml(k, f, draft[k], { error: errorsOnLoad[k] })))}
        </div>
      </form>
      <aside class="stack side-panel">
        <section class="card" aria-labelledby="st-h" data-status-card></section>
        <section class="card" aria-labelledby="ck-h" data-checks></section>
        <section class="card" aria-labelledby="pv-h" data-preview></section>
      </aside>
    </div>`);

  const form = $('[data-form]', page);
  const offFields = bindFields(form, plainFields, { get: (k) => draft[k], set: (k, v) => change(k, v) });

  const uploading = {};
  const drawPhotos = (k) => {
    const f = type.fields[k];
    const imgs = draft[k] || [];
    const ups = uploading[k] || [];
    const ratio = `--ratio:${f.ratio || 1}`;
    setHtml($(`[data-photos="${k}"]`, page), html`
      ${imgs.map((img, i) => html`
        <div class="photo-item">
          <div class="ph" data-css="${ratio}">
            <img src="${imageUrl(kit.cloudinary.cloudName, img, { w: 300, h: Math.round(300 / (f.ratio || 1)) })}" alt="${img.alt || ''}" loading="lazy">
            <button type="button" class="icon-btn" data-act="photo" data-k="${k}" data-i="${i}" aria-label="Options for photo ${i + 1}">${icon('more', 16)}</button>
            ${i === 0 ? html`<span class="ph-tag">Cover</span>` : ''}
          </div>
          <label class="sr-only" for="alt-${k}-${i}">Describe photo ${i + 1}</label>
          <input id="alt-${k}-${i}" class="input input-sm" data-alt="${k}" data-i="${i}" value="${img.alt || ''}" placeholder="Describe it" maxlength="120" ${!img.alt?.trim() ? raw('aria-invalid="true"') : ''}>
        </div>`)}
      ${ups.map((u) => html`<div class="photo-item"><div class="ph ph-busy" data-css="${ratio}"><span class="tiny">${u.state}</span></div><span class="tiny muted clip">${u.name}</span></div>`)}
      ${imgs.length + ups.length < (f.max || 10) ? html`<button type="button" class="add-tile" data-act="add-photo" data-k="${k}" data-css="${ratio}">${icon('camera', 22)}<span>Add photo</span></button>` : ''}`);
    const c = $(`[data-photo-count="${k}"]`, page);
    if (c) c.textContent = `${imgs.length}/${f.max || 10}`;
  };
  fields.filter(([, f]) => f.type === 'images').forEach(([k]) => drawPhotos(k));

  const offAlt = on(form, 'input', '[data-alt]', (el) => {
    const k = el.dataset.alt; const i = Number(el.dataset.i);
    const imgs = (draft[k] || []).map((x) => ({ ...x }));
    imgs[i] = { ...imgs[i], alt: el.value };
    el.setAttribute('aria-invalid', String(!el.value.trim()));
    change(k, imgs);
  });

  async function addPhotos(k) {
    const f = type.fields[k];
    const room = (f.max || 10) - (draft[k] || []).length;
    let files = await pickFile({ accept: 'image/*', multiple: room > 1 });
    if (!files.length || !ctx.alive) return;
    if (files.length > room) { toast(`Only ${room} more fit, so the first ${room} were added.`); files = files.slice(0, room); }
    uploading[k] = files.map((fl) => ({ name: fl.name, state: 'Waiting' }));
    drawPhotos(k);
    const { done, failed } = await uploadPhotos(store, files, {
      onState: (i, s) => {
        if (!uploading[k]?.[i]) return;
        uploading[k][i].state = s;
        const el = $(`[data-photos="${k}"]`, page)?.querySelectorAll('.ph-busy .tiny')[i];
        if (el) el.textContent = s;
      },
    });
    delete uploading[k];
    if (!ctx.alive) return;
    if (done.length) change(k, [...(draft[k] || []), ...done], { now: true });
    drawPhotos(k);
    if (failed.length) {
      toast(failed.length === 1 ? `${failed[0].name}: ${failed[0].message}` : `${failed.length} photos didn't upload. ${failed[0].message}`, { tone: 'bad', ms: 9000 });
    } else if (done.length) {
      setTimeout(() => $(`[data-alt="${k}"][data-i="${(draft[k] || []).length - done.length}"]`, page)?.focus(), 50);
    }
  }

  async function photoMenu(k, i) {
    const f = type.fields[k];
    const imgs = draft[k] || [];
    const img = imgs[i];
    const move = (to) => { const a = imgs.map((x) => ({ ...x })); const [x] = a.splice(i, 1); a.splice(to, 0, x); change(k, a, { now: true }); drawPhotos(k); };
    await sheet(`Photo ${i + 1}`, [
      { label: 'Pick the focus point', icon: 'crop', sub: 'The part that always stays in view', run: async () => {
        const focus = await pickFocus(kit, img, f.ratio || 1);
        if (focus) { const a = imgs.map((x) => ({ ...x })); a[i] = { ...a[i], focus }; change(k, a, { now: true }); drawPhotos(k); }
      } },
      { label: 'Write the description', icon: 'tag', run: async () => {
        const alt = await askText({ title: 'Describe this photo', label: 'Description', value: img.alt || '', help: 'Say what is in it, like "Pink pinstripe dress on a mannequin".', required: false });
        if (alt != null) { const a = imgs.map((x) => ({ ...x })); a[i] = { ...a[i], alt }; change(k, a, { now: true }); drawPhotos(k); }
      } },
      ...(i > 0 ? [{ label: 'Make it the cover', icon: 'up', sub: 'Shows first in lists and on the site', run: () => move(0) }] : []),
      ...(i > 0 ? [{ label: 'Move left', icon: 'back', run: () => move(i - 1) }] : []),
      ...(i < imgs.length - 1 ? [{ label: 'Move right', icon: 'next', run: () => move(i + 1) }] : []),
      { label: 'Remove from this entry', icon: 'trash', danger: true, sub: access.can('media') ? 'It stays in Media' : '', run: () => {
        const removed = imgs[i];
        change(k, imgs.filter((_, j) => j !== i), { now: true });
        drawPhotos(k);
        toast('Photo removed.', { action: { label: 'Undo', run: () => { const a = [...(draft[k] || [])]; a.splice(i, 0, removed); change(k, a, { now: true }); drawPhotos(k); } } });
      } },
    ]);
  }

  function refreshSide() {
    const probs = validateEntry(type, draft);
    const canSchedule = access.can('schedule');

    const editorLocked = !access.canPublish && ['live', 'hidden'].includes(draft.status);
    const opts = access.canPublish ? ['draft', 'ready', 'live', 'hidden'] : ['draft', 'ready'];
    const scheduled = draft.goLiveAt && draft.goLiveAt > Date.now() && draft.status !== 'live';
    setHtml($('[data-status-card]', page), html`
      <h2 class="h2" id="st-h">Status</h2>
      ${editorLocked
        ? html`<p class="small"><span class="pill s-${draft.status}">${STATUS_LABEL[draft.status]}</span></p><p class="tiny muted">Only the owner can change this. Your edits go on the site at the next publish.</p>`
        : html`<div class="field"><label class="sr-only" for="status">Status</label>
            <select id="status" class="input" data-status>${opts.map((s) => html`<option value="${s}" ${draft.status === s ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`)}</select>
            <p class="help">${{ draft: 'Only you and your team can see it.', ready: access.canPublish ? 'Checked and waiting. Make it live when you want it on the site.' : 'Tells the owner it can go live.', live: 'On the site after the next publish.', hidden: 'Kept here, off the site.' }[draft.status]}</p></div>`}
      ${draft.status !== 'live' && !editorLocked ? html`<div class="field">
        <div class="label-row"><label class="label" for="golive">Go live on a date</label>${canSchedule ? '' : html`<a class="tag t-${tierFor('schedule')}" href="#/plan">${icon('lock', 11)} ${TIER_LABEL[tierFor('schedule')]}</a>`}</div>
        ${canSchedule
          ? html`<input id="golive" class="input" type="datetime-local" data-golive value="${toLocalInput(draft.goLiveAt)}">
             <p class="help">${scheduled ? `Goes live ${dateTime(draft.goLiveAt)} and the site publishes on its own.` : 'Set a date and time. It goes live then, even while you sleep.'}${scheduled && probs.length ? ' Fix the checks below first, or it will wait.' : ''}</p>
             ${scheduled ? html`<button type="button" class="linkish tiny" data-act="unschedule">Clear the date</button>` : ''}`
          : html`<p class="help">Plan a drop and it goes live on its own. Comes with ${TIER_LABEL[tierFor('schedule')]}.</p>`}
      </div>` : ''}
      ${draft.updatedAt ? html`<p class="tiny muted">Last saved ${dateTime(draft.updatedAt)}${draft.updatedByName ? ` by ${draft.updatedByName}` : ''}.</p>` : ''}`);

    const rows = fields.filter(([, f]) => f.required || f.min || f.max || ['url', 'email', 'phone'].includes(f.type))
      .map(([k, f]) => ({ k, f, msg: checkField(f, draft[k]) }))
      .filter((r) => r.msg || r.f.required || r.f.min);
    setHtml($('[data-checks]', page), html`
      <div class="row between"><h2 class="h2" id="ck-h">Ready to go live?</h2>${probs.length ? html`<span class="tag">${probs.length} to fix</span>` : html`<span class="pill s-live">Yes</span>`}</div>
      <ul class="stack-sm" role="list">${rows.map((r) => html`<li class="check ${r.msg ? 'no' : 'ok'}">${icon(r.msg ? 'x' : 'check', 16)}<span>${r.msg || ({ images: `${plural((draft[r.k] || []).length, 'photo')}, all described`, tags: `${r.f.label} picked` }[r.f.type] || `${r.f.label} added`)}</span></li>`)}</ul>`);

    const cover = firstImage(type, draft);
    const ratio = type.fields[type.image]?.ratio || 1;
    const soldKey = fields.find(([, f]) => f.type === 'toggle' && /sold/i.test(f.label))?.[0];
    setHtml($('[data-preview]', page), html`
      <h2 class="h2" id="pv-h">On the site</h2>
      <div class="site-card">
        <div class="site-card-img" data-css="--ratio:${ratio}">${cover ? html`<img src="${imageUrl(kit.cloudinary.cloudName, cover, { w: 480, h: Math.round(480 / ratio) })}" alt="">` : icon('image', 28)}
          ${soldKey && draft[soldKey] ? html`<span class="ph-tag ph-sold">Sold out</span>` : ''}</div>
        <p class="strong">${entryTitle(type, draft)}</p>
        <p class="tiny muted">${entrySubtitle(type, draft, fmt())}</p>
      </div>`);
  }
  refreshSide();

  async function setStatus(status) {
    const sel = $('[data-status]', page);
    if (status === 'live') {
      const probs = validateEntry(type, draft);
      if (probs.length) {
        if (sel) sel.value = draft.status;
        return toast(`Fix ${probs.length === 1 ? 'this' : 'these'} first: ${probs.map((p) => p.message.toLowerCase()).join(', ')}.`, { tone: 'bad', ms: 7000 });
      }
      if (prev?.status !== 'live') {
        const lists = await Promise.all(store.allowedTypes().map((t) => store.entries(t)));
        const live = lists.flat().filter((e) => e.status === 'live').length;
        if (live >= store.plan.limits.liveEntries) {
          if (sel) sel.value = draft.status;
          return toast(`Your plan allows ${store.plan.limits.liveEntries} live entries and they're all in use. Hide one first.`, { tone: 'bad', ms: 7000 });
        }
      }
    }
    change('status', status, { now: true });
    if (status === 'live' && draft.goLiveAt) change('goLiveAt', null, { now: true });
    if (status === 'live') toast('Set to live. Publish to put it on the site.');
  }

  const offSide = [
    on(page, 'change', '[data-status]', (el) => setStatus(el.value)),
    on(page, 'change', '[data-golive]', (el) => {
      const ms = el.value ? new Date(el.value).getTime() : null;
      if (ms && ms < Date.now()) { toast('Pick a time in the future.', { tone: 'bad' }); el.value = toLocalInput(draft.goLiveAt); return; }
      change('goLiveAt', ms, { now: true });
      if (ms && draft.status !== 'ready') change('status', 'ready', { now: true });
      refreshSide();
    }),
  ];

  ctx.act({
    'add-photo': (b) => addPhotos(b.dataset.k),
    photo: (b) => photoMenu(b.dataset.k, Number(b.dataset.i)),
    unschedule: () => { change('goLiveAt', null, { now: true }); },
    more: () => sheet(entryTitle(type, draft), [
      ...(id ? [{ label: 'Duplicate', icon: 'copyPlus', sub: 'Makes a draft copy', run: async () => { await flush(); const nid = await store.duplicate(typeKey, { id, ...draft }); ctx.nav(`#/edit/${typeKey}/${nid}`); toast('You are now editing the copy. It is saved as a draft.'); } }] : []),
      ...(id && (access.canPublish || draft.status !== 'live') ? [{ label: 'Delete', icon: 'trash', danger: true, run: async () => {
        const ok = await confirmBox({ title: `Delete ${entryTitle(type, draft)}?`, body: access.can('history') ? 'You can bring it back from History for a while.' : 'This can’t be undone. Hide it instead if you might want it back.', ok: 'Delete', danger: true });
        if (!ok) return;
        queue.cancel(); pendingPatch = {};
        await store.deleteEntry(typeKey, { id, ...draft });
        ctx.nav(back);
        toast(`${entryTitle(type, draft)} deleted.`);
      } }] : []),
    ]),
  });

  if (!id) setTimeout(() => form.querySelector('input, textarea')?.focus(), 50);

  return () => {
    window.removeEventListener('beforeunload', onUnload);
    offFields(); offAlt(); offSide.forEach((f) => f());
  };
}

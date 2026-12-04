import { html, setHtml, debounce } from './dom.js';
import { toast } from './ui.js';
import { icon } from './icons.js';
import { fieldHtml, bindFields, setImageCloud } from './fields.js';
import { uploadPhotos } from './photo-ui.js';
import { sectionFields, getPath } from '../../shared/content.js';
import { validateSections } from '../../shared/checks.js';

function setPath(obj, path, v) {
  const parts = path.split('.');
  let o = obj;
  parts.slice(0, -1).forEach((p) => { o = o[p] = o[p] && typeof o[p] === 'object' ? o[p] : {}; });
  o[parts[parts.length - 1]] = v;
}

export function sectionForm(page, ctx, opts) {
  const {
    def, doc = {}, save, title, intro = '',
    readOnly = () => false, note = () => '', hidden = () => false,
    below = {}, live = {}, top = '', bottom = '', onChange = () => {},
  } = opts;
  const { store } = ctx;
  setImageCloud(store.kit.cloudinary.cloudName);
  const fields = {};
  for (const { path, field } of sectionFields(def)) fields[path] = field;
  const values = Object.fromEntries(Object.keys(fields).map((p) => [p, getPath(doc, p)]));
  const touched = new Set();
  const current = () => { const d = {}; for (const [p, v] of Object.entries(values)) if (v !== undefined) setPath(d, p, v); return d; };

  ctx.top({ title, actions: html`<span class="tiny muted save-state" data-saved aria-live="polite"></span>` });

  const sectionHtml = (sKey, s) => {
    const ro = readOnly(sKey, s);
    const wrap = (p, f) => html`<div data-wrap="${p}" ${hidden(p, values) ? 'hidden' : ''}>${fieldHtml(p, f, values[p], { disabled: ro })}<p class="err-text" data-err="${p}" hidden></p>${below[p] ? below[p](values) : ''}</div>`;
    const body = html`${note(sKey, s)}
      ${Object.entries(s.fields).map(([fKey, f]) => wrap(`${sKey}.${fKey}`, f))}
      ${below[sKey] ? below[sKey](values) : ''}`;
    if (s.fold) {
      return html`<details class="card page-seo" data-fold="${sKey}">
        <summary><span class="fold-head"><span class="h2" id="s-${sKey}">${s.label}</span><span class="tiny muted" data-live="fold-${sKey}"></span></span>${icon('down', 18)}</summary>
        <div class="stack">${body}</div>
      </details>`;
    }
    return html`<section class="card stack" aria-labelledby="s-${sKey}">
      <h2 class="h2" id="s-${sKey}">${s.label}</h2>
      ${body}
    </section>`;
  };

  setHtml(page, html`
    ${intro ? html`<p class="small muted">${intro}</p>` : ''}
    ${top}
    <form class="stack narrow" novalidate autocomplete="off" data-form>
      ${Object.entries(def.sections).map(([sKey, s]) => sectionHtml(sKey, s))}
    </form>
    ${bottom}`);

  const form = page.querySelector('[data-form]');
  const redrawLive = () => {
    for (const el of page.querySelectorAll('[data-live]')) if (live[el.dataset.live]) setHtml(el, live[el.dataset.live](values));
    for (const el of page.querySelectorAll('[data-wrap]')) el.hidden = hidden(el.dataset.wrap, values);
  };
  const showErrors = () => {
    const problems = validateSections(def, current());
    const bySection = new Set([...touched].map((p) => p.split('.')[0]));
    for (const el of page.querySelectorAll('[data-err]')) {
      const p = el.dataset.err;
      const f = fields[p];
      const hit = problems.find((x) => x.path === p);
      const show = hit && (touched.has(p) || (f.needs && bySection.has(p.split('.')[0])));
      el.textContent = show ? hit.message : '';
      el.hidden = !show;
    }
  };

  let patch = {};
  let chain = Promise.resolve();
  const saved = (t, bad) => { const el = document.querySelector('[data-saved]'); if (el) { el.textContent = t; el.classList.toggle('err-text', !!bad); } };
  const doSave = async () => {
    const p = patch; patch = {};
    if (!Object.keys(p).length) return;
    saved('Saving…');
    try { await save(p); saved('Saved'); }
    catch (e) { patch = { ...p, ...patch }; saved('Not saved', true); toast(e.message, { tone: 'bad', action: { label: 'Try again', run: () => flush() } }); }
  };
  const flush = () => (chain = chain.then(doSave));
  const queue = debounce(flush, 1000);

  const upload = async (file, f, say) => {
    const { done, failed } = await uploadPhotos(store, [file], {
      prep: { ratio: f.ratio || null, maxSide: f.size || 1600, targetBytes: 300 * 1024 },
      library: false,
      onState: (_, t) => say(t),
    });
    if (failed.length) throw new Error(failed[0].message);
    say('');
    return done[0];
  };

  const off = bindFields(form, fields, {
    get: (p) => values[p],
    set: (p, v) => {
      values[p] = v; patch[p] = v; touched.add(p);
      saved(''); queue();
      showErrors(); redrawLive(); onChange(p, v, values);
    },
    upload,
  });
  redrawLive();
  ctx.guard(async () => { queue.cancel(); await flush(); return true; });
  return { values, refresh: redrawLive, cleanup: () => off() };
}

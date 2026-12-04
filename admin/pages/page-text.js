import { html, raw, setHtml, debounce } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { fieldHtml, bindFields } from '../core/fields.js';
import { sectionFields, getPath } from '../../shared/content.js';

export default async function pageText(page, ctx) {
  const { store, kit } = ctx;
  const keys = Object.keys(store.pageDefs);
  const key = keys.includes(ctx.params[0]) ? ctx.params[0] : keys[0];
  const def = store.pageDefs[key];
  const doc = await store.page(key);
  if (!ctx.alive) return;
  const live = doc._live;

  ctx.top({ title: 'Page text', actions: html`<span class="tiny muted save-state" data-saved aria-live="polite"></span>` });

  const fields = {};
  for (const { path, field } of sectionFields(def)) fields[path] = field;
  const values = Object.fromEntries(Object.keys(fields).map((p) => [p, getPath(doc, p)]));

  setHtml(page, html`
    ${keys.length > 1 ? html`<nav class="chips" aria-label="Pages">${keys.map((k) => html`<a class="chip" href="#/pages/${k}" ${k === key ? raw('aria-current="page"') : ''}>${store.pageDefs[k].label}</a>`)}</nav>` : ''}
    <p class="small muted">${live ? 'Lines marked "Live now" show what visitors see until you publish.' : 'Changes go on the site the next time you publish.'} Character limits keep the text fitting on a phone.</p>
    <form class="stack narrow" novalidate autocomplete="off" data-form>
      ${Object.entries(def.sections).map(([sKey, s]) => html`
        <section class="card stack" aria-labelledby="s-${sKey}">
          <h2 class="h2" id="s-${sKey}">${s.label}</h2>
          ${Object.entries(s.fields).map(([fKey, f]) => fieldHtml(`${sKey}.${fKey}`, f, values[`${sKey}.${fKey}`], { live: live ? getPath(live, `${sKey}.${fKey}`) : undefined}))}
        </section>`)}
    </form>`);

  let patch = {};
  let chain = Promise.resolve();
  const saved = (t, bad) => { const el = document.querySelector('[data-saved]'); if (el) { el.textContent = t; el.classList.toggle('err-text', !!bad); } };
  const doSave = async () => {
    const p = patch; patch = {};
    if (!Object.keys(p).length) return;
    saved('Saving…');
    try { await store.savePage(key, p); saved('Saved'); }
    catch (e) { patch = { ...p, ...patch }; saved('Not saved', true); toast(e.message, { tone: 'bad', action: { label: 'Try again', run: () => flush() } }); }
  };
  const flush = () => (chain = chain.then(doSave));
  const queue = debounce(flush, 1000);
  const off = bindFields(page.querySelector('[data-form]'), fields, {
    get: (p) => values[p],
    set: (p, v) => { values[p] = v; patch[p] = v; saved(''); queue(); },
  });
  ctx.guard(async () => { queue.cancel(); await flush(); return true; });
  if (!Object.keys(fields).length) setHtml(page, html`<div class="card empty">${icon('file', 28)}<p>No text set up for this page.</p></div>`);
  return () => { off(); };
}

import { html, raw, setHtml, on } from './dom.js';
import { icon } from './icons.js';
import { toDateInput, fromDateInput, moneySymbol } from './format.js';
import { isEmpty, optionLabel } from '../../shared/content.js';
import { contactHref } from '../../shared/contact.js';
import { checkKeyword, KEYWORD_MAX } from '../../shared/seo.js';
import { imageUrl } from '../../shared/cloudinary.js';
import { COMMON_CURRENCIES, LOCALES, allCurrencies, allTimezones, currencyName, currencySymbol, localeName, offsetLabel } from '../../shared/locale.js';

const TEXTY = ['text', 'textarea'];
const fid = (key, prefix = '') => `f-${prefix}${key.replace(/[^\w-]/g, '-')}`;
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

function liveLine(f, live, v) {
  if (live === undefined || same(live, v)) return '';
  const shown = isEmpty(live) ? '(empty)' : f.type === 'list' ? `${live.length} item${live.length === 1 ? '' : 's'}` : f.type === 'toggle' ? (live ? 'On' : 'Off') : f.type === 'select' ? String(optionLabel(f.options, live)) : String(live);
  return html`<p class="live-val"><span class="strong">Live now:</span> ${shown}</p>`;
}

function counter(id, f, v) {
  if (!f.max || !TEXTY.includes(f.type)) return '';
  const n = String(v || '').length;
  return html`<span class="count ${n > f.max ? 'is-over' : ''}" data-count="${id}" data-max="${f.max}">${n}/${f.max}</span>`;
}

const opt = (value, label, v) => html`<option value="${value}" ${value === v ? 'selected' : ''}>${label}</option>`;

function currencyOptions(v) {
  const rest = allCurrencies().filter((c) => !COMMON_CURRENCIES.includes(c));
  const label = (c) => `${c} · ${currencyName(c)} (${currencySymbol(c)})`;
  return html`<optgroup label="Most used">${COMMON_CURRENCIES.map((c) => opt(c, label(c), v))}</optgroup><optgroup label="All currencies">${rest.map((c) => opt(c, label(c), v))}</optgroup>`;
}

function zoneOptions(v) {
  const zones = allTimezones();
  if (v && !zones.includes(v)) zones.unshift(v);
  const groups = new Map();
  for (const z of zones) {
    const g = z.includes('/') ? z.split('/')[0] : 'Other';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(z);
  }
  const now = Date.now();
  return html`${[...groups].map(([g, list]) => html`<optgroup label="${g}">${list.map((z) => opt(z, `${z.replace(/_/g, ' ')} (${offsetLabel(z, now)})`, v))}</optgroup>`)}`;
}

function localeOptions(v) {
  const list = v && !LOCALES.includes(v) ? [v, ...LOCALES] : LOCALES;
  return html`${list.map((t) => opt(t, `${localeName(t)} · ${t}`, v))}`;
}

function kwChips(key, list, dis) {
  return html`${list.map((k, i) => html`<span class="chip kw-chip">${k}${dis ? '' : html`<button type="button" data-kw-del="${key}" data-i="${i}" aria-label="Remove ${k}">${icon('x', 14)}</button>`}</span>`)}`;
}

function imgPreview(f, v, cloudName) {
  const wide = (f.ratio || 1) > 1.2;
  const cls = `img-prev${wide ? ' is-wide' : ''}`;
  if (!v) return html`<span class="${cls}" data-css="--ratio:${f.ratio || 1}">${icon('image', 22)}</span>`;
  const w = wide ? 400 : 160;
  return html`<img class="${cls}" data-css="--ratio:${f.ratio || 1}" src="${imageUrl(cloudName, v, { w, h: Math.round(w / (f.ratio || 1)) })}" alt="">`;
}

let imgCloud = '';
export const setImageCloud = (name) => { imgCloud = name || ''; };

export function fieldHtml(key, f, v, { live, prefix = '', disabled = false, currency, error } = {}) {
  const id = fid(key, prefix);
  const helpId = f.help ? `${id}-help` : '';
  const dis = disabled ? 'disabled' : '';
  const desc = helpId ? raw(`aria-describedby="${helpId}"`) : '';
  const label = html`<div class="label-row"><label class="label" for="${id}">${f.label}${f.required ? html` <span class="req" title="Needed before it can go live">*</span>` : ''}</label>${counter(id, f, v)}</div>`;
  const help = f.help ? html`<p class="help" id="${helpId}">${f.help}</p>` : '';
  const err = error ? html`<p class="err-text">${error}</p>` : '';
  const after = html`${help}${err}${liveLine(f, live, v)}`;
  const inv = error ? 'aria-invalid="true"' : '';

  switch (f.type) {
    case 'text': case 'url': case 'email':
      return html`<div class="field">${label}<input id="${id}" class="input" name="${key}" type="${f.type === 'text' ? 'text' : f.type}" value="${v ?? ''}" placeholder="${f.placeholder || ''}" ${raw(inv)} ${raw(dis)} ${desc} ${f.type !== 'text' ? raw('autocapitalize="off" spellcheck="false"') : ''}>${after}</div>`;
    case 'textarea':
      return html`<div class="field">${label}<textarea id="${id}" class="input" name="${key}" rows="${f.max > 200 ? 5 : 3}" placeholder="${f.placeholder || ''}" ${raw(inv)} ${raw(dis)} ${desc}>${v ?? ''}</textarea>${after}</div>`;
    case 'money':
      return html`<div class="field">${label}<div class="input-group"><span class="pre" aria-hidden="true">${currency || moneySymbol()}</span><input id="${id}" class="input" name="${key}" inputmode="numeric" value="${v ?? ''}" placeholder="0" ${raw(inv)} ${raw(dis)} ${desc}></div>${after}</div>`;
    case 'number':
      return html`<div class="field">${label}<input id="${id}" class="input" name="${key}" type="number" inputmode="decimal" value="${v ?? ''}" ${raw(dis)} ${desc}>${after}</div>`;
    case 'date':
      return html`<div class="field">${label}<input id="${id}" class="input" name="${key}" type="date" value="${toDateInput(v)}" ${raw(dis)} ${desc}>${after}</div>`;
    case 'phone':
      return html`<div class="field">${label}<div class="input-group"><input id="${id}" class="input" name="${key}" type="tel" inputmode="tel" value="${v ?? ''}" placeholder="2348012345678" ${raw(inv)} ${raw(dis)} ${desc}>${f.test ? html`<button type="button" class="btn" data-wa-test="${key}" ${raw(dis)}>${icon('chat', 16)} Test in WhatsApp</button>` : ''}</div>${after}</div>`;
    case 'select':
      return html`<div class="field">${label}<select id="${id}" class="input" name="${key}" ${raw(dis)} ${desc}><option value="">Choose one</option>${f.options.map((o) => (o && typeof o === 'object' ? opt(o.value, o.label, v) : opt(o, o, v)))}</select>${after}</div>`;
    case 'currency':
      return html`<div class="field">${label}<select id="${id}" class="input" name="${key}" ${raw(dis)} ${desc}>${v ? '' : html`<option value="">Choose a currency</option>`}${currencyOptions(v)}</select>${after}</div>`;
    case 'timezone':
      return html`<div class="field">${label}<select id="${id}" class="input" name="${key}" ${raw(dis)} ${desc}>${v ? '' : html`<option value="">Choose a time zone</option>`}${zoneOptions(v)}</select>${after}</div>`;
    case 'locale':
      return html`<div class="field">${label}<select id="${id}" class="input" name="${key}" ${raw(dis)} ${desc}>${v ? '' : html`<option value="">Choose a language</option>`}${localeOptions(v)}</select>${after}</div>`;
    case 'color':
      return html`<div class="field">${label}<div class="row"><input id="${id}" class="color-in" name="${key}" type="color" value="${v || '#888888'}" ${raw(dis)} ${desc}><code class="small" data-color-code="${id}">${v || 'No colour chosen'}</code></div>${after}</div>`;
    case 'toggle':
      return html`<div class="field"><label class="switch"><input type="checkbox" role="switch" name="${key}" ${v ? 'checked' : ''} ${raw(dis)}><span class="switch-ui"></span><span class="switch-text"><span class="strong small">${f.label}</span>${f.help ? html`<span class="help">${f.help}</span>` : ''}</span></label>${liveLine(f, live, v)}</div>`;
    case 'tags': {
      const sel = Array.isArray(v) ? v : [];
      return html`<fieldset class="field"><legend class="label">${f.label}${f.required ? html` <span class="req">*</span>` : ''}</legend><div class="chips-wrap">${f.options.map((o) => html`<button type="button" class="chip" data-tag-for="${key}" data-tag="${o}" aria-pressed="${sel.includes(o)}" ${raw(dis)}>${o}</button>`)}<button type="button" class="chip" data-tag-all="${key}" ${raw(dis)}>All</button></div>${after}</fieldset>`;
    }
    case 'keywords': {
      const list = Array.isArray(v) ? v : [];
      return html`<fieldset class="field"><div class="label-row"><legend class="label">${f.label}</legend><span class="count kw-count" data-kw-count="${key}">${list.length}/${KEYWORD_MAX}</span></div>
        <div class="chips-wrap" data-kw-list="${key}">${kwChips(key, list, disabled)}</div>
        ${disabled ? '' : html`<div class="input-group"><input id="${id}" class="input" type="text" data-kw-in="${key}" placeholder="Type a keyword" autocapitalize="off" enterkeyhint="done" ${desc}><button type="button" class="btn" data-kw-add="${key}">${icon('plus', 16)} Add</button></div>`}
        <p class="err-text" data-kw-msg="${key}" role="status"></p>${help}</fieldset>`;
    }
    case 'image':
      return html`<div class="field"><span class="label" id="${id}-l">${f.label}</span>
        <div class="img-field" data-img="${key}">${imgPreview(f, v, imgCloud)}
          <span class="row">
            <label class="btn ${disabled ? 'is-disabled' : ''}">${icon('upload', 16)} ${v ? 'Replace' : 'Upload'}<input type="file" accept="image/*" data-img-in="${key}" aria-labelledby="${id}-l" ${raw(dis)}></label>
            ${v && !disabled ? html`<button type="button" class="btn btn-ghost" data-img-del="${key}">${icon('trash', 16)} Remove</button>` : ''}
          </span>
          <span class="tiny muted" data-img-state="${key}" role="status"></span>
        </div>${help}</div>`;
    case 'list':
      return html`<fieldset class="field"><legend class="label">${f.label}</legend><div class="stack-sm" data-list="${key}">${listItems(key, f, v || [], prefix)}</div>${after}</fieldset>`;
    default:
      return '';
  }
}

function listItems(key, f, arr, prefix) {
  const subs = Object.entries(f.fields);
  return html`${arr.map((item, i) => html`
    <div class="card card-dash">
      <div class="row between"><span class="eyebrow">${f.one || 'Item'} ${i + 1}</span>
        <span class="row">
          <button type="button" class="icon-btn" data-list-move="${key}" data-i="${i}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
          <button type="button" class="icon-btn" data-list-move="${key}" data-i="${i}" data-dir="1" aria-label="Move down" ${i === arr.length - 1 ? 'disabled' : ''}>${icon('down', 18)}</button>
          <button type="button" class="icon-btn btn-danger" data-list-del="${key}" data-i="${i}" aria-label="Remove ${f.one || 'item'} ${i + 1}">${icon('trash', 18)}</button>
        </span>
      </div>
      ${subs.map(([sk, sf]) => fieldHtml(`${key}::${i}::${sk}`, sf, item?.[sk], { prefix }))}
    </div>`)}
    ${!f.max || arr.length < f.max ? html`<button type="button" class="btn" data-list-add="${key}">${icon('plus', 18)} Add ${f.one || 'item'}</button>` : html`<p class="help">That's the most this list takes (${f.max}).</p>`}`;
}

function parse(el, f) {
  if (!f) return el.value;
  switch (f.type) {
    case 'toggle': return el.checked;
    case 'money': case 'number': { const s = el.value.replace(/[^\d.]/g, ''); return s === '' ? null : Number(s); }
    case 'date': return fromDateInput(el.value);
    case 'phone': return el.value.replace(/[^\d]/g, '');
    default: return el.value;
  }
}

export function bindFields(root, fields, { get, set, prefix = '', upload }) {
  const off = [];
  const subDef = (name) => {
    if (fields[name]) return [name, fields[name], null];
    const [key, i, sub] = name.split('::');
    return fields[key] ? [key, fields[key], { i: Number(i), sub, f: fields[key].fields[sub] }] : [];
  };
  const onValue = (el) => {
    const [key, f, part] = subDef(el.name);
    if (!f) return;
    if (part) {
      const arr = (get(key) || []).map((x) => ({ ...x }));
      arr[part.i] = { ...arr[part.i], [part.sub]: parse(el, part.f) };
      set(key, arr);
    } else set(key, parse(el, f));
    const code = root.querySelector(`[data-color-code="${el.id}"]`);
    if (code) code.textContent = el.value;
    const c = root.querySelector(`[data-count="${el.id}"]`);
    if (c) { const n = el.value.length; c.textContent = `${n}/${c.dataset.max}`; c.classList.toggle('is-over', n > Number(c.dataset.max)); }
  };
  off.push(on(root, 'input', 'input[name], textarea[name]', onValue));
  off.push(on(root, 'change', 'select[name], input[type="checkbox"][name], input[type="date"][name], input[type="color"][name]', onValue));

  const tagsOf = (key) => fields[key].options.filter((o) => root.querySelector(`[data-tag-for="${key}"][data-tag="${CSS.escape(o)}"]`)?.getAttribute('aria-pressed') === 'true');
  off.push(on(root, 'click', '[data-tag]', (b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    set(b.dataset.tagFor, tagsOf(b.dataset.tagFor));
  }));
  off.push(on(root, 'click', '[data-tag-all]', (b) => {
    const key = b.dataset.tagAll;
    const btns = root.querySelectorAll(`[data-tag-for="${key}"]`);
    const all = Array.from(btns).every((x) => x.getAttribute('aria-pressed') === 'true');
    btns.forEach((x) => x.setAttribute('aria-pressed', String(!all)));
    set(key, tagsOf(key));
  }));

  const redrawList = (key, arr) => {
    set(key, arr);
    setHtml(root.querySelector(`[data-list="${key}"]`), listItems(key, fields[key], arr, prefix));
  };
  off.push(on(root, 'click', '[data-list-add]', (b) => { const k = b.dataset.listAdd; redrawList(k, [...(get(k) || []), {}]); }));
  off.push(on(root, 'click', '[data-list-del]', (b) => { const k = b.dataset.listDel; const a = [...(get(k) || [])]; a.splice(Number(b.dataset.i), 1); redrawList(k, a); }));
  off.push(on(root, 'click', '[data-list-move]', (b) => {
    const k = b.dataset.listMove; const i = Number(b.dataset.i); const j = i + Number(b.dataset.dir);
    const a = [...(get(k) || [])]; if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; redrawList(k, a);
  }));
  off.push(on(root, 'click', '[data-wa-test]', (b) => {
    const num = get(b.dataset.waTest);
    if (!num) return;
    window.open(contactHref('whatsapp', { whatsapp: num }, { text: 'Testing the WhatsApp button on my website.' }), '_blank', 'noopener');
  }));
  const kwDraw = (key, list) => {
    setHtml(root.querySelector(`[data-kw-list="${key}"]`), kwChips(key, list, false));
    const c = root.querySelector(`[data-kw-count="${key}"]`);
    if (c) c.textContent = `${list.length}/${KEYWORD_MAX}`;
  };
  const kwAdd = (key) => {
    const input = root.querySelector(`[data-kw-in="${key}"]`);
    const msg = root.querySelector(`[data-kw-msg="${key}"]`);
    const list = [...(get(key) || [])];
    const parts = input.value.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    let problem = '';
    const rejected = [];
    for (const part of parts.length ? parts : ['']) {
      const r = checkKeyword(list, part);
      if (r.message) { problem = problem || r.message; rejected.push(part); } else list.push(r.value);
    }
    input.value = rejected.join(', ');
    msg.textContent = problem;
    if (list.length !== (get(key) || []).length) { set(key, list); kwDraw(key, list); }
  };
  off.push(on(root, 'click', '[data-kw-add]', (b) => kwAdd(b.dataset.kwAdd)));
  off.push(on(root, 'keydown', '[data-kw-in]', (el, ev) => {
    if (ev.key === 'Enter' || ev.key === ',') { ev.preventDefault(); kwAdd(el.dataset.kwIn); }
  }));
  off.push(on(root, 'click', '[data-kw-del]', (b) => {
    const key = b.dataset.kwDel;
    const list = [...(get(key) || [])];
    list.splice(Number(b.dataset.i), 1);
    set(key, list);
    kwDraw(key, list);
    const msg = root.querySelector(`[data-kw-msg="${key}"]`);
    if (msg) msg.textContent = '';
  }));

  const imgDraw = (key, v) => {
    const box = root.querySelector(`[data-img="${key}"]`);
    if (!box) return;
    const wrap = document.createElement('div');
    setHtml(wrap, fieldHtml(key, fields[key], v, { prefix }));
    box.replaceWith(wrap.querySelector(`[data-img="${key}"]`));
  };
  off.push(on(root, 'change', '[data-img-in]', async (el) => {
    const key = el.dataset.imgIn;
    const file = el.files?.[0];
    if (!file || !upload) return;
    const state = root.querySelector(`[data-img-state="${key}"]`);
    try {
      const img = await upload(file, fields[key], (t) => { if (state) state.textContent = t; });
      if (img) { set(key, img); imgDraw(key, img); }
    } catch (e) {
      if (state) { state.textContent = e.message || 'Upload failed'; state.classList.add('err-text'); }
    }
  }));
  off.push(on(root, 'click', '[data-img-del]', (b) => { set(b.dataset.imgDel, null); imgDraw(b.dataset.imgDel, null); }));
  return () => off.forEach((f) => f());
}

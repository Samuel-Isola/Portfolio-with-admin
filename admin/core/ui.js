import { html, setHtml, $ } from './dom.js';
import { icon } from './icons.js';

let toastBox;
export function toast(message, { tone = 'info', action, ms = 4000 } = {}) {
  if (!toastBox) {
    toastBox = document.createElement('div');
    toastBox.className = 'toasts';
    toastBox.setAttribute('role', 'status');
    toastBox.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastBox);
  }
  const el = document.createElement('div');
  el.className = `toast ${tone === 'bad' ? 'bad' : ''}`;
  setHtml(el, html`<span>${message}</span>${action ? html`<button type="button">${action.label}</button>` : ''}`);
  const close = () => el.remove();
  if (action) el.querySelector('button').addEventListener('click', () => { close(); action.run(); });
  toastBox.appendChild(el);
  while (toastBox.children.length > 2) toastBox.firstElementChild.remove();
  setTimeout(close, action ? Math.max(ms, 6000) : ms);
  return close;
}

export function dialog(body, { sheet = false, onMount, label = 'Dialog' } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = `dlg${sheet ? ' sheet' : ''}`;
    d.setAttribute('aria-label', label);
    setHtml(d, html`<div class="dlg-body">${body}</div>`);
    document.body.appendChild(d);
    let result;
    const done = (v) => { result = v; d.close(); };
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    d.addEventListener('click', (e) => {
      if (e.target === d) done(undefined);
      const b = e.target.closest('[data-done]');
      if (b) done(b.dataset.done === 'true' ? true : b.dataset.done === 'false' ? false : b.dataset.done);
    });
    d.showModal();
    onMount?.(d, done);
  });
}

export function confirmBox({ title, body = '', ok = 'OK', cancel = 'Cancel', danger = false }) {
  return dialog(html`
    <h2 class="h2">${title}</h2>
    ${body ? html`<p class="muted small">${body}</p>` : ''}
    <div class="dlg-foot">
      <button type="button" class="btn" data-done="false">${cancel}</button>
      <button type="button" class="btn btn-primary ${danger ? 'btn-danger' : ''}" data-done="true">${ok}</button>
    </div>`, { label: title }).then((v) => v === true);
}

export function askText({ title, label, value = '', placeholder = '', ok = 'Save', help = '', multiline = false, required = true, type = 'text' }) {
  return dialog(html`
    <form class="stack" method="dialog">
      <h2 class="h2">${title}</h2>
      <div class="field">
        <label class="label" for="ask-in">${label}</label>
        ${multiline
          ? html`<textarea id="ask-in" class="input" placeholder="${placeholder}" ${required ? 'required' : ''}>${value}</textarea>`
          : html`<input id="ask-in" class="input" type="${type}" value="${value}" placeholder="${placeholder}" ${required ? 'required' : ''}>`}
        ${help ? html`<p class="help">${help}</p>` : ''}
      </div>
      <div class="dlg-foot">
        <button type="button" class="btn" data-done="__cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${ok}</button>
      </div>
    </form>`, {
    label: title,
    onMount(d, done) {
      const input = $('#ask-in', d);
      input.focus();
      d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); done(input.value.trim()); });
    },
  }).then((v) => (typeof v === 'string' && v !== '__cancel' && (v || !required) ? v : null));
}

export function sheet(title, actions) {
  return dialog(html`
    <h2 class="h2">${title}</h2>
    <div class="sheet-actions">
      ${actions.map((a, i) => html`<button type="button" class="li ${a.danger ? 'btn-danger' : ''}" data-done="${i}">${a.icon ? icon(a.icon) : ''}<span class="li-main"><span class="li-title">${a.label}</span>${a.sub ? html`<span class="li-sub">${a.sub}</span>` : ''}</span></button>`)}
    </div>
    <button type="button" class="btn" data-done="">Cancel</button>`, { sheet: true, label: title }).then((v) => {
    const a = actions[Number(v)];
    if (v !== '' && v != null && a) a.run();
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}


import { html, setHtml, $, on } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { cachedBrand } from '../data/store.js';
import { resolveSettings, resolveMaker } from '../../shared/settings.js';
import { bestContact } from '../../shared/contact.js';

const initials = (s) => String(s).split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

function frame(kit, inner) {
  const saved = cachedBrand();
  const name = saved?.name || resolveSettings({}, kit).name;
  const maker = saved?.maker || resolveMaker({}, kit);
  const help = bestContact(maker, { text: `Hi ${maker.name}, I need help signing in to the ${name} admin.`, subject: `Signing in to the ${name} admin` });
  return html`<main class="auth"><div class="auth-box">
    <div class="auth-head"><span class="mono">${initials(name)}</span><div><h1 class="h1">${name}</h1><p class="small muted">Website admin</p></div></div>
    ${inner}
    ${help ? html`<p class="tiny muted center">Can't sign in? <a href="${help.href}" target="_blank" rel="noopener">${help.label}</a></p>` : ''}
  </div></main>`;
}

function pwField(id, label, autocomplete) {
  return html`<div class="field"><label class="label" for="${id}">${label}</label>
    <div class="pw-wrap"><input id="${id}" class="input" type="password" autocomplete="${autocomplete}" required minlength="8">
    <button type="button" class="btn btn-ghost btn-sm" data-show="${id}" aria-pressed="false">Show</button></div></div>`;
}

function wireShow(root) {
  return on(root, 'click', '[data-show]', (b) => {
    const input = $(`#${b.dataset.show}`, root);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', String(show));
  });
}

const errBox = (msg) => html`<div class="notice notice-bad" role="alert">${icon('alert', 18)}<span>${msg}</span></div>`;

function freshBox(root) {
  const box = document.createElement('div');
  root.replaceChildren(box);
  return box;
}

export function renderSignIn(host, { backend, kit, demo, done }) {
  const root = freshBox(host);
  let role = 'owner';
  const tier = demo ? backend.demo.tier : '';

  const demoPart = demo ? html`
    <div class="card card-soft">
      <p class="small"><strong>Demo.</strong> Sample data, kept in this browser. Pick who to sign in as and which plan to try.</p>
      <div class="stack-sm"><span class="eyebrow">Sign in as</span>
        <div class="chips-wrap" data-roles>
          <button type="button" class="chip" data-role="owner" aria-pressed="true">Owner</button>
          <button type="button" class="chip" data-role="editor" aria-pressed="false">Editor</button>
          <button type="button" class="chip" data-role="super" aria-pressed="false">You (site maker)</button>
        </div></div>
      <div class="stack-sm"><span class="eyebrow">Plan</span>
        <div class="seg" data-tiers>${['starter', 'growth', 'pro'].map((t) => html`<button type="button" data-tier="${t}" aria-pressed="${t === tier}">${t[0].toUpperCase() + t.slice(1)}</button>`)}</div></div>
    </div>` : '';

  const show = (view) => {
    if (view === 'forgot') {
      setHtml(root, frame(kit, html`
        <form class="card stack" data-form="forgot" novalidate>
          <div><h2 class="h2">Reset your password</h2><p class="small muted">We'll email you a link to choose a new one.</p></div>
          <div data-err></div>
          <div class="field"><label class="label" for="email">Email</label><input id="email" class="input" type="email" autocomplete="email" required></div>
          <button type="submit" class="btn btn-primary btn-block">Send the link</button>
          <button type="button" class="btn btn-ghost" data-go="signin">Back to sign in</button>
        </form>`));
      return $('#email', root).focus();
    }
    setHtml(root, frame(kit, html`
      ${demoPart}
      <form class="card stack" data-form="signin" novalidate>
        <div data-err></div>
        <div class="field"><label class="label" for="email">Email</label><input id="email" class="input" type="email" autocomplete="username" required value="${demo ? 'owner@example.com' : ''}"></div>
        ${pwField('pw', 'Password', 'current-password')}
        <button type="submit" class="btn btn-primary btn-block">Sign in</button>
        <button type="button" class="btn btn-ghost" data-go="forgot">Forgot password?</button>
      </form>`));
    if (demo) $('#pw', root).value = 'demo-password';
    $(demo ? '[type="submit"]' : '#email', root).focus();
  };

  const busy = (form, on) => { const b = form.querySelector('[type="submit"]'); b.disabled = on; b.setAttribute('aria-busy', String(on)); };

  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) return show(go.dataset.go);
    const r = e.target.closest('[data-role]');
    if (r) {
      role = r.dataset.role;
      root.querySelectorAll('[data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b === r)));
      $('#email', root).value = { owner: 'owner@example.com', editor: 'tola@example.com', super: 'samuel@example.com' }[role];
    }
    const t = e.target.closest('[data-tier]');
    if (t) {
      backend.demo.setTier(t.dataset.tier);
      root.querySelectorAll('[data-tier]').forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
    }
  });
  wireShow(root);

  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const err = $('[data-err]', form);
    setHtml(err, '');
    const email = $('#email', form).value.trim();
    if (!email) return setHtml(err, errBox('Type your email address.'));
    busy(form, true);
    try {
      if (form.dataset.form === 'forgot') {
        await backend.auth.sendReset(email);
        setHtml(form, html`<div class="stack"><div class="notice notice-ok">${icon('checkCircle', 18)}<span>If ${email} has an admin login, a reset link is on its way. Check spam too.</span></div><button type="button" class="btn" data-go="signin">Back to sign in</button></div>`);
        return;
      }
      const pw = $('#pw', form).value;
      if (!pw) { busy(form, false); return setHtml(err, errBox('Type your password.')); }
      const session = await backend.auth.signIn(email, pw, role);
      host.replaceChildren();
      await done(session);
    } catch (ex) {
      busy(form, false);
      setHtml(err, errBox(ex.message || "We couldn't sign you in. Check your email and password, then try again."));
    }
  });

  show('signin');
}

export async function renderReset(host, { backend, kit, code, done }) {
  const root = freshBox(host);
  setHtml(root, frame(kit, html`<div class="card"><div class="sk sk-row"></div></div>`));
  let email;
  try { email = await backend.auth.checkReset(code); }
  catch {
    setHtml(root, frame(kit, html`<div class="card stack"><h2 class="h2">This link has expired</h2><p class="small muted">Links work once and for a limited time. Ask for a new one from the sign-in page, or ask the site owner to resend your invite.</p><a class="btn btn-primary" href="./">Go to sign in</a></div>`));
    return;
  }
  setHtml(root, frame(kit, html`
    <form class="card stack" novalidate>
      <div><h2 class="h2">Choose a password</h2><p class="small muted">For ${email}. At least 8 characters.</p></div>
      <div data-err></div>
      ${pwField('pw', 'New password', 'new-password')}
      <button type="submit" class="btn btn-primary btn-block">Save and sign in</button>
    </form>`));
  wireShow(root);
  $('#pw', root).focus();
  root.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const pw = $('#pw', form).value;
    const err = $('[data-err]', form);
    if (pw.length < 8) return setHtml(err, errBox('Use at least 8 characters.'));
    form.querySelector('[type="submit"]').disabled = true;
    try {
      await backend.auth.confirmReset(code, pw);
      const session = await backend.auth.signIn(email, pw);
      host.replaceChildren();
      await done(session);
    } catch (ex) {
      form.querySelector('[type="submit"]').disabled = false;
      setHtml(err, errBox(ex.message || "Your new password wasn't saved. Try again, or ask for a new link."));
    }
  });
}

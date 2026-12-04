import kit from '../shared/site.config.js';
import { html, setHtml, $, $$, debounce } from './core/dom.js';
import { icon } from './core/icons.js';
import { toast, confirmBox } from './core/ui.js';
import { bestContact } from '../shared/contact.js';
import { PAGES, GROUPS, TABS, pageById } from './core/registry.js';
import { createAccess, lockedView } from './core/access.js';
import { createStore } from './data/store.js';
import { applyWallPhoto, getLook } from './core/prefs.js';
import { plural } from './core/format.js';
import { tierFor, TIER_LABEL } from '../shared/plans.js';

const root = document.getElementById('root');
const params = new URLSearchParams(location.search);
const demo = kit.demo || params.has('demo') || !kit.firebase.projectId;

let backend, store, access;
let current = { cleanup: null, handlers: {}, token: 0 };
const pub = { building: null, failed: null, pending: null };

boot().catch(showFatal);

async function boot() {
  if (getLook().wall === 'photo') applyWallPhoto();
  backend = demo
    ? (await import('./data/demo.js')).createDemoBackend(kit)
    : (await import('./data/live.js')).createLiveBackend(kit);

  if (params.get('mode') === 'resetPassword' && params.get('oobCode')) {
    const { renderReset } = await import('./pages/signin.js');
    return renderReset(root, { backend, kit, demo, code: params.get('oobCode'), done: startApp });
  }
  let session = null;
  try { session = await backend.auth.restore(); }
  catch (e) { return showFatal(e); }
  if (!session) return showSignIn();
  await startApp(session);
}

async function showSignIn() {
  const { renderSignIn } = await import('./pages/signin.js');
  renderSignIn(root, { backend, kit, demo, done: startApp });
}

async function startApp(session) {
  if (location.search.includes('oobCode')) history.replaceState(null, '', location.pathname + (demo && params.has('demo') ? '?demo' : '') + location.hash);
  try { localStorage.setItem('kit:notrack', '1'); } catch {}
  store = createStore(backend, kit);
  await store.start(session);
  access = createAccess(store);
  document.title = `Admin · ${store.settings.name}`;
  renderShell();
  store.on((what) => {
    if (what === 'change') refreshPending();
    if (what === 'plan') { renderNav(); route(); }
    if (what === 'inbox') refreshBadge();
    if (what === 'settings') refreshBrand();
  });
  window.addEventListener('hashchange', route);
  await route();
  refreshPending.flush();
  resumePublish();
  refreshBadge();
}

function showFatal(e) {
  console.error(e);
  setHtml(root, html`<div class="auth"><div class="auth-box card">
    <h1 class="h2">The admin couldn't start</h1>
    <p class="small muted">${e?.message || 'Check your internet connection, then try again.'}</p>
    <button type="button" class="btn btn-primary" data-reload>Try again</button>
  </div></div>`);
  root.querySelector('[data-reload]').addEventListener('click', () => location.reload());
}

function renderShell() {
  const name = store.settings.name;
  setHtml(root, html`
    <div class="app">
      <aside class="side" aria-label="Admin menu">
        <div class="brand"><span class="mono">${initials(name)}</span><div><div class="brand-name" data-brand-name>${name}</div><a class="tiny" href="${store.settings.url}" target="_blank" rel="noopener" data-site-link>View site</a></div></div>
        <nav class="nav-groups stack-sm" aria-label="Pages"></nav>
        <div class="side-foot">
          <span class="tiny muted" data-who></span>
          <button type="button" class="nav-link linkless" data-act="signout">${icon('logout', 18)} Sign out</button>
        </div>
      </aside>
      <div class="main">
        <header class="top">
          <a class="icon-btn" data-back hidden aria-label="Back">${icon('back')}</a>
          <span class="brand-m hide-d" data-brand><span class="mono" data-brand-mono>${initials(name)}</span></span>
          <h1 class="top-title" data-title>Dashboard</h1>
          <div class="top-actions" data-actions></div>
        </header>
        <div class="pubbar" hidden role="region" aria-label="Publish"></div>
        <div class="view" id="view"></div>
      </div>
      <nav class="tabs" aria-label="Main">${TABS.map((t) => html`<a class="tab" href="#/${t.id}" data-tab="${t.id}">${icon(t.icon, 22)}<span>${t.title}</span>${t.id === 'inbox' ? html`<span class="badge" data-badge hidden></span>` : ''}</a>`)}</nav>
    </div>`);
  renderNav();
  document.addEventListener('click', onAct);
}

function refreshBrand() {
  const name = store.settings.name;
  $$('[data-brand-name]').forEach((e) => { e.textContent = name; });
  $$('.brand .mono, [data-brand-mono]').forEach((e) => { e.textContent = initials(name); });
  const a = $('[data-site-link]');
  if (a) a.href = store.settings.url;
}

const initials = (s) => String(s).split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

function renderNav() {
  const groups = GROUPS.map(([g, label]) => {
    const items = PAGES.filter((p) => p.group === g && !p.hidden && access.status(p) !== 'hidden');
    if (!items.length) return '';
    return html`<div class="nav-group">${label ? html`<span class="nav-head">${label}</span>` : ''}${items.map(navLink)}</div>`;
  });
  setHtml($('.nav-groups'), html`${groups}`);
  const who = access.viewAs ? `Previewing as ${access.viewAs}` : `${store.user.name} · ${roleLabel()}`;
  $('[data-who]').textContent = who;
  refreshBadge();
}

const roleLabel = () => ({ super: 'you (super admin)', owner: 'owner', editor: 'editor' }[access.role] || access.role);

function navLink(p) {
  const locked = access.status(p) === 'locked';
  const tier = locked ? tierFor(p.feature) : '';
  return html`<a class="nav-link ${locked ? 'is-locked' : ''}" href="#/${p.id}" data-nav="${p.id}">${icon(p.icon, 18)}<span>${p.title}</span>${
    locked ? html`<span class="end tag t-${tier}">${icon('lock', 11)} ${TIER_LABEL[tier]}</span>`
      : p.id === 'inbox' ? html`<span class="end badge" data-badge hidden></span>` : ''}</a>`;
}

async function refreshBadge() {
  if (!store?.user || !access.can('inbox')) return $$('[data-badge]').forEach((b) => { b.hidden = true; });
  const n = await store.newCount().catch(() => 0);
  $$('[data-badge]').forEach((b) => { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; });
}

const shellActs = {
  signout: async () => { await store.signOut(); location.hash = ''; location.reload(); },
  publish: () => startPublish(),
  'pub-dismiss': () => { pub.failed = null; renderPub(); },
  'stop-preview': () => {
    access.setViewAs('');
    renderNav();
    renderPub();
    if (location.hash === '#/super') route(); else location.hash = '#/super';
  },
};

function onAct(e) {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = current.handlers[el.dataset.act] || shellActs[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  Promise.resolve(fn(el, e)).catch((err) => { console.error(err); toast(err.message || "That didn't save. Check your internet connection and try again.", { tone: 'bad' }); });
}

function parseHash() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { id: parts[0] || 'dashboard', params: parts.slice(1), query: new URLSearchParams(qs || '') };
}

async function route() {
  const r = parseHash();
  const def = pageById(r.id) || pageById('dashboard');
  if (current.guard && !(await current.guard())) return;
  try { await current.cleanup?.(); } catch (e) { console.error(e); }
  const token = ++current.token;
  current = { cleanup: null, handlers: {}, token, guard: null };

  const view = $('#view');
  const page = document.createElement('div');
  page.className = 'page';
  view.replaceChildren(page);
  window.scrollTo(0, 0);

  const ctx = makeCtx(def, r, page, token);
  ctx.top({ title: def.title });
  markNav(def);

  if (demo) page.appendChild(demoNotice());
  if (store.paused) page.appendChild(el(html`<div class="notice notice-warn">${icon('alert', 18)}<span><strong>Updates are paused.</strong> ${store.plan.maintenance.message || `${store.maker.name} is working on the site. You can look around, but changes won't save until they finish.`}</span></div>`));
  if (access.viewAs) page.appendChild(el(html`<div class="notice notice-info">${icon('eye', 18)}<span>You're previewing the admin as the ${access.viewAs}. <button type="button" class="linkish" data-act="stop-preview">Stop previewing</button></span></div>`));

  const status = access.status(def);
  if (status === 'hidden') {
    page.appendChild(el(html`<div class="card empty">${icon('lock', 28)}<p class="h2">${(def.roles || []).every((r) => r === 'super') ? 'Only your site maker can open this page' : 'Only the site owner can open this page'}</p><a class="btn" href="#/dashboard">Back to the dashboard</a></div>`));
    return;
  }
  if (status === 'locked') {
    const holder = document.createElement('div');
    setHtml(holder, lockedView(ctx, def.feature));
    page.appendChild(holder);
    return;
  }
  const body = document.createElement('div');
  body.className = 'stack';
  setHtml(body, html`<div class="sk sk-card"></div><div class="sk sk-row"></div><div class="sk sk-row"></div>`);
  page.appendChild(body);
  try {
    const mod = await def.load();
    if (token !== current.token) return;
    body.replaceChildren();
    body.className = 'stack';
    const cleanup = await mod.default(body, ctx);
    if (token === current.token && typeof cleanup === 'function') current.cleanup = cleanup;
  } catch (e) {
    console.error(e);
    if (token !== current.token) return;
    setHtml(body, html`<div class="card card-bad"><p class="h2">This page didn't load</p><p class="small">${e.message || 'Check your internet connection, then try again.'}</p><button type="button" class="btn" data-act="retry">Try again</button></div>`);
    current.handlers.retry = () => route();
  }
}

const el = (tpl) => { const d = document.createElement('div'); setHtml(d, tpl); return d.firstElementChild; };

function demoNotice() {
  const n = el(html`<div class="notice notice-info">${icon('sparkle', 18)}<span class="grow"><strong>Demo:</strong> sample data, kept in this browser only. Nothing goes online.</span><button type="button" class="linkish" data-act="demo-reset">Reset</button></div>`);
  shellActs['demo-reset'] = async () => {
    if (!(await confirmBox({ title: 'Reset the demo?', body: 'Puts the sample data back the way it started.', ok: 'Reset' }))) return;
    backend.demo.reset();
    location.hash = '';
    location.reload();
  };
  return n;
}

function markNav(def) {
  const id = def.parent || def.id;
  $$('[data-nav]').forEach((a) => (a.dataset.nav === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const tab = TABS.some((t) => t.id === id) ? id : 'menu';
  $$('[data-tab]').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
}

function makeCtx(def, r, page, token) {
  const ctx = {
    def, page, store, access, kit, demo,
    params: r.params, query: r.query,
    get alive() { return token === current.token; },
    nav: (hash) => { location.hash = hash; },
    top({ title, back, actions } = {}) {
      if (!ctx.alive) return;
      $('[data-title]').textContent = title ?? def.title;
      document.title = `${title ?? def.title} · ${store.settings.name}`;
      const b = $('[data-back]');
      b.hidden = !back;
      if (back) b.href = back;
      $('[data-brand]').hidden = !!back || def.id !== 'dashboard';
      setHtml($('[data-actions]'), actions || '');
    },
    act(map) { if (ctx.alive) Object.assign(current.handlers, map); },
    guard(fn) { if (ctx.alive) current.guard = fn; },
    refreshNav: renderNav,
    refreshPending: () => refreshPending.flush(),
    careNudge: (text) => careNudge(text),
    get pub() { return pub; },
    publish: () => startPublish(),
  };
  return ctx;
}

function careNudge(text = `Rather have ${store.maker.name} do this for you?`) {
  if (!access?.isOwner || store.plan.care || store.site.care?.never) return '';
  const c = bestContact(store.maker, { text: `Hi ${store.maker.name}, I'd like to ask about site management for ${store.settings.name}.`, subject: `Site management for ${store.settings.name}` });
  if (!c) return '';
  return html`<p class="tiny muted">${text} <a href="${c.href}" target="_blank" rel="noopener">${c.label}</a></p>`;
}

const refreshPending = debounce(async () => {
  if (!store?.user) return;
  try { pub.pending = await store.pending(); } catch (e) { console.error(e); }
  renderPub();
}, 1200);

function renderPub() {
  const bar = $('.pubbar');
  if (!bar) return;
  const app = $('.app');
  const n = pub.pending?.count || 0;
  bar.className = 'pubbar';
  let tpl = '';
  if (pub.building) {
    bar.classList.add('is-building');
    tpl = html`<span class="dot"></span><span class="msg">Publishing your changes<small>Usually about a minute. You can keep working.</small></span>`;
  } else if (pub.failed) {
    bar.classList.add('is-failed');
    const k = pub.failed.errors?.length || 1;
    tpl = html`<span class="dot"></span><span class="msg">Publish stopped: ${plural(k, 'problem')} to fix<small><a href="#/dashboard">See what to fix</a></small></span><button type="button" class="btn btn-sm" data-act="pub-dismiss" aria-label="Hide this message">OK</button>`;
  } else if (n > 0) {
    tpl = access.canPublish
      ? html`<span class="dot"></span><span class="msg">${plural(n, 'change')} not live yet</span><button type="button" class="btn btn-sm" data-act="publish">${icon('rocket', 16)} Publish</button>`
      : html`<span class="dot"></span><span class="msg">${plural(n, 'change')} waiting<small>The owner publishes them to the site.</small></span>`;
  }
  bar.hidden = !tpl;
  app.classList.toggle('pub-on', !!tpl);
  setHtml(bar, tpl);
  store.emit('pub');
}

async function startPublish() {
  if (pub.building) return;
  pub.failed = null;
  try {
    const id = await store.publish();
    pub.building = id;
    renderPub();
    watchPublish(id);
  } catch (e) {
    toast(e.message, { tone: 'bad' });
  }
}

async function watchPublish(id) {
  const started = Date.now();
  while (Date.now() - started < 15 * 60000) {
    await new Promise((r) => setTimeout(r, 4000));
    const p = await store.publishStatus(id).catch(() => null);
    if (!p || p.status === 'building') continue;
    pub.building = null;
    if (p.status === 'live') {
      toast('Your site is updated.', { action: { label: 'View site', run: () => window.open(store.settings.url, '_blank', 'noopener') } });
      await store.log('publish', { title: `Published ${p.entries ? plural(p.entries, 'live entry', 'live entries') : 'the site'}` }).catch(() => {});
    } else {
      pub.failed = p;
      toast('Publish stopped. Nothing changed on your site.', { tone: 'bad' });
    }
    store.clearCache();
    store.emit('published');
    refreshPending.flush();
    return;
  }
  pub.building = null;
  renderPub();
}

async function resumePublish() {
  const [last] = await store.recentPublishes(10).catch(() => []);
  if (!last) return;
  if (last.status === 'building' && Date.now() - last.startedAt < 15 * 60000) { pub.building = last.id; renderPub(); watchPublish(last.id); }
  else if (last.status === 'failed' && Date.now() - last.startedAt < 3 * 86400000) { pub.failed = last; renderPub(); }
}

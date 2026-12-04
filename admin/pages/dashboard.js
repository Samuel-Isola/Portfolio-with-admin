import { html, setHtml, pct } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { makerLink } from '../core/contact-ui.js';
import { ago, greeting, dateShort, dayKey, num, plural, siteZone } from '../core/format.js';
import { entryLine } from '../core/entry-ui.js';
import { validateEntry, validateSections } from '../../shared/checks.js';
import { entryTitle } from '../../shared/content.js';

const DAY = 86400000;
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);

const SETTINGS_HREF = { site: '#/site', settings: '#/settings', seo: '#/seo' };
const errorHref = (er) => (er.type && er.id ? `#/edit/${er.type}/${er.id}` : er.page ? `#/pages/${er.page}` : er.settings ? SETTINGS_HREF[er.settings] || '#/site' : '');

export default async function dashboard(page, ctx) {
  const { store, access, kit } = ctx;
  const tz = siteZone();
  const typeKeys = store.allowedTypes();
  const first = typeKeys[0];

  const [lists, pagesDocs, publishes, monthCount, insights] = await Promise.all([
    Promise.all(typeKeys.map((t) => store.entries(t))),
    Promise.all(Object.keys(store.pageDefs).map((k) => store.page(k))),
    store.recentPublishes(10).catch(() => []),
    store.publishCount().catch(() => 0),
    access.can('insights') ? store.insights(dayKey(Date.now() - 13 * DAY, tz)).catch(() => []) : null,
  ]);
  if (!ctx.alive) return;

  const all = typeKeys.flatMap((t, i) => lists[i].map((e) => ({ t, e })));
  const live = all.filter((x) => x.e.status === 'live').length;
  const limits = store.plan.limits;

  const todos = [];
  for (const { t, e } of all) {
    if (!['live', 'ready'].includes(e.status)) continue;
    const probs = validateEntry(store.types[t], e);
    if (!probs.length) continue;
    const msg = probs[0].message;
    const more = probs.length > 1 ? ` (+${probs.length - 1} more)` : '';
    todos.push({ href: `#/edit/${t}/${e.id}`, text: `${entryTitle(store.types[t], e)}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}${more}`, soft: e.status !== 'live', sub: e.status === 'live' ? 'Live. This stops the next publish.' : 'Marked ready. Fix it before it goes live.' });
  }
  Object.keys(store.pageDefs).forEach((k, i) => {
    const probs = validateSections(store.pageDefs[k], pagesDocs[i]);
    if (probs.length) todos.push({ href: `#/pages/${k}`, text: `${store.pageDefs[k].label} page: ${probs[0].message.charAt(0).toLowerCase()}${probs[0].message.slice(1)}`, sub: 'Page text' });
  });
  if (access.isOwner) {
    const probs = validateSections(store.siteDef, store.site);
    if (probs.length) todos.push({ href: '#/site', text: `Site info: ${probs[0].message.charAt(0).toLowerCase()}${probs[0].message.slice(1)}`, sub: 'Site info' });
    const sp = validateSections(store.settingsDef, { site: { name: store.settings.name, url: store.settings.url }, region: store.settings });
    if (sp.length) todos.push({ href: '#/settings', text: `Site settings: ${lc(sp[0].message)}`, sub: 'Site settings' });
    if (access.can('seo') && !store.seo.site?.description) todos.push({ href: '#/seo', text: 'Add a site description for Google', sub: 'Search and sharing. Without one, Google picks random text from your page.', soft: true });
    if (!store.project.owner?.name) todos.push({ href: '#/project', text: "Add the project owner's details", sub: 'Project settings. Useful when your domain or accounts need the owner.', soft: true });
    const renew = store.project.details?.domainRenews;
    if (renew && renew - Date.now() < 30 * DAY) todos.push({ href: '#/project', text: renew < Date.now() ? `The domain renewal date (${dateShort(renew, 'UTC')}) has passed` : `Your domain renews on ${dateShort(renew, 'UTC')}`, sub: 'Renew it in time, or the website address stops working.', soft: renew > Date.now() });
    const a = store.site.announcement;
    if (a?.on && a.until && a.until < Date.now()) todos.push({ href: '#/site', text: `The announcement bar ended on ${dateShort(a.until, tz)}`, sub: 'It is hidden on the site. Turn it off or set a new end date.', soft: true });
  }
  if (live >= limits.liveEntries * 0.8) todos.push({ href: '#/plan', text: `${num(live)} of ${num(limits.liveEntries)} live entries used`, sub: live >= limits.liveEntries ? 'Hide some before the next publish, or ask about a bigger plan.' : 'You are close to your plan limit.', soft: live < limits.liveEntries });

  const ready = access.canPublish ? all.filter((x) => x.e.status === 'ready' && !validateEntry(store.types[x.t], x.e).length) : [];
  const scheduled = all.filter((x) => x.e.goLiveAt && x.e.goLiveAt > Date.now() && x.e.status !== 'live').sort((a, b) => a.e.goLiveAt - b.e.goLiveAt);
  const last = publishes[0];

  const lastCard = () => {
    if (!last) return html`<p class="small muted">Nothing published from the admin yet.</p>`;
    if (last.status === 'building') return html`<p class="small">Publishing now. Started ${ago(last.startedAt)} by ${last.byName}.</p>`;
    if (last.status === 'failed') return '';
    return html`<p class="small muted">Site last updated ${ago(last.finishedAt || last.startedAt)} by ${last.byName || 'someone'}.</p>`;
  };

  const failed = last?.status === 'failed' && Date.now() - last.startedAt < 7 * DAY ? html`
    <section class="card card-bad" aria-labelledby="fail-h">
      <div class="row">${icon('alert', 20)}<h2 class="h2" id="fail-h">The last publish stopped</h2></div>
      <p class="small">Nothing changed on your site. Fix ${(last.errors || []).length === 1 ? 'this' : 'these'}, then publish again.</p>
      <div class="stack-sm">${(last.errors || []).map((er) => errorHref(er)
        ? html`<a class="todo" href="${errorHref(er)}">${icon('alert', 18)}<span class="grow">${er.message}</span>${icon('next', 18)}</a>`
        : html`<div class="todo">${icon('alert', 18)}<span class="grow">${er.message}</span></div>`)}</div>
    </section>` : '';

  const care = store.site.care || {};
  const showCare = access.isOwner && !access.realSuper && !store.plan.care && !care.never && (care.hiddenUntil || 0) < Date.now();
  const careMsg = `Hi ${store.maker.name}, I'd like to ask about site management for ${store.settings.name}.`;
  const careCard = showCare ? html`
    <section class="card card-soft" aria-labelledby="care-h" data-care>
      <div class="row between"><h2 class="h2" id="care-h">Rather not do this yourself?</h2>
        <button type="button" class="icon-btn" data-act="care-hide" aria-label="Hide for 30 days">${icon('x', 18)}</button></div>
      ${store.maker.careCovers ? html`<p class="small">${store.maker.careCovers}</p>` : ''}
      ${store.maker.carePrice ? html`<p class="small strong">${store.maker.carePrice}</p>` : ''}
      <div class="row-wrap">
        ${makerLink(store, { text: careMsg, subject: `Site management for ${store.settings.name}`, label: `Ask ${store.maker.name}`, cls: 'btn btn-primary btn-sm', size: 16 })}
        <button type="button" class="btn btn-ghost btn-sm" data-act="care-never">Don't show again</button>
      </div>
    </section>` : '';

  let insightCard = '';
  if (insights) {
    const cut = dayKey(Date.now() - 6 * DAY, tz);
    const sum = (rows, k) => rows.reduce((a, r) => a + ((k === 'taps' ? r.taps ?? r.wa : r[k]) || 0), 0);
    const now7 = insights.filter((r) => r.date >= cut);
    const prev7 = insights.filter((r) => r.date < cut);
    const tile = (label, k) => {
      const a = sum(now7, k); const b = sum(prev7, k);
      const d = b ? Math.round(((a - b) / b) * 100) : 0;
      return html`<div class="kpi"><span class="tiny muted">${label}</span><span class="kpi-n">${num(a)}</span>${b ? html`<span class="kpi-d ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}% on the week before</span>` : html`<span class="kpi-d muted">Last 7 days</span>`}</div>`;
    };
    insightCard = html`
      <section class="card" aria-labelledby="ins-h">
        <div class="row between"><h2 class="h2" id="ins-h">Last 7 days</h2><a class="tiny" href="#/insights">Open Insights</a></div>
        <div class="grid2">${tile('Visits', 'views')}${tile('Contact taps', 'taps')}</div>
      </section>`;
  }

  const meter = (label, n, of) => {
    const p = pct(n, of);
    return html`<div class="usage"><div class="usage-head"><span>${label}</span><span>${num(n)} of ${num(of)}</span></div>
      <div class="meter ${p >= 100 ? 'is-full' : p >= 80 ? 'is-warn' : ''}" role="img" aria-label="${label}: ${n} of ${of}"><i data-css="--w:${p}%"></i></div></div>`;
  };

  const shortcuts = html`
    <section class="card" aria-labelledby="sc-h">
      <h2 class="h2" id="sc-h">Shortcuts</h2>
      <div class="grid2">
        ${typeKeys.map((t) => html`<a class="btn" href="#/edit/${t}/new">${icon('plus', 18)} Add ${store.types[t].one}</a>`)}
        <a class="btn" href="#/photo">${icon('camera', 18)} Prep a photo</a>
        <a class="btn" href="#/pages">${icon('file', 18)} Page text</a>
        <a class="btn" href="${store.settings.url}" target="_blank" rel="noopener">${icon('external', 18)} View site</a>
      </div>
    </section>`;

  setHtml(page, html`
    <header class="stack-sm">
      <h1 class="h1">${greeting(tz)}, ${store.user.name}</h1>
      ${lastCard()}
    </header>
    ${failed}
    <div class="cards">
      <section class="card" aria-labelledby="todo-h">
        <h2 class="h2" id="todo-h">Needs your attention</h2>
        ${todos.length ? html`<div class="stack-sm">${todos.slice(0, 8).map((t) => html`
          <a class="todo ${t.soft ? 'is-soft' : ''}" href="${t.href}">${icon('alert', 18)}<span class="grow"><span class="small strong">${t.text}</span>${t.sub ? html`<br><span class="tiny muted">${t.sub}</span>` : ''}</span>${icon('next', 18)}</a>`)}
          ${todos.length > 8 ? html`<p class="tiny muted">And ${todos.length - 8} more.</p>` : ''}</div>`
        : html`<div class="check ok">${icon('checkCircle', 18)}<span>All clear. Everything live passes its checks.</span></div>`}
      </section>

      <section class="card" aria-labelledby="pend-h" data-pending></section>

      ${ready.length ? html`<section class="card" aria-labelledby="ready-h">
        <div><h2 class="h2" id="ready-h">Ready for you to check</h2><p class="tiny muted">Marked ready by your team. Make them live, then publish.</p></div>
        <div class="list">${ready.slice(0, 6).map(({ t, e }) => entryLine(kit, store.types[t], t, e, { end: html`<button type="button" class="btn btn-sm" data-act="make-live" data-t="${t}" data-id="${e.id}">Make live</button>` }))}</div>
      </section>` : ''}

      ${scheduled.length ? html`<section class="card" aria-labelledby="sch-h">
        <h2 class="h2" id="sch-h">Going live on a date</h2>
        <div class="list">${scheduled.slice(0, 6).map(({ t, e }) => entryLine(kit, store.types[t], t, e, { end: html`<span class="pill plain">${icon('calendar', 12)} ${dateShort(e.goLiveAt, tz)}</span>` }))}</div>
      </section>` : ''}

      ${insightCard}

      <section class="card" aria-labelledby="use-h">
        <div class="row between"><h2 class="h2" id="use-h">This month</h2><a class="tiny" href="#/plan">Your plan</a></div>
        ${meter('Publishes', monthCount, limits.publishesPerMonth)}
        ${meter('Live entries', live, limits.liveEntries)}
      </section>

      ${shortcuts}
      ${careCard}
    </div>`);

  const pendingBox = page.querySelector('[data-pending]');
  const renderPending = () => {
    const p = ctx.pub.pending;
    if (!p) return setHtml(pendingBox, html`<h2 class="h2" id="pend-h">Not live yet</h2><div class="sk sk-row"></div>`);
    setHtml(pendingBox, html`
      <div class="row between"><h2 class="h2" id="pend-h">Not live yet</h2>${p.count ? html`<span class="tag">${p.count}</span>` : ''}</div>
      ${p.count ? html`
        <div class="list">${p.items.slice(0, 6).map((it) => html`<a class="li" href="${it.href}"><span class="li-main"><span class="li-title">${it.label}</span><span class="li-sub">${it.by ? `${it.by}, ` : ''}${ago(it.at)}</span></span>${icon('next', 18)}</a>`)}</div>
        ${p.count > 6 ? html`<p class="tiny muted">And ${plural(p.count - 6, 'more change')}.</p>` : ''}
        ${access.canPublish
          ? html`<button type="button" class="btn btn-primary" data-act="publish" ${ctx.pub.building ? 'disabled' : ''}>${icon('rocket', 18)} ${ctx.pub.building ? 'Publishing…' : 'Publish now'}</button>`
          : html`<p class="tiny muted">The owner publishes changes to the site.</p>`}`
      : html`<div class="check ok">${icon('checkCircle', 18)}<span>Your site is up to date.</span></div>`}`);
  };
  renderPending();
  const off = store.on((what) => { if (what === 'pub' && ctx.alive) renderPending(); });

  ctx.act({
    'care-hide': async () => {
      await store.saveSite({ 'care.hiddenUntil': Date.now() + 30 * DAY }, { quiet: true });
      page.querySelector('[data-care]')?.remove();
      toast('The site management offer is hidden for 30 days.');
    },
    'care-never': async () => {
      await store.saveSite({ 'care.never': true }, { quiet: true });
      page.querySelector('[data-care]')?.remove();
      toast("The site management offer won't show again. It stays on the Plan and help page.");
    },
    'make-live': async (b) => {
      const list = await store.entries(b.dataset.t);
      const e = list.find((x) => x.id === b.dataset.id);
      if (!e) return;
      await store.saveEntry(b.dataset.t, e.id, { status: 'live' }, { ...e });
      b.closest('.li').remove();
      toast(`${entryTitle(store.types[b.dataset.t], e)} is set to live. Publish to put it on the site.`);
    },
  });
  return off;
}

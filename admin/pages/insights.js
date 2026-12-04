import { html, setHtml, on, pct } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { dayKey, num, siteZone, fmt } from '../core/format.js';
import { CHANNEL_LABEL } from '../../shared/contact.js';

const DAY = 86400000;
const SRC_LABEL = { instagram: 'Instagram', whatsapp: 'WhatsApp', google: 'Google', direct: 'Typed in or saved', facebook: 'Facebook', tiktok: 'TikTok', other: 'Other sites' };
const PAGE_LABEL = { home: 'Home', shop: 'Shop', bulk: 'Bulk orders', contact: 'Contact', faq: 'FAQs', delivery: 'Delivery' };

export default async function insights(page, ctx) {
  const { store, kit } = ctx;
  const tz = siteZone();
  const state = { days: Number(sessionStorage.getItem('kit:ins:days')) === 30 ? 30 : 7 };

  const [rows, lists] = await Promise.all([
    store.insights(dayKey(Date.now() - 59 * DAY, tz)),
    Promise.all(store.allowedTypes().map((t) => store.entries(t).then((l) => [t, l]))),
  ]);
  if (!ctx.alive) return;
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const titles = new Map();
  for (const [t, l] of lists) for (const e of l) titles.set(e.id, e[store.types[t].title] || 'Untitled');

  const range = (from, n) => Array.from({ length: n }, (_, i) => {
    const date = dayKey(Date.now() - (from + n - 1 - i) * DAY, tz);
    const r = byDate.get(date) || { date, views: 0, forms: 0 };
    const ch = { ...(r.ch || {}) };
    if (r.wa && !r.taps) ch.whatsapp = (ch.whatsapp || 0) + r.wa;
    return { ...r, taps: r.taps ?? r.wa ?? 0, ch };
  });
  const sum = (rs, k) => rs.reduce((a, r) => a + (r[k] || 0), 0);
  const merge = (rs, k) => {
    const out = {};
    for (const r of rs) for (const [key, v] of Object.entries(r[k] || {})) out[key] = (out[key] || 0) + v;
    return Object.entries(out).sort((a, b) => b[1] - a[1]);
  };
  const change = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
  const dayLabel = (date, opts) => new Date(`${date}T12:00:00Z`).toLocaleDateString(fmt().locale, { timeZone: 'UTC', ...opts });

  function draw() {
    const n = state.days;
    const cur = range(0, n);
    const prev = range(n, n);
    const v = sum(cur, 'views'); const pv = sum(prev, 'views');
    const w = sum(cur, 'taps'); const pw = sum(prev, 'taps');
    const f = sum(cur, 'forms'); const pf = sum(prev, 'forms');
    const rate = v ? (w / v) * 100 : 0;
    const prate = pv ? (pw / pv) * 100 : 0;
    const dv = change(v, pv);
    const hasPrev = pv > 0;

    const sentence = !v
      ? `No visits counted in the last ${n} days yet. Numbers show up here once people visit the site.`
      : `In the last ${n} days, ${num(v)} ${v === 1 ? 'visit' : 'visits'} led to ${num(w)} ${w === 1 ? 'tap' : 'taps'} on your contact buttons${f ? ` and ${num(f)} form ${f === 1 ? 'message' : 'messages'}` : ''}.${hasPrev && dv !== null ? ` That's ${Math.abs(dv)}% ${dv >= 0 ? 'more' : 'fewer'} visits than the ${n} days before.` : ''}`;

    const tile = (label, value, d, help) => html`<div class="kpi"><span class="tiny muted">${label}</span><span class="kpi-n">${value}</span>${
      d === null || !hasPrev ? html`<span class="kpi-d muted">${help}</span>`
        : html`<span class="kpi-d ${d >= 0 ? 'up' : 'down'}">${icon(d >= 0 ? 'up' : 'down', 12)} ${Math.abs(d)}% <span class="muted">vs ${n} days before</span></span>`}</div>`;

    const max = Math.max(1, ...cur.map((r) => r.views || 0));
    const best = cur.reduce((a, r) => ((r.views || 0) > (a.views || 0) ? r : a), cur[0]);
    const items = merge(cur, 'items').filter(([id]) => titles.has(id)).slice(0, 6);
    const pagesTop = merge(cur, 'pages').slice(0, 6);
    const src = merge(cur, 'src').slice(0, 6);
    const chans = merge(cur, 'ch');
    const hb = (pairs, label) => {
      const top = Math.max(1, ...pairs.map((p) => p[1]));
      return pairs.length ? html`<div class="stack-sm">${pairs.map(([k, n2]) => html`<div class="hbar"><span class="clip">${label(k)}</span><span class="muted tnum">${num(n2)}</span><span class="track"><i data-css="--w:${pct(n2, top)}%"></i></span></div>`)}</div>`
        : html`<p class="small muted">Nothing counted yet.</p>`;
    };

    setHtml(page, html`
      <div class="row between row-wrap">
        <div class="seg" role="group" aria-label="Time range">
          <button type="button" data-days="7" aria-pressed="${n === 7}">7 days</button>
          <button type="button" data-days="30" aria-pressed="${n === 30}">30 days</button>
        </div>
      </div>
      <p class="lead">${sentence}</p>
      <div class="kpis">
        ${tile('Visits', num(v), dv, `Last ${n} days`)}
        ${tile('Contact taps', num(w), change(w, pw), `WhatsApp, calls, texts and emails`)}
        ${tile('Visits that led to a contact tap', `${rate.toFixed(1)}%`, null, hasPrev && prate ? `Was ${prate.toFixed(1)}% the ${n} days before` : 'Of all visits')}
        ${tile('Form messages', num(f), change(f, pf), `Last ${n} days`)}
      </div>

      <section class="card" aria-labelledby="d-h">
        <div class="row between"><h2 class="h2" id="d-h">Visits each day</h2><span class="tiny muted">Busiest: ${dayLabel(best.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${num(best.views || 0)}</span></div>
        <div class="chart">
          <span class="chart-max tiny muted" aria-hidden="true">${num(max)}</span>
          <div class="bars" role="list" aria-label="Visits each day">${cur.map((r) => html`<span class="bar ${r.views ? '' : 'is-zero'}" role="listitem" tabindex="0" data-css="--h:${pct(r.views || 0, max)}%" data-tip="${dayLabel(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${num(r.views || 0)}" aria-label="${dayLabel(r.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${r.views || 0} visits"></span>`)}</div>
        </div>
        <div class="bars-axis" aria-hidden="true"><span>${dayLabel(cur[0].date, { day: 'numeric', month: 'short' })}</span><span>Today</span></div>
        <details class="tiny"><summary>Show as a table</summary>
          <table class="tbl"><thead><tr><th scope="col">Day</th><th scope="col">Visits</th><th scope="col">Contact taps</th><th scope="col">Form messages</th></tr></thead>
          <tbody>${[...cur].reverse().map((r) => html`<tr><td>${dayLabel(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${num(r.views)}</td><td>${num(r.taps)}</td><td>${num(r.forms)}</td></tr>`)}</tbody></table>
        </details>
      </section>

      <div class="cards">
        <section class="card" aria-labelledby="i-h"><div><h2 class="h2" id="i-h">Most viewed ${store.types[store.allowedTypes()[0]]?.label.toLowerCase() || 'items'}</h2><p class="tiny muted">Worth keeping in stock and near the top of the list.</p></div>${hb(items, (id) => titles.get(id))}</section>
        <section class="card" aria-labelledby="s-h"><div><h2 class="h2" id="s-h">Where visitors came from</h2><p class="tiny muted">Put your site link where the most people already find you.</p></div>${hb(src, (k) => SRC_LABEL[k] || k)}</section>
        <section class="card" aria-labelledby="c-h"><div><h2 class="h2" id="c-h">How people contacted you</h2><p class="tiny muted">Taps on WhatsApp, call, text and email links on your site.</p></div>${hb(chans, (k) => CHANNEL_LABEL[k] || k)}</section>
        <section class="card" aria-labelledby="p-h"><h2 class="h2" id="p-h">Pages people opened</h2>${hb(pagesTop, (k) => PAGE_LABEL[k] || store.pageDefs[k]?.label || k)}</section>
      </div>
      <p class="tiny muted">Counted by the site itself without cookies, so no consent banner is needed. Bots and your own admin visits are left out.</p>`);
  }
  draw();
  return on(page, 'click', '[data-days]', (b) => {
    state.days = Number(b.dataset.days);
    try { sessionStorage.setItem('kit:ins:days', String(state.days)); } catch {}
    draw();
  });
}

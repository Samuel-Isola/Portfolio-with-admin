import { html, setHtml, on, pct } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { makerLink } from '../core/contact-ui.js';
import { bestContact } from '../../shared/contact.js';
import { dateShort, num } from '../core/format.js';
import { FEATURES, TIERS, TIER_LABEL, LIMITS, rank } from '../../shared/plans.js';

export default async function plan(page, ctx) {
  const { store, access, kit } = ctx;
  const p = store.plan;
  const owner = access.isOwner;
  const biz = store.settings.name;
  const maker = store.maker;

  const [monthCount, lists, users, usage] = await Promise.all([
    store.publishCount().catch(() => 0),
    Promise.all(store.allowedTypes().map((t) => store.entries(t))),
    owner ? store.users().catch(() => []) : [],
    access.can('media') ? store.mediaUsage().catch(() => null) : null,
  ]);
  if (!ctx.alive) return;
  const live = lists.flat().filter((e) => e.status === 'live').length;

  const meter = (label, n, of, note = '') => {
    const v = pct(n, of);
    return html`<div class="usage"><div class="usage-head"><span>${label}</span><span>${num(n)} of ${num(of)}</span></div>
      <div class="meter ${v >= 100 ? 'is-full' : v >= 80 ? 'is-warn' : ''}" role="img" aria-label="${label}: ${n} of ${of}"><i data-css="--w:${v}%"></i></div>${note ? html`<span class="tiny muted">${note}</span>` : ''}</div>`;
  };

  const has = Object.entries(FEATURES).filter(([k]) => p.features[k]);
  const higher = TIERS.filter((t) => rank(t) > rank(p.tier));
  const expired = p.paidUntil && p.paidUntil < Date.now();
  const soon = p.paidUntil && !expired && p.paidUntil - Date.now() < 14 * 86400000;
  const upgradeMsg = (t) => `Hi ${maker.name}, I'd like to move ${biz} from the ${TIER_LABEL[p.tier]} plan to ${TIER_LABEL[t]}.`;

  setHtml(page, html`
    <section class="card" aria-labelledby="pl-h">
      <div class="row between"><div><p class="eyebrow">Your plan</p><h2 class="h1" id="pl-h">${TIER_LABEL[p.tier]}</h2></div>
        ${p.care ? html`<span class="tag t-owner">${icon('checkCircle', 12)} Managed by ${maker.name}</span>` : ''}</div>
      ${owner && p.paidUntil ? html`<p class="small ${expired ? 'err-text' : soon ? 'warn-text' : 'muted'}">${expired ? `Ended on ${dateShort(p.paidUntil)}. Contact ${maker.name} to keep things running.` : `Paid until ${dateShort(p.paidUntil)}.`}</p>` : ''}
      <div class="stack">
        ${meter('Publishes this month', monthCount, p.limits.publishesPerMonth, 'Resets on the 1st.')}
        ${meter('Live entries', live, p.limits.liveEntries)}
        ${owner ? meter('Logins', users.filter((u) => u.active !== false).length, p.limits.logins) : ''}
        ${usage ? meter('Photo allowance (30 days)', usage.credits, usage.limit) : ''}
      </div>
    </section>

    <div class="cards">
      <section class="card" aria-labelledby="inc-h">
        <h2 class="h2" id="inc-h">Included</h2>
        <ul class="stack-sm" role="list">${has.map(([, f]) => html`<li class="check ok">${icon('check', 16)}<span>${f.label}</span></li>`)}</ul>
      </section>

      ${higher.map((t) => {
        const adds = Object.entries(FEATURES).filter(([k, f]) => f.from === t && !p.features[k]);
        const lim = LIMITS[t];
        return html`<section class="card" aria-labelledby="t-${t}">
          <div class="row between"><h2 class="h2" id="t-${t}">${TIER_LABEL[t]} adds</h2><span class="tag t-${t}">${TIER_LABEL[t]}</span></div>
          <ul class="stack-sm" role="list">
            ${adds.map(([, f]) => html`<li class="check">${icon('plus', 16)}<span><strong>${f.label}.</strong> ${f.adds || ''}</span></li>`)}
            <li class="check">${icon('plus', 16)}<span>Up to ${num(lim.liveEntries)} live entries, ${lim.publishesPerMonth} publishes a month and ${lim.logins} logins.</span></li>
          </ul>
          ${owner ? html`<p class="tiny muted">You only pay the difference.</p>
            ${makerLink(store, { text: upgradeMsg(t), subject: `Moving to ${TIER_LABEL[t]}`, label: `Ask about ${TIER_LABEL[t]}`, cls: 'btn btn-sm', size: 16 })}` : ''}
        </section>`;
      })}

      ${owner && !p.care ? html`<section class="card card-soft" aria-labelledby="care-h">
        <h2 class="h2" id="care-h">Rather hand it over?</h2>
        ${maker.careCovers ? html`<p class="small">${maker.careCovers}</p>` : ''}
        ${maker.carePrice ? html`<p class="small strong">${maker.carePrice}</p>` : ''}
        <form class="stack-sm" data-care>
          <label class="label" for="care-need">What would you like help with?</label>
          <textarea id="care-need" class="input" rows="3" placeholder="Adding new items every month and keeping prices up to date"></textarea>
          <div><button type="submit" class="btn btn-primary btn-sm">${icon('send', 16)} Send to ${maker.name}</button></div>
        </form>
      </section>` : ''}

      <section class="card" aria-labelledby="help-h">
        <h2 class="h2" id="help-h">Help</h2>
        ${kit.help.some((h) => h.url) ? html`<div class="list">${kit.help.filter((h) => h.url).map((h) => html`<a class="li" href="${h.url}" target="_blank" rel="noopener">${icon('help')}<span class="li-main"><span class="li-title">${h.title}</span></span>${icon('external', 16)}</a>`)}</div>` : ''}
        <p class="small">Stuck on something? ${maker.name} built this admin and can help.</p>
        ${makerLink(store, { text: `Hi ${maker.name}, I need a hand with the ${biz} admin.`, subject: `Help with the ${biz} admin` })}
      </section>
    </div>`);

  return on(page, 'submit', '[data-care]', (form, e) => {
    e.preventDefault();
    const need = form.querySelector('textarea').value.trim();
    const text = `Hi ${maker.name}, I'd like to ask about site management for ${biz}.${need ? `\n\nWhat I need: ${need}` : ''}`;
    const c = bestContact(maker, { text, subject: `Site management for ${biz}` });
    if (c) window.open(c.href, '_blank', 'noopener');
  });
}

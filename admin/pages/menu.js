import { html, setHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { PAGES, GROUPS } from '../core/registry.js';
import { tierFor, TIER_LABEL } from '../../shared/plans.js';

export default function menu(page, ctx) {
  const { access, store, kit } = ctx;
  const groups = GROUPS.map(([g, label]) => {
    const items = PAGES.filter((p) => p.group === g && !p.hidden && p.id !== 'dashboard' && access.status(p) !== 'hidden');
    if (!items.length) return '';
    return html`<section class="stack-sm">${label ? html`<h2 class="eyebrow">${label}</h2>` : ''}<div class="list">${items.map((p) => {
      const locked = access.status(p) === 'locked';
      const tier = locked ? tierFor(p.feature) : '';
      return html`<a class="li" href="#/${p.id}">${icon(p.icon)}<span class="li-main"><span class="li-title">${p.title}</span></span>${locked ? html`<span class="tag t-${tier}">${icon('lock', 11)} ${TIER_LABEL[tier]}</span>` : icon('next', 18)}</a>`;
    })}</div></section>`;
  });

  setHtml(page, html`
    <div class="card row">
      <span class="mono">${(store.user.name || '?').slice(0, 1).toUpperCase()}</span>
      <div class="grow"><p class="strong">${store.user.name}</p><p class="tiny muted clip">${store.user.email || ''}</p></div>
      <a class="btn btn-sm" href="${ctx.store.settings.url}" target="_blank" rel="noopener">${icon('external', 16)} Site</a>
    </div>
    ${groups}
    <div class="list"><button type="button" class="li" data-act="signout">${icon('logout')}<span class="li-main"><span class="li-title">Sign out</span></span></button></div>`);
}

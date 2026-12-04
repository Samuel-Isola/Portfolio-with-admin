import { html } from './dom.js';
import { icon } from './icons.js';
import { FEATURES, TIER_LABEL, tierFor } from '../../shared/plans.js';
import { makerLink } from './contact-ui.js';

const VIEW_AS = 'kit:viewAs';

export function createAccess(store) {
  const realSuper = () => !!store.user?.isSuper;
  const viewAs = () => (realSuper() ? sessionStorage.getItem(VIEW_AS) || '' : '');

  const access = {
    get isSuper() { return realSuper() && !viewAs(); },
    get realSuper() { return realSuper(); },
    get viewAs() { return viewAs(); },
    setViewAs(role) { role ? sessionStorage.setItem(VIEW_AS, role) : sessionStorage.removeItem(VIEW_AS); },
    get role() { return viewAs() || (realSuper() ? 'super' : store.user?.role || 'editor'); },
    get isOwner() { return ['owner', 'super'].includes(access.role); },
    get canPublish() {
      if (access.role === 'editor') return !viewAs() && !!store.user?.publish;
      return true;
    },
    can(feature) { return access.isSuper || !!store.plan?.features?.[feature]; },
    roleOk(def) {
      if (!def.roles) return true;
      if (def.roles.includes('super')) return access.isSuper;
      return def.roles.some((r) => r === access.role) || access.isSuper;
    },
    status(def) {
      if (!access.roleOk(def)) return 'hidden';
      if (def.feature && !access.can(def.feature) && !def.soft) return 'locked';
      return 'ok';
    },
    upgradeText(feature) {
      const tier = TIER_LABEL[tierFor(feature)];
      return `Hi ${store.maker.name}, I'd like to move ${store.settings.name} to the ${tier} plan for ${FEATURES[feature]?.label || 'more features'}.`;
    },
  };
  return access;
}

export function lockedView(ctx, feature, ghost = '') {
  const f = FEATURES[feature] || { label: 'This page' };
  const tier = TIER_LABEL[tierFor(feature)];
  const owner = ctx.access.isOwner;
  return html`
    <div class="locked">
      <div class="locked-ghost" aria-hidden="true">${ghost || html`
        <div class="sk sk-card"></div><div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-card"></div>`}
      </div>
      <section class="card locked-card" aria-labelledby="lock-h">
        <span class="lock-ico">${icon('lock', 22)}</span>
        <h2 class="h2" id="lock-h">${f.label} comes with ${tier}</h2>
        <p class="small">${f.adds || ''}</p>
        ${owner ? html`
          <p class="tiny muted">You only pay the difference between your plan and ${tier}.</p>
          ${makerLink(ctx.store, { text: ctx.access.upgradeText(feature), subject: `Upgrade to ${tier}`, label: `Ask ${ctx.store.maker.name} to upgrade`, cls: 'btn btn-primary' })}
          <a class="btn btn-ghost" href="#/plan">See what's in ${tier}</a>`
        : html`<p class="tiny muted">Ask the site owner if you'd like to use this.</p>`}
      </section>
    </div>`;
}

import { html, setHtml, on } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox } from '../core/ui.js';
import { toDateInput, fromDateInput } from '../core/format.js';
import { TIERS, TIER_LABEL, FEATURES, LIMIT_LABEL, defaultPlan } from '../../shared/plans.js';

export default function superAdmin(page, ctx) {
  const { store, access, kit } = ctx;
  const plan = structuredClone(store.plan);
  let dirty = false;

  ctx.top({ title: 'Super admin', actions: html`<button type="button" class="btn btn-primary btn-sm" data-act="save" disabled>Save</button>` });
  const saveBtn = () => document.querySelector('[data-act="save"]');
  const mark = () => { dirty = true; const b = saveBtn(); if (b) b.disabled = false; };

  const draw = () => setHtml(page, html`
    <div class="notice notice-info">${icon('shield', 18)}<span>Only you see this page. The client's admin, the functions and the database rules all read the plan saved here.</span></div>

    <section class="card" aria-labelledby="va-h">
      <h2 class="h2" id="va-h">Preview the admin as</h2>
      <div class="seg" role="group" aria-labelledby="va-h">
        ${[['', 'Me'], ['owner', 'Owner'], ['editor', 'Editor']].map(([r, label]) => html`<button type="button" data-viewas="${r}" aria-pressed="${access.viewAs === r}">${label}</button>`)}
      </div>
      <p class="tiny muted">Shows the menus, locks and buttons they get on this plan. Lasts until you close the tab.</p>
    </section>

    <section class="card stack" aria-labelledby="tier-h">
      <h2 class="h2" id="tier-h">Tier</h2>
      <div class="seg" role="group" aria-labelledby="tier-h">${TIERS.map((t) => html`<button type="button" data-tier="${t}" aria-pressed="${plan.tier === t}">${TIER_LABEL[t]}</button>`)}</div>
      <p class="tiny muted">Picking a tier resets the switches and limits below to its defaults. Then override anything.</p>
      <div class="grid2 grid-1m">${Object.entries(LIMIT_LABEL).map(([k, label]) => html`
        <div class="field"><label class="label" for="lim-${k}">${label}</label><input id="lim-${k}" class="input" type="number" min="0" inputmode="numeric" data-limit="${k}" value="${plan.limits[k]}"></div>`)}</div>
    </section>

    <section class="card" aria-labelledby="ft-h">
      <h2 class="h2" id="ft-h">Features</h2>
      <div class="stack-sm">${Object.entries(FEATURES).map(([k, f]) => html`
        <label class="switch"><input type="checkbox" role="switch" data-feature="${k}" ${plan.features[k] ? 'checked' : ''}><span class="switch-ui"></span>
          <span class="switch-text"><span class="small strong">${f.label} <span class="tag t-${f.from}">${TIER_LABEL[f.from]}</span></span>${f.adds ? html`<span class="help">${f.adds}</span>` : ''}</span></label>`)}</div>
    </section>

    <section class="card stack" aria-labelledby="acc-h">
      <h2 class="h2" id="acc-h">Account</h2>
      <div class="field"><label class="label" for="paid">Paid until</label><input id="paid" class="input" type="date" data-paid value="${toDateInput(plan.paidUntil)}">
        <p class="help">The owner sees this on Plan and help, with a reminder two weeks before.</p></div>
      <label class="switch"><input type="checkbox" role="switch" data-care ${plan.care ? 'checked' : ''}><span class="switch-ui"></span><span class="switch-text"><span class="small strong">Managed by ${ctx.store.maker.name}</span><span class="help">Hides the management offer everywhere.</span></span></label>
    </section>

    <section class="card stack ${plan.maintenance.on ? 'card-warn' : ''}" aria-labelledby="mt-h">
      <h2 class="h2" id="mt-h">Maintenance</h2>
      <label class="switch"><input type="checkbox" role="switch" data-maint ${plan.maintenance.on ? 'checked' : ''}><span class="switch-ui"></span><span class="switch-text"><span class="small strong">Pause updates</span><span class="help">The client can look around but nothing saves. Use it while you change the site.</span></span></label>
      <div class="field"><label class="label" for="mt-msg">Message they see</label><input id="mt-msg" class="input" data-maint-msg maxlength="140" value="${plan.maintenance.message || ''}" placeholder="Samuel is updating the site. Back by 6pm."></div>
    </section>

    <section class="card" aria-labelledby="pj-h">
      <h2 class="h2" id="pj-h">This project</h2>
      <dl class="kv"><dt>Data</dt><dd>${ctx.demo ? 'Demo (sample data in this browser)' : 'Your Firebase project'}</dd><dt>Firebase</dt><dd>${kit.firebase.projectId || 'Not added to site.config.js yet'}</dd><dt>Cloudinary</dt><dd>${kit.cloudinary.cloudName || 'Not added to site.config.js yet'}</dd><dt>Site</dt><dd><a href="${ctx.store.settings.url}" target="_blank" rel="noopener">${ctx.store.settings.url}</a></dd></dl>
    </section>`);
  draw();

  const offs = [
    on(page, 'click', '[data-viewas]', (b) => {
      access.setViewAs(b.dataset.viewas);
      ctx.refreshNav();
      toast(b.dataset.viewas ? `Previewing as the ${b.dataset.viewas}.` : 'Back to your own view.');
      ctx.nav(b.dataset.viewas ? '#/dashboard' : '#/super');
    }),
    on(page, 'click', '[data-tier]', async (b) => {
      const t = b.dataset.tier;
      if (t === plan.tier) return;
      const d = defaultPlan(t);
      Object.assign(plan, { tier: t, features: d.features, limits: d.limits });
      draw(); mark();
    }),
    on(page, 'input', '[data-limit]', (el) => { plan.limits[el.dataset.limit] = Math.max(0, Number(el.value) || 0); mark(); }),
    on(page, 'change', '[data-feature]', (el) => { plan.features[el.dataset.feature] = el.checked; mark(); }),
    on(page, 'change', '[data-paid]', (el) => { plan.paidUntil = fromDateInput(el.value); mark(); }),
    on(page, 'change', '[data-care]', (el) => { plan.care = el.checked; mark(); }),
    on(page, 'change', '[data-maint]', (el) => { plan.maintenance.on = el.checked; el.closest('.card').classList.toggle('card-warn', el.checked); mark(); }),
    on(page, 'input', '[data-maint-msg]', (el) => { plan.maintenance.message = el.value; mark(); }),
  ];

  ctx.act({
    save: async () => {
      if (plan.limits.logins < 1) return toast('Keep at least 1 login.', { tone: 'bad' });
      if (store.plan.tier !== plan.tier && !(await confirmBox({ title: `Move to ${TIER_LABEL[plan.tier]}?`, body: 'The client sees the new menus and limits the next time a page opens.', ok: 'Save' }))) return;
      dirty = false;
      saveBtn().disabled = true;
      await store.savePlan(plan);
      toast('Plan saved.');
    },
  });
  ctx.guard(async () => !dirty || confirmBox({ title: 'Leave without saving?', body: 'Your plan changes are not saved yet.', ok: 'Leave', cancel: 'Stay' }));
  return () => offs.forEach((f) => f());
}

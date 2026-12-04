import { html } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { sectionForm } from '../core/section-form.js';
import { bestContact } from '../../shared/contact.js';
import { TIER_LABEL } from '../../shared/plans.js';

export default function projectSettings(page, ctx) {
  const { store, access, kit } = ctx;
  const makerLocked = (sKey, s) => !!s.superOnly && !access.isSuper;
  const doc = store.project.maker ? store.project : { ...store.project, maker: store.maker };
  const adminUrl = (() => { try { return new URL(kit.adminPath || '/admin/', store.settings.url).href; } catch { return ''; } })();
  const notSet = (v) => v || html`<span class="muted">Not set up yet</span>`;

  const accounts = html`<section class="card stack narrow" aria-labelledby="s-accounts">
    <h2 class="h2" id="s-accounts">Accounts behind the site</h2>
    <p class="tiny muted">For reference when your site maker or a new developer needs them. Passwords and secret keys are never stored here.</p>
    <dl class="facts">
      <dt>Plan</dt><dd>${TIER_LABEL[store.plan.tier] || store.plan.tier}</dd>
      <dt>Admin address</dt><dd>${adminUrl ? html`<a href="${adminUrl}" target="_blank" rel="noopener">${adminUrl}</a>` : notSet('')}</dd>
      <dt>Firebase project</dt><dd>${notSet(kit.firebase.projectId)}</dd>
      <dt>Cloudinary account</dt><dd>${notSet(kit.cloudinary.cloudName)}</dd>
      <dt>Photo folder</dt><dd>${notSet(kit.cloudinary.folder)}</dd>
    </dl>
  </section>`;

  const form = sectionForm(page, ctx, {
    def: store.projectDef,
    doc,
    title: 'Project settings',
    intro: 'Who owns this website, who built it, and the dates worth remembering. Only the owner and the site maker can see this page.',
    save: (p) => store.saveConfig('project', p),
    readOnly: makerLocked,
    note: (sKey, s) => {
      if (!makerLocked(sKey, s)) return '';
      const c = bestContact(store.maker, { text: `Hi ${store.maker.name}, some details on my project page need updating.`, subject: `Project details for ${store.settings.name}` });
      return html`<p class="tiny muted hint">${icon('lock', 14)}<span>Only your site maker can change this section.${c ? html` <a href="${c.href}" target="_blank" rel="noopener">${c.label}</a> if something here is out of date.` : ''}</span></p>`;
    },
    bottom: accounts,
  });
  return form.cleanup;
}

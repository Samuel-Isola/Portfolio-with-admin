import { html } from '../core/dom.js';
import { sectionForm } from '../core/section-form.js';

export default function siteInfo(page, ctx) {
  const { store } = ctx;
  const form = sectionForm(page, ctx, {
    def: store.siteDef,
    doc: store.site,
    title: 'Site info',
    intro: 'Contact details, opening hours and the announcement bar. Changes go live the next time you publish.',
    save: (p) => store.saveSite(p),
    note: (sKey) => (sKey === 'business'
      ? html`<p class="tiny muted">Your site name lives in <a href="#/settings">Site settings</a>. The text Google shows lives in <a href="#/seo">Search and sharing</a>.</p>`
      : ''),
  });
  return form.cleanup;
}

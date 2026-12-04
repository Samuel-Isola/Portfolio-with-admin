import { html } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { sectionForm } from '../core/section-form.js';
import { formatMoney, offsetLabel, localeName } from '../../shared/locale.js';

const SAMPLE = 42000;

function regionPreview(v) {
  const lang = v['region.language'] || 'en';
  const tz = v['region.timezone'] || 'UTC';
  const cur = v['region.currency'] || 'USD';
  let date = '', time = '';
  try {
    date = new Date().toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
    time = new Date().toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit', timeZone: tz });
  } catch { }
  return html`<div class="card card-dash stack-sm">
    <span class="eyebrow">How visitors will see it</span>
    <dl class="facts">
      <dt>A price</dt><dd>${formatMoney(SAMPLE, { currency: cur, locale: lang })}</dd>
      <dt>Today's date</dt><dd>${date}</dd>
      <dt>Time there now</dt><dd>${time} (${offsetLabel(tz)})</dd>
      <dt>Language</dt><dd>${localeName(lang)}</dd>
    </dl>
  </div>`;
}

export default function siteSettings(page, ctx) {
  const { store } = ctx;
  const form = sectionForm(page, ctx, {
    def: store.settingsDef,
    doc: {
      site: { name: store.settings.name, url: store.settings.url, brandColor: store.settings.brandColor },
      region: { language: store.settings.language, timezone: store.settings.timezone, currency: store.settings.currency },
    },
    title: 'Site settings',
    intro: 'The basics every page uses: your site name, web address, language, time zone and currency. Changes reach the website the next time you publish.',
    save: (p) => store.saveConfig('settings', p),
    below: {
      'site.url': () => html`<p class="tiny muted hint">${icon('info', 14)}<span>Moving to a new domain? Connect it at your host first, then update this.</span></p>`,
      region: () => html`<div data-live="region"></div>`,
    },
    live: { region: regionPreview },
  });
  return form.cleanup;
}

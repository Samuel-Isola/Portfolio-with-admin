import { esc, attr } from './text.js';
import { SOCIAL_ICONS } from './icons.js';

export const BRAND = {
  name: 'The Trust Researcher',
  person: 'Samuel Isola',
  themeColor: '#f8efde',
  cvFile: 'The Trust Researcher - Samuel Isola_cv.pdf',
};

export const rel = (depth) => '../'.repeat(depth);

export const whatsappLink = (number, text = '') => {
  const digits = String(number || '').replace(/\D/g, '');
  if (!digits) return '';
  const typed = String(text || '').replace(/\s+$/, '');
  const query = typed ? `?text=${encodeURIComponent(`${typed} `).replace(/'/g, '%27')}` : '';
  return `https://wa.me/${digits}${query}`;
};

export const cvHref = (depth) => `${rel(depth)}public/files/${encodeURIComponent(BRAND.cvFile)}`;

export const absoluteUrl = (base, path = '') => {
  if (!path || /^https?:\/\//i.test(path)) return path;
  try { return new URL(path, `${String(base).replace(/\/+$/, '')}/`).href; } catch { return path; }
};

const meta = (kind, key, content) => (content ? `\t<meta ${kind}="${key}" content="${attr(content)}">\n` : '');

export function head({ depth, title, description, url, type = 'website', image, imageAlt, ld, base, color }) {
  const up = rel(depth);
  return `<head>
\t<meta charset="utf-8">
\t<meta name="viewport" content="width=device-width, initial-scale=1">
\t<title>${esc(title)}</title>
${meta('name', 'description', description)}\t<link rel="canonical" href="${attr(url)}">
\t<meta name="theme-color" content="${attr(color || BRAND.themeColor)}">
\t<link rel="icon" href="${up}favicon.ico" sizes="48x48">
\t<link rel="icon" type="image/png" sizes="32x32" href="${up}public/favicons/favicon-32.png">
\t<link rel="apple-touch-icon" href="${up}public/favicons/apple-touch-icon.png">
${meta('property', 'og:site_name', BRAND.name)}${meta('property', 'og:type', type)}${meta('property', 'og:url', url)}${meta('property', 'og:title', title)}${meta('property', 'og:description', description)}${meta('property', 'og:image', absoluteUrl(base, image))}${meta('property', 'og:image:alt', imageAlt)}${meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')}\t<link rel="preload" href="${up}src/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
\t<link rel="preload" href="${up}src/fonts/fraunces.woff2" as="font" type="font/woff2" crossorigin>
\t<link rel="stylesheet" href="${up}src/styles/style.css">
${ld ? `\t<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n` : ''}\t<script src="${up}src/scripts/consent.js" defer></script>
\t<script src="${up}src/scripts/main.js" defer></script>
</head>`;
}

export function header({ depth }) {
  const home = depth === 0 ? 'index.html' : `${rel(depth)}index.html`;
  const audit = depth === 0 ? '#audit' : `${rel(depth)}index.html#audit`;
  return `<header class="site-header">
\t\t<div class="wrap site-header__inner">
\t\t\t<a class="brand" href="${home}" aria-label="${BRAND.name}, home">
\t\t\t\t<span class="brand__mark" aria-hidden="true">SI</span>
\t\t\t\t<span class="brand__text">
\t\t\t\t\t<span class="brand__name">The <em>Trust</em> Researcher</span>
\t\t\t\t\t<span class="brand__by">${BRAND.person}</span>
\t\t\t\t</span>
\t\t\t</a>
\t\t\t<a class="btn btn--primary btn--sm" href="${audit}" data-cta="header" data-cta-type="audit">Free site audit</a>
\t\t</div>
\t</header>`;
}

const SOCIAL = [
  ['x', 'X', 'footer_x'],
  ['instagram', 'Instagram', 'footer_instagram'],
  ['linkedin', 'LinkedIn', 'footer_linkedin'],
];

export function footer({ depth, site = {}, waText = '', year = new Date().getFullYear() }) {
  const up = rel(depth);
  const social = site.social || {};
  const contact = site.contact || {};
  const place = site.business?.location;
  const wa = whatsappLink(contact.whatsapp, waText);
  const icons = SOCIAL.filter(([key]) => social[key])
    .map(([key, label, cta]) => `<a href="${attr(social[key])}" aria-label="${BRAND.person.split(' ')[0]} on ${label}" target="_blank" rel="noopener" data-cta="${cta}" data-cta-type="social">${SOCIAL_ICONS[key]}</a>`)
    .join('\n\t\t\t\t\t\t');
  const touch = [
    `<li><a href="${up}index.html#audit">Free page audit</a></li>`,
    wa && `<li><a href="${attr(wa)}" target="_blank" rel="noopener" data-cta="footer_whatsapp" data-cta-type="whatsapp">WhatsApp</a></li>`,
    contact.email && `<li><a href="mailto:${attr(contact.email)}" data-cta="footer_email" data-cta-type="email">${esc(contact.email)}</a></li>`,
    `<li><a href="${cvHref(depth)}" download data-cta="footer_cv" data-cta-type="cv">Download my CV</a></li>`,
  ].filter(Boolean).join('\n\t\t\t\t\t\t');
  return `<footer class="site-footer">
\t\t<div class="wrap">
\t\t\t<div class="site-footer__top">
\t\t\t\t<div>
\t\t\t\t\t<a class="brand" href="${up}index.html">
\t\t\t\t\t\t<span class="brand__mark" aria-hidden="true">SI</span>
\t\t\t\t\t\t<span class="brand__text"><span class="brand__name">The <em>Trust</em> Researcher</span></span>
\t\t\t\t\t</a>
\t\t\t\t\t<p class="footer-tagline">Research never ends.<br>Only better questions begin.</p>
${icons ? `\t\t\t\t\t<div class="social">\n\t\t\t\t\t\t${icons}\n\t\t\t\t\t</div>\n` : ''}\t\t\t\t</div>
\t\t\t\t<nav aria-label="Explore">
\t\t\t\t\t<h2>Explore</h2>
\t\t\t\t\t<ul>
\t\t\t\t\t\t<li><a href="${up}index.html#work">Case studies</a></li>
\t\t\t\t\t\t<li><a href="${up}trust_studies/index.html">Field notes</a></li>
\t\t\t\t\t\t<li><a href="${up}shopify/index.html">$25 Shopify landing pages</a></li>
\t\t\t\t\t\t<li><a href="${up}index.html#about">About me</a></li>
\t\t\t\t\t</ul>
\t\t\t\t</nav>
\t\t\t\t<div>
\t\t\t\t\t<h2>Get in touch</h2>
\t\t\t\t\t<ul>
\t\t\t\t\t\t${touch}
\t\t\t\t\t</ul>
\t\t\t\t</div>
\t\t\t</div>
\t\t\t<div class="site-footer__base cluster">
\t\t\t\t<span>&copy; <span class="js-year">${year}</span> ${BRAND.person}${place ? ` · ${esc(place)}` : ''}</span>
\t\t\t\t<a href="${up}privacy.html">Privacy</a>
\t\t\t\t<button type="button" class="linklike" data-consent-open>Cookie settings</button>
\t\t\t</div>
\t\t</div>
\t</footer>`;
}

export function page({ depth, bodyType, headHtml, main, footerHtml, lang = 'en' }) {
  return `<!doctype html>
<html lang="${attr(lang)}">
${headHtml}
<body data-page-type="${bodyType}">
\t<a class="skip-link" href="#main">Skip to content</a>
\t${header({ depth })}

\t${main}
\t${footerHtml}
</body>
</html>
`;
}

export const ctaBand = ({ depth, title, text, cta, label = 'Get my free audit' }) => `<section class="cta-band" aria-labelledby="band-title">
\t\t\t<h2 id="band-title">${esc(title)}</h2>
\t\t\t<p>${esc(text)}</p>
\t\t\t<a class="btn btn--primary" href="${rel(depth)}index.html#audit" data-cta="${cta}" data-cta-type="audit">${esc(label)}</a>
\t\t</section>`;

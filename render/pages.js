import { imageUrl, srcset as cloudSrcset } from '../shared/cloudinary.js';
import { esc, attr, emph, inline, blocks, lines } from './text.js';
import { BRAND, rel, whatsappLink, cvHref, absoluteUrl, head, footer, page, ctaBand } from './layout.js';

const FORM_ACTION = 'https://formspree.io/f/mqpzbare';
const RESEARCH_NOTE = 'headline-skimming-research';
const ARROW = '<span class="ico ico--arrow" aria-hidden="true"></span>';
const EXT = '<span class="ico ico--ext" aria-hidden="true" style="width:.9em;height:.9em;margin-left:.3rem"></span>';
const CARD_SIZES = '(min-width: 62rem) 22rem, 92vw';

const get = (obj, ...path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const trackKey = (row) => text(row.trackId) || String(row.slug || row.id).replace(/-/g, '_');
const bySlug = (rows) => rows.filter((r) => text(r.slug));

function makeCtx(content) {
  const { settings = {}, site = {}, pages = {}, seo = {}, types = {} } = content;
  const cloud = content.cloudName || '';
  const base = String(settings.url || '').replace(/\/+$/, '');
  return {
    base,
    cloud,
    settings,
    site,
    pages,
    seo,
    projects: bySlug(types.projects || []),
    notes: bySlug(types.notes || []),
    reviews: types.reviews || [],
    waText: get(pages, 'home', 'audit', 'whatsappText') || '',
    year: content.year || new Date().getFullYear(),
  };
}

const local = (url, depth) => (/^\//.test(url || '') ? `${rel(depth)}${url.slice(1)}` : url);
const localSet = (set, depth) => String(set || '').split(',').map((part) => local(part.trim().split(/\s+/)[0], depth) + (part.trim().includes(' ') ? ` ${part.trim().split(/\s+/).slice(1).join(' ')}` : '')).join(', ');

function parseSet(set) {
  return String(set || '').split(',').map((p) => p.trim().split(/\s+/)).filter((p) => p[0] && /w$/.test(p[1] || '')).map(([url, w]) => ({ url, w: parseInt(w, 10) })).sort((a, b) => a.w - b.w);
}

function heroImage(img, ctx, depth) {
  if (!img) return null;
  const width = img.src ? img.w : Math.min(img.w || 1184, 1184);
  const height = img.src ? img.h : Math.round(width * (img.h || 1) / (img.w || 1));
  const src = img.src ? local(img.src, depth) : imageUrl(ctx.cloud, img, { w: width });
  return { src, width, height, alt: img.alt || '', abs: img.src ? absoluteUrl(ctx.base, img.src) : imageUrl(ctx.cloud, img, { w: 1200, h: 630, format: 'jpg' }) };
}

function cardImage(img, ctx, depth) {
  if (!img) return '';
  let src; let set; let width;
  if (img.src) {
    const sizes = parseSet(img.srcset);
    const smallest = sizes[0];
    width = smallest ? smallest.w : img.w;
    src = local(smallest ? smallest.url : img.src, depth);
    set = img.srcset ? localSet(img.srcset, depth) : '';
  } else {
    width = Math.min(img.w || 640, 640);
    src = imageUrl(ctx.cloud, img, { w: width });
    set = cloudSrcset(ctx.cloud, img, [640, Math.min(img.w || 1184, 1184)].filter((w, i, a) => a.indexOf(w) === i));
  }
  const height = Math.round(width * (img.h || 1) / (img.w || 1));
  return `<img src="${attr(src)}"${set ? ` srcset="${attr(set)}" sizes="${CARD_SIZES}"` : ''} width="${width}" height="${height}" loading="lazy" decoding="async" alt="${attr(img.alt || '')}">`;
}

function stars(n) {
  const count = Math.min(5, Math.max(0, parseInt(n, 10) || 0));
  return { count, html: `<i></i>`.repeat(count), label: `${count} out of 5 stars` };
}

function noteCard(note, depth, prefix) {
  const href = `${prefix}${note.slug}.html`;
  return `<article class="note-card reveal">
\t\t\t\t\t<div class="note-card__body">
\t\t\t\t\t\t<span class="tag">${esc(note.minutes)} min read</span>
\t\t\t\t\t\t<h3><a href="${attr(href)}" data-cta="note_${trackKey(note)}" data-cta-type="field_note">${esc(note.title)}</a></h3>
\t\t\t\t\t\t<p class="muted">${esc(note.summary)}</p>
\t\t\t\t\t\t<span class="link-arrow">Read the note ${ARROW}</span>
\t\t\t\t\t</div>
\t\t\t\t</article>`;
}

function caseCard(p, ctx) {
  return `<article class="case-card reveal">
\t\t\t\t\t<div class="case-card__shot">${cardImage(p.images?.[0], ctx, 0)}</div>
\t\t\t\t\t<div class="case-card__body">
\t\t\t\t\t\t<span class="tag">${esc(p.tag)}</span>
\t\t\t\t\t\t<h3><a href="projects/${attr(p.slug)}.html" data-cta="work_${trackKey(p)}" data-cta-type="case_study">${esc(p.name)}</a></h3>
\t\t\t\t\t\t<dl class="facts">
\t\t\t\t\t\t\t<div><dt>Problem</dt><dd>${esc(p.problem)}</dd></div>
\t\t\t\t\t\t\t<div><dt>What I built</dt><dd>${esc(p.built)}</dd></div>
\t\t\t\t\t\t\t<div><dt>So far</dt><dd>${esc(p.sofar)}</dd></div>
\t\t\t\t\t\t</dl>
\t\t\t\t\t\t<span class="link-arrow">Read the case study ${ARROW}</span>
\t\t\t\t\t</div>
\t\t\t\t</article>`;
}

function homeLd(ctx) {
  const { base, site } = ctx;
  const sameAs = ['x', 'instagram', 'linkedin'].map((k) => get(site, 'social', k)).filter(Boolean);
  const locality = text(get(site, 'business', 'location')).split(',')[0].trim();
  const person = { '@type': 'Person', '@id': `${base}/#person`, name: BRAND.person, url: `${base}/`, jobTitle: 'Front-end developer and conversion researcher' };
  if (locality) person.address = { '@type': 'PostalAddress', addressLocality: locality, addressCountry: 'NG' };
  person.knowsAbout = ['Landing page design', 'Conversion rate optimization', 'Front-end development'];
  if (sameAs.length) person.sameAs = sameAs;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${base}/#site`, url: `${base}/`, name: BRAND.name, publisher: { '@id': `${base}/#person` } },
      person,
      { '@type': 'ProfessionalService', '@id': `${base}/#service`, name: BRAND.name, url: `${base}/`, founder: { '@id': `${base}/#person` }, description: 'Free landing page audits and conversion-focused landing pages for businesses in Nigeria and abroad.', areaServed: ['Nigeria', 'Worldwide'], image: absoluteUrl(base, '/public/images/og-home.jpg') },
    ],
  };
}

const AUDIT_NOTE = `<aside class="audit-note" aria-label="Example of an audit note">
\t\t\t\t\t<span class="audit-note__tag">Sample audit note</span>
\t\t\t\t\t<h2>Page: yourbusiness.com</h2>
\t\t\t\t\t<ol>
\t\t\t\t\t\t<li><strong>Your headline doesn't say who it's for.</strong> Visitors decide in seconds. Name the customer and the result in the first line.</li>
\t\t\t\t\t\t<li><strong>Your best proof sits below the fold.</strong> Move one real review next to the main button.</li>
\t\t\t\t\t\t<li><strong>The form asks for too much.</strong> Cut it to name, phone and one question. Fewer fields, more sends.</li>
\t\t\t\t\t</ol>
\t\t\t\t\t<p class="audit-note__foot">Example of the format only, not a real client's page.</p>
\t\t\t\t</aside>`;

function heroSection(c, ctx) {
  const lead = ctx.reviews.find((r) => text(r.short));
  const pill = lead
    ? `\n\t\t\t\t\t<p class="proof-pill">
\t\t\t\t\t\t<span class="stars" role="img" aria-label="${stars(lead.stars).label}">${stars(lead.stars).html}</span>
\t\t\t\t\t\t<span>“${esc(lead.short)}” <span class="muted">${esc(lead.name)}${text(lead.source) ? `, ${esc(lead.source)}` : ''}</span></span>
\t\t\t\t\t</p>`
    : '';
  const ticks = (c.bullets || []).map((b) => `<li><span><strong>${esc(b.lead)}</strong> ${esc(b.text)}</span></li>`).join('\n\t\t\t\t\t\t');
  return `<section class="hero" aria-labelledby="hero-title">
\t\t\t<div class="wrap hero__grid">
\t\t\t\t<div>
${text(c.eyebrow) ? `\t\t\t\t\t<p class="eyebrow">${esc(c.eyebrow)}</p>\n` : ''}\t\t\t\t\t<h1 class="hero__title" id="hero-title">${emph(c.title)}</h1>
${text(c.lead) ? `\t\t\t\t\t<p class="lead hero__lead">${esc(c.lead)}</p>\n` : ''}${ticks ? `\t\t\t\t\t<ul class="ticks" role="list">\n\t\t\t\t\t\t${ticks}\n\t\t\t\t\t</ul>\n` : ''}\t\t\t\t\t<div class="hero__cta">
\t\t\t\t\t\t<a class="btn btn--primary" href="#audit" data-cta="hero" data-cta-type="audit">${esc(c.button)} ${ARROW}</a>
${text(c.reassure) ? `\t\t\t\t\t\t<p class="hero__reassure">${esc(c.reassure)}</p>\n` : ''}\t\t\t\t\t</div>${pill}
\t\t\t\t</div>
\t\t\t\t${AUDIT_NOTE}
\t\t\t</div>
\t\t</section>`;
}

function problemSection(c, ctx) {
  const cards = (c.cards || []).map((card, i) => `<article class="problem-card reveal">
\t\t\t\t\t\t<span class="problem-card__n" aria-hidden="true">${i + 1}</span>
\t\t\t\t\t\t<h3>${esc(card.title)}</h3>
\t\t\t\t\t\t<p>${inline(card.text)}</p>
\t\t\t\t\t</article>`).join('\n\t\t\t\t\t');
  const research = ctx.notes.find((n) => n.slug === RESEARCH_NOTE);
  const link = research && text(c.linkLabel)
    ? `\n\t\t\t\t<p style="margin-top:1.75rem"><a class="link-arrow" href="trust_studies/articles/${RESEARCH_NOTE}.html" data-cta="problem_research" data-cta-type="field_note">${esc(c.linkLabel)} ${ARROW}</a></p>`
    : '';
  return `<section class="section section--deep" id="problem" aria-labelledby="problem-title">
\t\t\t<div class="wrap">
\t\t\t\t<div class="section-head">
\t\t\t\t\t<p class="eyebrow">The problem</p>
\t\t\t\t\t<h2 id="problem-title">${emph(c.title)}</h2>
${text(c.lead) ? `\t\t\t\t\t<p class="lead">${esc(c.lead)}</p>\n` : ''}\t\t\t\t</div>
\t\t\t\t<div class="grid grid--3">
\t\t\t\t\t${cards}
\t\t\t\t</div>${link}
\t\t\t</div>
\t\t</section>`;
}

function howSection(c) {
  const steps = (c.steps || []).map((s, i) => `<div class="step reveal">
\t\t\t\t\t\t<span class="step__n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
\t\t\t\t\t\t<h3>${esc(s.title)}</h3>
\t\t\t\t\t\t<p>${inline(s.text)}</p>
\t\t\t\t\t</div>`).join('\n\t\t\t\t\t');
  return `<section class="section section--forest" id="how" aria-labelledby="how-title">
\t\t\t<div class="wrap">
\t\t\t\t<div class="section-head">
\t\t\t\t\t<p class="eyebrow">How I work</p>
\t\t\t\t\t<h2 id="how-title">${emph(c.title)}</h2>
${text(c.lead) ? `\t\t\t\t\t<p class="lead">${esc(c.lead)}</p>\n` : ''}\t\t\t\t</div>
\t\t\t\t<div class="steps steps--3">
\t\t\t\t\t${steps}
\t\t\t\t</div>
${text(c.pull) ? `\t\t\t\t<p class="pull">${esc(c.pull)}</p>\n` : ''}\t\t\t</div>
\t\t</section>`;
}

function workSection(c, ctx) {
  const cards = ctx.projects.map((p) => caseCard(p, ctx));
  if (text(c.ctaTitle)) {
    cards.push(`<article class="case-card case-card--cta reveal">
\t\t\t\t\t<div class="case-card__body">
\t\t\t\t\t\t<span class="tag">Your page next?</span>
\t\t\t\t\t\t<h3>${esc(c.ctaTitle)}</h3>
${text(c.ctaText) ? `\t\t\t\t\t\t<p>${esc(c.ctaText)}</p>\n` : ''}\t\t\t\t\t\t<a class="btn btn--primary" href="#audit" data-cta="work_audit" data-cta-type="audit">${esc(get(ctx.pages, 'home', 'hero', 'button') || 'Get my free audit')} ${ARROW}</a>
\t\t\t\t\t</div>
\t\t\t\t</article>`);
  }
  return `<section class="section" id="work" aria-labelledby="work-title">
\t\t\t<div class="wrap">
\t\t\t\t<div class="section-head">
\t\t\t\t\t<p class="eyebrow">Selected work</p>
\t\t\t\t\t<h2 id="work-title">${emph(c.title)}</h2>
${text(c.lead) ? `\t\t\t\t\t<p class="lead">${esc(c.lead)}</p>\n` : ''}\t\t\t\t</div>
\t\t\t\t<div class="grid grid--3">
\t\t\t\t${cards.join('\n\t\t\t\t')}
\t\t\t\t</div>
\t\t\t</div>
\t\t</section>`;
}

function proofSection(ctx) {
  const picks = ctx.reviews.slice(0, 3);
  if (!picks.length) return '';
  const figures = picks.map((r, i) => {
    const s = stars(r.stars);
    return `<figure class="quote" style="margin:${i ? '1.5rem 0 0' : '0'}">
\t\t\t\t\t\t<div class="stars" role="img" aria-label="${s.label}" style="margin-bottom:.75rem">${s.html}</div>
\t\t\t\t\t\t<blockquote style="margin:0"><p>${esc(r.quote)}</p></blockquote>
\t\t\t\t\t\t<footer><strong>${esc(r.name)}</strong>${text(r.source) ? ` <span class="tag">${esc(r.source)}</span>` : ''}</footer>
\t\t\t\t\t</figure>`;
  }).join('\n\t\t\t\t\t');
  return `<section class="section section--deep" id="proof" aria-labelledby="proof-title">
\t\t\t<div class="wrap wrap--narrow">
\t\t\t\t<p class="eyebrow">What clients say</p>
\t\t\t\t<h2 id="proof-title" class="visually-hidden">${picks.length > 1 ? 'Client reviews' : 'A client review'}</h2>
\t\t\t\t${figures}
\t\t\t</div>
\t\t</section>`;
}

function notesSection(c, ctx) {
  const cards = ctx.notes.slice(0, 3).map((n) => noteCard(n, 0, 'trust_studies/articles/'));
  return `<section class="section" id="notes" aria-labelledby="notes-title">
\t\t\t<div class="wrap">
\t\t\t\t<div class="section-head">
\t\t\t\t\t<p class="eyebrow">Field notes</p>
\t\t\t\t\t<h2 id="notes-title">${emph(c.title)}</h2>
\t\t\t\t</div>
\t\t\t\t<div class="grid grid--3">
\t\t\t\t${cards.join('\n\t\t\t\t')}
\t\t\t\t</div>
\t\t\t\t<p style="margin-top:1.75rem"><a class="link-arrow" href="trust_studies/index.html" data-cta="notes_all" data-cta-type="field_note">All field notes ${ARROW}</a></p>
\t\t\t</div>
\t\t</section>`;
}

function aboutSection(c) {
  return `<section class="section section--deep" id="about" aria-labelledby="about-title">
\t\t\t<div class="wrap wrap--narrow">
\t\t\t\t<div class="about">
\t\t\t\t\t<div class="about__mark about__mark--photo"><img src="public/images/samuel-isola-320.webp" srcset="public/images/samuel-isola-320.webp 320w, public/images/samuel-isola-480.webp 480w" sizes="176px" width="320" height="320" loading="lazy" decoding="async" alt="Samuel Isola, front-end developer and conversion researcher"></div>
\t\t\t\t\t<div>
\t\t\t\t\t\t<p class="eyebrow">About</p>
\t\t\t\t\t\t<h2 id="about-title">${esc(c.title)}</h2>
\t\t\t\t\t\t<p class="prose" style="margin-top:1rem">${inline(c.first)}</p>
${text(c.second) ? `\t\t\t\t\t\t<p class="prose">${inline(c.second)}</p>\n` : ''}\t\t\t\t\t\t<p style="margin-top:1rem"><a class="link-arrow" href="${cvHref(0)}" download data-cta="about_cv" data-cta-type="cv">Download my CV ${ARROW}</a></p>
\t\t\t\t\t</div>
\t\t\t\t</div>
\t\t\t</div>
\t\t</section>`;
}

function faqSection(c) {
  const items = (c.items || []).map((q) => `<details><summary>${esc(q.q)}</summary><div class="faq__a">${blocks(q.a)}</div></details>`).join('\n\t');
  return `<section class="section" id="faq" aria-labelledby="faq-title">
\t\t\t<div class="wrap wrap--narrow">
\t\t\t\t<div class="section-head">
\t\t\t\t\t<p class="eyebrow">Questions</p>
\t\t\t\t\t<h2 id="faq-title">${esc(c.title)}</h2>
\t\t\t\t</div>
<div class="faq">
\t${items}
</div>
\t\t\t</div>
\t\t</section>`;
}

function auditSection(c, ctx) {
  const checks = (c.checks || []).map((l) => `<li>${esc(l.text)}</li>`).join('\n\t\t\t\t\t\t');
  const wa = whatsappLink(get(ctx.site, 'contact', 'whatsapp'), c.whatsappText);
  const alt = wa
    ? `
\t\t\t\t\t<div class="form__alt">
\t\t\t\t\t\t<span>Prefer to chat?</span>
\t\t\t\t\t\t<a class="btn btn--forest btn--sm" href="${attr(wa)}" target="_blank" rel="noopener" data-cta="audit_alt" data-cta-type="whatsapp"><span class="ico ico--chat" aria-hidden="true"></span> Message me on WhatsApp</a>
\t\t\t\t\t</div>`
    : '';
  return `<section class="section section--deep" id="audit" aria-labelledby="audit-title">
\t\t\t<div class="wrap audit">
\t\t\t\t<div>
\t\t\t\t\t<p class="eyebrow">Free audit</p>
\t\t\t\t\t<h2 id="audit-title">${emph(c.title)}</h2>
${text(c.lead) ? `\t\t\t\t\t<p class="lead" style="margin-top:1rem">${esc(c.lead)}</p>\n` : ''}${checks ? `\t\t\t\t\t<ul class="checklist" role="list">\n\t\t\t\t\t\t${checks}\n\t\t\t\t\t</ul>\n` : ''}\t\t\t\t</div>
\t\t\t\t<div class="form-card">
\t\t\t\t\t<form class="form" id="audit-form" action="${FORM_ACTION}" method="POST" novalidate data-audit-form data-form-id="audit" data-thanks="thank-you.html">
\t\t\t\t\t\t<div class="field">
\t\t\t\t\t\t\t<label class="field__label" for="name">Your name</label>
\t\t\t\t\t\t\t<input class="input" id="name" name="name" type="text" autocomplete="name" required aria-describedby="name-error">
\t\t\t\t\t\t\t<p class="field__error" id="name-error" aria-live="polite"></p>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<div class="field">
\t\t\t\t\t\t\t<label class="field__label" for="email">Email <small>(I'll send your audit here)</small></label>
\t\t\t\t\t\t\t<input class="input" id="email" name="email" type="email" autocomplete="email" inputmode="email" required aria-describedby="email-error">
\t\t\t\t\t\t\t<p class="field__error" id="email-error" aria-live="polite"></p>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<div class="field">
\t\t\t\t\t\t\t<label class="field__label" for="page_url">Link to your page</label>
\t\t\t\t\t\t\t<input class="input" id="page_url" name="page_url" type="text" inputmode="url" autocomplete="url" placeholder="www.yourbusiness.com" required aria-describedby="page_url-error">
\t\t\t\t\t\t\t<p class="field__error" id="page_url-error" aria-live="polite"></p>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<div class="field">
\t\t\t\t\t\t\t<label class="field__label" for="goal">What do you want more of?</label>
\t\t\t\t\t\t\t<select class="input" id="goal" name="goal">
\t\t\t\t\t\t\t\t<option value="enquiries">Enquiries</option>
\t\t\t\t\t\t\t\t<option value="orders">Orders</option>
\t\t\t\t\t\t\t\t<option value="bookings">Bookings</option>
\t\t\t\t\t\t\t\t<option value="signups">Sign-ups</option>
\t\t\t\t\t\t\t\t<option value="not-sure">Not sure yet</option>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<input class="hp" type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">
\t\t\t\t\t\t<input type="hidden" name="_subject" value="New audit request from The Trust Researcher site">
\t\t\t\t\t\t<p class="form__status" role="status"></p>
\t\t\t\t\t\t<button class="btn btn--primary btn--block" type="submit">Send me my free audit</button>
${text(c.hint) ? `\t\t\t\t\t\t<p class="field__hint">${esc(c.hint)}</p>\n` : ''}\t\t\t\t\t</form>${alt}
\t\t\t\t</div>
\t\t\t</div>
\t\t</section>`;
}

export function homePage(content) {
  const ctx = makeCtx(content);
  const h = get(ctx.pages, 'home') || {};
  const seo = get(ctx.seo, 'pages', 'home') || {};
  const title = text(seo.title) || BRAND.name;
  const headHtml = head({
    depth: 0,
    title,
    description: seo.description,
    url: `${ctx.base}/`,
    image: seo.image,
    imageAlt: seo.imageAlt,
    ld: homeLd(ctx),
    base: ctx.base,
  });
  const main = `<main id="main">

\t\t${[
    heroSection(h.hero || {}, ctx),
    problemSection(h.problem || {}, ctx),
    howSection(h.how || {}),
    workSection(h.work || {}, ctx),
    proofSection(ctx),
    notesSection(h.notes || {}, ctx),
    aboutSection(h.about || {}),
    faqSection(h.faq || {}),
    auditSection(h.audit || {}, ctx),
  ].filter(Boolean).join('\n\n\t\t')}

\t</main>`;
  return page({ depth: 0, bodyType: 'home', headHtml, main, footerHtml: footer({ depth: 0, site: ctx.site, waText: ctx.waText, year: ctx.year }), lang: 'en' }).replace('<body data-page-type="home">', '<body data-page-type="home" data-page="home">');
}

function projectLd(p, ctx, url, image) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: `${p.name}: landing page case study`,
    url,
    about: text(p.description) || p.lead,
    creator: { '@type': 'Person', name: BRAND.person, url: `${ctx.base}/` },
    ...(image ? { image } : {}),
  };
}

const scoreBand = (n) => (n >= 90 ? 'good' : n >= 50 ? 'ok' : 'low');

function scoreGroup(label, row, keys, note) {
  const cells = keys.map(([key, name]) => (Number.isFinite(row[key]) ? `<div class="score" data-band="${scoreBand(row[key])}"><b>${row[key]}</b><span>${name}</span></div>` : '')).filter(Boolean);
  if (!cells.length) return '';
  const extra = text(note) ? `\n\t\t\t\t\t\t<p class="muted small" style="margin-top:.75rem">${esc(note)}</p>` : '';
  return `<h3>${label}</h3>\n\t\t\t\t\t\t<div class="scores">${cells.join('')}</div>${extra}`;
}

export function projectPage(content, slug) {
  const ctx = makeCtx(content);
  const list = ctx.projects;
  const at = list.findIndex((p) => p.slug === slug);
  if (at < 0) return null;
  const p = list[at];
  const url = `${ctx.base}/projects/${p.slug}.html`;
  const img = heroImage(p.images?.[0], ctx, 1);
  const title = `${p.name}: case study | ${BRAND.name}`;
  const description = text(p.description) || p.lead;
  const headHtml = head({ depth: 1, title, description, url, type: 'article', image: img?.abs, imageAlt: img?.alt, ld: projectLd(p, ctx, url, img?.abs), base: ctx.base });
  const next = list.length > 1 ? list[(at + 1) % list.length] : null;
  const typeLine = text(p.typeLine) || p.kind;
  const liveHost = text(p.liveUrl) ? text(p.liveUrl).replace(/^https?:\/\//i, '').replace(/\/+$/, '') : '';
  const facts = [
    text(p.role) && `<div><dt>My role</dt><dd>${esc(p.role)}</dd></div>`,
    `<div><dt>Type</dt><dd>${esc(typeLine)}</dd></div>`,
    liveHost && `<div><dt>Live page</dt><dd><a class="text-link" href="${attr(p.liveUrl)}" target="_blank" rel="noopener">${esc(liveHost)}${EXT}</a></dd></div>`,
  ].filter(Boolean).join('\n\t\t\t\t\t\t');
  const captions = lines(p.shotCaptions);
  const shots = (p.shots || []).map((s, i) => {
    const sh = heroImage(s, ctx, 1);
    return `<figure class="shot"><img src="${attr(sh.src)}" width="${sh.width}" height="${sh.height}" loading="lazy" decoding="async" alt="${attr(sh.alt)}">${captions[i] ? `<figcaption>${esc(captions[i])}</figcaption>` : ''}</figure>`;
  }).join('');
  const keys = (pre) => [[`${pre}Perf`, 'Performance'], [`${pre}Access`, 'Accessibility'], [`${pre}Best`, 'Best practices'], [`${pre}Seo`, 'SEO']];
  const mobile = scoreGroup('Mobile', p, keys('m'), p.mNote);
  const desktop = scoreGroup('Desktop', p, keys('d'), p.dNote);
  const results = `<section class="prose results" aria-labelledby="results-title">
\t\t\t\t\t\t<h2 id="results-title">Results so far</h2>
\t\t\t\t\t\t${[mobile, desktop].filter(Boolean).join('\n\t\t\t\t\t\t')}
\t\t\t\t\t\t<div class="callout" style="margin-top:1.75rem">
\t\t\t\t\t\t\t<p><strong>Conversion results:</strong> ${inline(p.conversion)}</p>
\t\t\t\t\t\t</div>
\t\t\t\t\t</section>`;
  const main = `<main id="main">
\t\t<section class="page-hero">
\t\t\t<div class="wrap">
\t\t\t\t<nav aria-label="Breadcrumb"><ol class="crumbs">
\t\t\t\t\t<li><a href="../index.html">Home</a></li>
\t\t\t\t\t<li><a href="../index.html#work">Work</a></li>
\t\t\t\t\t<li aria-current="page">${esc(p.name)}</li>
\t\t\t\t</ol></nav>
\t\t\t\t<p class="eyebrow" style="margin-top:1.5rem">${esc(p.tag)} · ${esc(p.kind)}</p>
\t\t\t\t<h1>${esc(p.name)}</h1>
\t\t\t\t<p class="lead">${esc(p.lead)}</p>
\t\t\t\t<dl class="meta">
\t\t\t\t\t${facts}
\t\t\t\t</dl>
${img ? `\t\t\t\t<figure class="shot"><img src="${attr(img.src)}" width="${img.width}" height="${img.height}" fetchpriority="high" alt="${attr(img.alt)}"></figure>\n` : ''}\t\t\t</div>
\t\t</section>
\t\t<div class="section" style="padding-top:clamp(2rem,4vw,3rem)">
\t\t\t<div class="wrap wrap--narrow">
\t\t\t\t<section class="prose">
\t\t\t\t\t<h2>The brief</h2>
${blocks(p.brief)}
\t\t\t\t</section>
\t\t\t\t<section class="prose">
\t\t\t\t\t<h2>What I did</h2>
${blocks(p.did)}
\t\t\t\t</section>
${text(p.pull) ? `\t\t\t\t<p class="pull">${esc(p.pull)}</p>\n` : ''}${shots ? `\t\t\t\t<div class="shots">${shots}</div>\n` : ''}\t\t\t\t${results}
\t\t\t</div>
\t\t\t<div class="wrap wrap--narrow" style="margin-top:clamp(2.5rem,5vw,4rem)">
\t\t\t${ctaBand({ depth: 1, title: 'Want a page built with this same care?', text: "Send me the link to your page. I'll tell you the 3 things I'd fix first, free.", cta: 'case_band' })}

\t\t\t\t<div class="pager">
\t\t\t\t\t<a class="link-arrow link-arrow--back" href="../index.html#work">All work ${ARROW}</a>
${next ? `\t\t\t\t\t<a class="link-arrow" href="${attr(next.slug)}.html">Next: ${esc(text(next.shortName) || next.name)} ${ARROW}</a>\n` : ''}\t\t\t\t</div>
\t\t\t</div>
\t\t</div>
\t</main>`;
  return page({ depth: 1, bodyType: 'case_study', headHtml, main, footerHtml: footer({ depth: 1, site: ctx.site, waText: ctx.waText, year: ctx.year }) })
    .replace('<body data-page-type="case_study">', `<body data-page-type="case_study" data-page="${attr(p.slug)}" data-item="${attr(p.id)}">`);
}

export function notesIndexPage(content) {
  const ctx = makeCtx(content);
  const top = get(ctx.pages, 'notes', 'top') || {};
  const seo = get(ctx.seo, 'pages', 'notes') || {};
  const url = `${ctx.base}/trust_studies/`;
  const title = text(seo.title) || `Field notes | ${BRAND.name}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Field notes',
    url,
    description: 'Short research notes on why visitors hesitate before they trust a business.',
    isPartOf: { '@type': 'WebSite', name: BRAND.name, url: `${ctx.base}/` },
    author: { '@type': 'Person', name: BRAND.person },
  };
  const headHtml = head({ depth: 1, title, description: seo.description, url, image: seo.image, imageAlt: seo.imageAlt, ld, base: ctx.base });
  const cards = ctx.notes.map((n) => noteCard(n, 1, 'articles/'));
  const main = `<main id="main">
\t\t<section class="page-hero">
\t\t\t<div class="wrap">
\t\t\t\t<nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="../index.html">Home</a></li><li aria-current="page">Field notes</li></ol></nav>
\t\t\t\t<p class="eyebrow" style="margin-top:1.5rem">Field notes</p>
\t\t\t\t<h1>${emph(top.title)}</h1>
${text(top.lead) ? `\t\t\t\t<p class="lead">${esc(top.lead)}</p>\n` : ''}\t\t\t</div>
\t\t</section>
\t\t<section class="section" style="padding-top:clamp(2rem,4vw,3rem)">
\t\t\t<div class="wrap">
\t\t\t\t<div class="grid grid--3">
\t\t\t\t${cards.join('\n\t\t\t\t')}
\t\t\t\t</div>
\t\t\t</div>
\t\t\t<div class="wrap wrap--narrow" style="margin-top:clamp(2.5rem,5vw,4rem)">
\t\t\t${ctaBand({ depth: 1, title: 'Want a note written about your page?', text: "Send me the link. I'll tell you the 3 things I'd fix first, free.", cta: 'notes_band' })}
\t\t\t</div>
\t\t</section>
\t</main>`;
  return page({ depth: 1, bodyType: 'field_notes_index', headHtml, main, footerHtml: footer({ depth: 1, site: ctx.site, waText: ctx.waText, year: ctx.year }) })
    .replace('<body data-page-type="field_notes_index">', '<body data-page-type="field_notes_index" data-page="field-notes">');
}

export function notePage(content, slug) {
  const ctx = makeCtx(content);
  const list = ctx.notes;
  const n = list.find((x) => x.slug === slug);
  if (!n || n.byHand) return null;
  const url = `${ctx.base}/trust_studies/articles/${n.slug}.html`;
  const img = heroImage(n.images?.[0], ctx, 2);
  const title = `${n.title} | ${BRAND.name}`;
  const description = text(n.description) || n.summary;
  const lead = text(n.lead) || n.summary;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: n.title,
    description,
    ...(img ? { image: img.abs } : {}),
    author: { '@type': 'Person', name: BRAND.person, url: `${ctx.base}/` },
    publisher: { '@type': 'Person', name: BRAND.person },
    mainEntityOfPage: url,
  };
  const headHtml = head({ depth: 2, title, description, url, type: 'article', image: img?.abs, imageAlt: img?.alt, ld, base: ctx.base });
  const more = list.filter((x) => x.slug !== n.slug).slice(0, 2).map((x) => noteCard(x, 2, ''));
  const moreHtml = more.length
    ? `
\t\t\t\t<aside aria-labelledby="more-title" style="margin-top:clamp(2.5rem,5vw,4rem)">
\t\t\t\t\t<p class="eyebrow" id="more-title">Keep reading</p>
\t\t\t\t\t<div class="grid">
\t\t\t\t${more.join('\n\t\t\t\t')}
\t\t\t\t\t</div>
\t\t\t\t</aside>`
    : '';
  const body = blocks(n.body);
  const main = `<main id="main">
\t\t<article>
\t\t\t<section class="page-hero">
\t\t\t\t<div class="wrap wrap--narrow">
\t\t\t\t\t<nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="../../index.html">Home</a></li><li><a href="../index.html">Field notes</a></li><li aria-current="page">${esc(n.minutes)} min read</li></ol></nav>
\t\t\t\t\t<p class="eyebrow" style="margin-top:1.5rem">Field note</p>
\t\t\t\t\t<h1>${esc(n.title)}</h1>
\t\t\t\t\t<p class="lead">${esc(lead)}</p>
\t\t\t\t\t<p class="byline"><span>By ${BRAND.person}, ${BRAND.name}</span><span aria-hidden="true">·</span><span>${esc(n.minutes)} min read</span></p>
${img ? `\t\t\t\t\t<figure class="figure" style="margin-bottom:0"><img src="${attr(img.src)}" width="${img.width}" height="${img.height}" fetchpriority="high" alt="${attr(img.alt)}"></figure>\n` : ''}\t\t\t\t</div>
\t\t\t</section>
\t\t\t<div class="section" style="padding-top:clamp(2rem,4vw,3rem)">
\t\t\t\t<div class="wrap wrap--narrow">
${body ? `\t\t\t\t\t<div class="prose">\n${body}\n\t\t\t\t\t</div>\n` : ''}\t\t\t\t</div>
\t\t\t\t<div class="wrap wrap--narrow" style="margin-top:clamp(2.5rem,5vw,4rem)">
\t\t\t\t${ctaBand({ depth: 2, title: 'Want to see where your own page loses people?', text: "Send me the link. I'll tell you the 3 things I'd fix first, free.", cta: 'note_band' })}${moreHtml}
\t\t\t\t</div>
\t\t\t</div>
\t\t</article>
\t</main>`;
  return page({ depth: 2, bodyType: 'field_note', headHtml, main, footerHtml: footer({ depth: 2, site: ctx.site, waText: ctx.waText, year: ctx.year }) })
    .replace('<body data-page-type="field_note">', `<body data-page-type="field_note" data-page="${attr(n.slug)}" data-item="${attr(n.id)}">`);
}

export function sitemapUrls(content) {
  const ctx = makeCtx(content);
  return [
    { loc: `${ctx.base}/`, priority: '1.0' },
    ...ctx.projects.map((p) => ({ loc: `${ctx.base}/projects/${p.slug}.html`, priority: '0.8' })),
    { loc: `${ctx.base}/trust_studies/`, priority: '0.7' },
    ...ctx.notes.map((n) => ({ loc: `${ctx.base}/trust_studies/articles/${n.slug}.html`, priority: '0.7' })),
  ];
}

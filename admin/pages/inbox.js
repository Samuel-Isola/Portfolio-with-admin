import { html, setHtml, on } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, copyText } from '../core/ui.js';
import { makerLink, replyLinks } from '../core/contact-ui.js';
import { ago, dateTime } from '../core/format.js';
import { FEATURES, TIER_LABEL, tierFor } from '../../shared/plans.js';

const TYPE_LABEL = { order: 'Order', bulk: 'Bulk order', enquiry: 'Enquiry' };
const PREFERS = { whatsapp: 'WhatsApp', call: 'a phone call', sms: 'a text message', email: 'email' };
const FILTERS = [['new', 'New'], ['replied', 'Replied'], ['done', 'Done'], ['all', 'All']];

export default async function inbox(page, ctx) {
  const { store, access, kit } = ctx;

  if (!access.can('inbox')) {
    const url = store.site.forms?.formsUrl;
    const tier = TIER_LABEL[tierFor('inbox')];
    setHtml(page, html`
      <section class="card stack">
        <h2 class="h2">Your form messages</h2>
        <p class="small">On your plan, orders and enquiries from the site go to your form tool.</p>
        ${url ? html`<a class="btn btn-primary" href="${url}" target="_blank" rel="noopener">${icon('external', 18)} Open form responses</a>`
          : html`<p class="small muted">${access.isOwner ? html`Add your form responses link in <a href="#/site">Site info</a> to open it from here.` : 'The owner can add the form responses link in Site info.'}</p>`}
      </section>
      <section class="card card-soft stack">
        <div class="row"><span class="tag t-growth">${icon('lock', 11)} ${tier}</span></div>
        <h2 class="h2">Get messages here instead</h2>
        <p class="small">${FEATURES.inbox.adds} Each message shows the item and size at the top, so you can answer in seconds.</p>
        ${access.isOwner ? makerLink(store, { text: access.upgradeText('inbox'), subject: `Moving to ${tier}`, label: `Ask about ${tier}` }) : ''}
      </section>`);
    return;
  }

  const list = await store.inbox({ fresh: true });
  if (!ctx.alive) return;
  const state = { filter: ctx.query.get('f') || (list.some((m) => m.status === 'new') ? 'new' : 'all') };

  const head = (m) => [m.item, m.size && `Size ${m.size}`, m.qty > 1 && `${m.qty} pieces`].filter(Boolean).join(' · ') || TYPE_LABEL[m.type] || 'Message';
  const first = (name) => String(name || '').split(/\s+/)[0] || 'there';
  const replyText = (m) => {
    const biz = store.settings.name;
    if (m.item) return `Hi ${first(m.name)}, thanks for your ${m.type === 'bulk' ? 'bulk order enquiry' : 'order'} at ${biz}: ${head(m)}.${m.message ? `\n\n> ${m.message}` : ''}\n\n`;
    return `Hi ${first(m.name)}, thanks for your message to ${biz}.${m.message ? `\n\n> ${m.message}` : ''}\n\n`;
  };

  const draw = () => {
    const counts = Object.fromEntries(FILTERS.map(([k]) => [k, k === 'all' ? list.length : list.filter((m) => (m.status || 'new') === k).length]));
    const rows = list.filter((m) => state.filter === 'all' || (m.status || 'new') === state.filter);
    setHtml(page, html`
      <div class="chips" role="group" aria-label="Filter messages">${FILTERS.map(([k, label]) => html`<button type="button" class="chip" data-filter="${k}" aria-pressed="${state.filter === k}">${label} <span class="n">${counts[k]}</span></button>`)}</div>
      ${rows.length ? html`<div class="stack-sm">${rows.map((m) => html`
        <article class="card msg-card ${m.status === 'new' ? 'is-new' : ''}" aria-label="${head(m)} from ${m.name || 'someone'}">
          <div class="row between"><span class="tag">${TYPE_LABEL[m.type] || 'Message'}</span><span class="tiny muted" title="${dateTime(m.createdAt)}">${ago(m.createdAt)}</span></div>
          <h2 class="h2">${head(m)}</h2>
          <p class="small"><strong>${m.name || 'No name'}</strong>${m.company ? ` · ${m.company}` : ''}${m.phone ? html` · <button type="button" class="linkish" data-act="copy" data-v="${m.phone}" title="Copy number">${m.phone}</button>` : ''}${m.email ? html` · <button type="button" class="linkish" data-act="copy" data-v="${m.email}" title="Copy email">${m.email}</button>` : ''}</p>
          ${m.prefers ? html`<p class="tiny muted">Prefers ${PREFERS[m.prefers] || m.prefers}</p>` : ''}
          ${m.message ? html`<blockquote class="quote">${m.message}</blockquote>` : ''}
          <div class="row-wrap">
            ${replyLinks(m, { text: replyText(m), subject: `Re: ${head(m)}`, id: m.id })}
            ${m.status !== 'done' ? html`<button type="button" class="btn btn-sm" data-act="status" data-id="${m.id}" data-s="done">${icon('check', 16)} Done</button>`
              : html`<button type="button" class="btn btn-sm btn-ghost" data-act="status" data-id="${m.id}" data-s="new">Move back to new</button>`}
            ${m.handledBy && m.status !== 'new' ? html`<span class="tiny muted end">${m.status === 'done' ? 'Done' : 'Replied'} by ${m.handledBy}</span>` : ''}
          </div>
        </article>`)}</div>`
      : html`<div class="card empty">${icon('inbox', 32)}<p class="h2">${state.filter === 'new' ? 'You’re all caught up' : 'Nothing here'}</p><p class="small">New orders and enquiries from the site land here.</p></div>`}`);
  };
  draw();

  const find = (id) => list.find((m) => m.id === id);
  const setStatus = async (m, status, undoTo) => {
    await store.updateInbox(m, { status });
    draw();
    if (undoTo) toast(status === 'done' ? 'Marked done.' : 'Marked replied.', { action: { label: 'Undo', run: async () => { await store.updateInbox(m, { status: undoTo }); draw(); } } });
  };

  ctx.act({
    reply: (b) => {
      const m = find(b.dataset.id);
      window.open(b.href, '_blank', 'noopener');
      if ((m.status || 'new') === 'new') setStatus(m, 'replied', 'new');
    },
    status: (b) => { const m = find(b.dataset.id); setStatus(m, b.dataset.s, m.status || 'new'); },
    copy: async (b) => { if (await copyText(b.dataset.v)) toast(b.dataset.v.includes('@') ? 'Email copied.' : 'Number copied.'); },
  });
  return on(page, 'click', '[data-filter]', (b) => { state.filter = b.dataset.filter; draw(); });
}

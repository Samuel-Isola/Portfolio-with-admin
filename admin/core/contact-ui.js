import { html } from './dom.js';
import { icon } from './icons.js';
import { bestContact, channelsFor, contactHref, CHANNEL_ICON } from '../../shared/contact.js';

export function makerLink(store, { text = '', subject = '', label = '', cls = 'btn', size = 18 } = {}) {
  const c = bestContact(store.maker, { text, subject });
  if (!c) return '';
  return html`<a class="${cls}" href="${c.href}" target="_blank" rel="noopener" title="${c.label}">${icon(c.icon, size)} ${label || c.label}</a>`;
}

const REPLY_LABEL = { whatsapp: 'Reply on WhatsApp', call: 'Call', sms: 'Text', email: 'Email' };

export function replyLinks(person, { text = '', subject = '', id = '' } = {}) {
  const list = channelsFor(person);
  return html`${list.map((ch, i) => html`<a class="btn btn-sm ${i === 0 ? 'btn-primary' : ''}" href="${contactHref(ch, person, { text, subject })}" target="_blank" rel="noopener" data-act="reply" data-id="${id}">${icon(CHANNEL_ICON[ch], 16)} ${REPLY_LABEL[ch]}</a>`)}`;
}

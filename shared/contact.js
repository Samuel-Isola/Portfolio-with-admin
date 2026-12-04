export const CHANNELS = ['whatsapp', 'call', 'sms', 'email'];

export const CHANNEL_LABEL = { whatsapp: 'WhatsApp', call: 'Phone call', sms: 'Text message (SMS)', email: 'Email' };
export const CHANNEL_OPTIONS = CHANNELS.map((value) => ({ value, label: CHANNEL_LABEL[value] }));
export const CHANNEL_ICON = { whatsapp: 'chat', call: 'phone', sms: 'sms', email: 'mail' };

const digits = (v) => String(v || '').replace(/\D/g, '');

const needs = { whatsapp: (p) => digits(p.whatsapp || p.phone), call: (p) => digits(p.phone), sms: (p) => digits(p.phone), email: (p) => p.email };

export function channelsFor(person = {}) {
  const have = CHANNELS.filter((c) => needs[c](person));
  const first = person.prefers || person.main;
  return first && have.includes(first) ? [first, ...have.filter((c) => c !== first)] : have;
}

export function contactHref(channel, person = {}, { text = '', subject = '' } = {}) {
  const enc = encodeURIComponent;
  switch (channel) {
    case 'whatsapp': return `https://wa.me/${digits(person.whatsapp || person.phone)}${text ? `?text=${enc(text)}` : ''}`;
    case 'call': return `tel:+${digits(person.phone)}`;
    case 'sms': return `sms:+${digits(person.phone)}${text ? `?body=${enc(text)}` : ''}`;
    case 'email': {
      const q = [subject && `subject=${enc(subject)}`, text && `body=${enc(text)}`].filter(Boolean).join('&');
      return `mailto:${person.email}${q ? `?${q}` : ''}`;
    }
    default: return '';
  }
}

export function contactLabel(channel, name) {
  const who = name || 'them';
  return { whatsapp: `Message ${who} on WhatsApp`, call: `Call ${who}`, sms: `Text ${who}`, email: `Email ${who}` }[channel] || `Contact ${who}`;
}

export function bestContact(person, message) {
  const channel = channelsFor(person)[0];
  if (!channel) return null;
  return { channel, href: contactHref(channel, person, message), label: contactLabel(channel, person.name), icon: CHANNEL_ICON[channel] };
}

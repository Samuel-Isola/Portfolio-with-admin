const cap = (s) => `${s[0].toUpperCase()}${s.slice(1)}`;
const optionValue = (o) => (o && typeof o === 'object' ? o.value : o);

export function sampleValue(f, i = 0, now = Date.now()) {
  const cut = (v) => (f.max && typeof v === 'string' ? v.slice(0, f.max) : v);
  const opts = (f.options || []).map(optionValue);
  if (f.sample !== undefined) return typeof f.sample === 'string' && i > 0 ? `${f.sample}-${i + 1}` : f.sample;
  switch (f.type) {
    case 'text': return cut(i === 0 && f.placeholder ? f.placeholder : `${f.label} ${i + 1}`);
    case 'textarea': return cut(i === 0 && f.placeholder ? f.placeholder : `A short sample of the ${f.label.toLowerCase()} for item ${i + 1}.`);
    case 'money': return (i + 1) * 2500;
    case 'number': return i + 1;
    case 'select': return opts.length ? opts[i % opts.length] : '';
    case 'tags': return opts.length ? opts.slice(0, 2) : ['Sample'];
    case 'toggle': return /sold/i.test(f.label) ? i === 2 : false;
    case 'url': return 'https://example.com';
    case 'email': return 'hello@example.com';
    case 'phone': return '15550100100';
    case 'date': return new Date(now + i * 86400000).toISOString().slice(0, 10);
    case 'images': return [];
    case 'list': return [0, 1].map((n) => Object.fromEntries(Object.entries(f.fields).map(([k, sub]) => [k, sampleValue(sub, n, now)])));
    default: return `${f.label} ${i + 1}`;
  }
}

export function sampleEntry(t, i = 0, now = Date.now()) {
  const fields = Object.fromEntries(Object.entries(t.fields).map(([k, f]) => [k, sampleValue(f, i, now)]));
  const title = t.fields[t.title];
  if (title) fields[t.title] = i === 0 && title.placeholder ? title.placeholder : `${cap(t.one)} ${i + 1}`;
  return fields;
}

export function samplePage(p, now = Date.now()) {
  return Object.fromEntries(Object.entries(p.sections).map(([sk, s]) => [sk, Object.fromEntries(Object.entries(s.fields).map(([k, f]) => [k, sampleValue({ ...f, placeholder: f.placeholder || f.label }, 0, now)]))]));
}

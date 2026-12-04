import { types, pages, typeKeys } from '../shared/schema.js';

export const photo = { id: 'site/a', w: 1600, h: 2000, alt: 'A described photo', focus: { x: 0.5, y: 0.25 } };
export const mainType = typeKeys[0];
export const otherType = typeKeys[1] || null;
export const pageKeys = Object.keys(pages);
export const otherPage = pageKeys.find((k) => k !== 'home') || null;

const optionValue = (o) => (o && typeof o === 'object' ? o.value : o);

export function valueFor(field) {
  if (field.sample !== undefined) return field.sample;
  switch (field.type) {
    case 'text': case 'textarea': return 'Sample text'.slice(0, field.max || 100);
    case 'url': return 'https://example.com';
    case 'email': return 'sample@example.com';
    case 'phone': return '2348000000000';
    case 'money': return 1000;
    case 'number': return 1;
    case 'date': return '2026-01-01';
    case 'select': return optionValue(field.options?.[0]) ?? '';
    case 'tags': return field.options?.length ? [optionValue(field.options[0])] : ['sample'];
    case 'toggle': return false;
    case 'images': return [photo];
    case 'list': return [Object.fromEntries(Object.entries(field.fields).map(([k, f]) => [k, valueFor(f)]))];
    default: return 'Sample text';
  }
}

export const goodEntry = (typeKey = mainType, over = {}) => ({
  id: 'i1',
  status: 'live',
  ...Object.fromEntries(Object.entries(types[typeKey].fields).map(([k, f]) => [k, valueFor(f)])),
  ...over,
});

export const goodPages = () => Object.fromEntries(Object.entries(pages).map(([pk, p]) => [pk, Object.fromEntries(Object.entries(p.sections).map(([sk, s]) => [sk, Object.fromEntries(Object.entries(s.fields).map(([k, f]) => [k, valueFor(f)]))]))]));

export const titleKey = (typeKey = mainType) => types[typeKey].title;
export const imageKey = (typeKey = mainType) => (types[typeKey].fields[types[typeKey].image] ? types[typeKey].image : null);

export const brokenEntry = (typeKey = mainType, over = {}) => {
  const img = imageKey(typeKey);
  return goodEntry(typeKey, img && (types[typeKey].fields[img].min || types[typeKey].fields[img].required) ? { [img]: [], ...over } : { [titleKey(typeKey)]: '', ...over });
};

export const withoutId = (e) => { const { id, ...rest } = e; return rest; };

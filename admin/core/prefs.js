export const ACCENTS = [
  { name: 'Blue', hex: '#2350C8' },
  { name: 'Green', hex: '#1F7A45' },
  { name: 'Teal', hex: '#0F766E' },
  { name: 'Purple', hex: '#6D3FC4' },
  { name: 'Rose', hex: '#B4236B' },
  { name: 'Orange', hex: '#C2410C' },
  { name: 'Gold', hex: '#A16207' },
  { name: 'Graphite', hex: '#3F3F46' },
];

export const WALLS = [
  { id: 'none', name: 'None' },
  { id: 'glow', name: 'Soft glow' },
  { id: 'dots', name: 'Dots' },
  { id: 'grid', name: 'Grid' },
  { id: 'waves', name: 'Ripples' },
  { id: 'indigo', name: 'Indigo' },
  { id: 'dusk', name: 'Dusk' },
  { id: 'forest', name: 'Forest' },
  { id: 'photo', name: 'Your photo' },
];

const Look = () => window.KitLook;
export const getLook = () => Look().load();

export function setLook(patch) {
  const next = { ...Look().load(), ...patch };
  Look().save(next);
  Look().apply(next);
  if (next.wall === 'photo') applyWallPhoto();
  return next;
}

export function resetLook() {
  Look().save(Look().DEFAULTS);
  Look().apply(Look().DEFAULTS);
  return Look().DEFAULTS;
}

function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('kit-look', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx(mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const t = db.transaction('files', mode);
    const req = fn(t.objectStore('files'));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}

export const getWallPhoto = () => tx('readonly', (s) => s.get('wall')).catch(() => null);
export const saveWallPhoto = (blob) => tx('readwrite', (s) => (blob ? s.put(blob, 'wall') : s.delete('wall')));

let wallUrl = '';
export async function applyWallPhoto() {
  const blob = await getWallPhoto();
  if (wallUrl) URL.revokeObjectURL(wallUrl);
  wallUrl = blob ? URL.createObjectURL(blob) : '';
  document.documentElement.style.setProperty('--wall-img', wallUrl ? `url("${wallUrl}")` : 'none');
  return !!blob;
}

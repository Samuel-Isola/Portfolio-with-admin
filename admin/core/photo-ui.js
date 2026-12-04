import { html, $ } from './dom.js';
import { dialog } from './ui.js';
import { prepImage } from './photo.js';
import { imageUrl } from '../../shared/cloudinary.js';

export async function uploadPhotos(store, files, { onState = () => {}, prep = {}, library = true } = {}) {
  const done = []; const failed = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    try {
      onState(i, 'Preparing');
      const prepped = await prepImage(file, prep);
      onState(i, 'Uploading 0%');
      const up = await store.upload(prepped, { onProgress: (p) => onState(i, `Uploading ${Math.round(p * 100)}%`) });
      const img = { id: up.id, w: up.w || prepped.w, h: up.h || prepped.h, alt: '', focus: { x: 0.5, y: 0.5 } };
      if (up.src) img.src = up.src;
      done.push(img);
      if (library) store.addMedia({ ...img, bytes: up.bytes || prepped.blob.size, format: up.format || prepped.type.split('/')[1] }).catch(() => {});
      onState(i, prepped.over ? 'Uploaded (still a little large)' : 'Uploaded');
    } catch (e) {
      failed.push({ name: file.name, message: e.message || 'Upload failed' });
      onState(i, 'Failed');
    }
  }
  return { done, failed };
}

export function pickFocus(kit, img, ratio = 0.8) {
  const src = imageUrl(kit.cloudinary.cloudName, img, { w: 1000, crop: 'limit' });
  let focus = { ...(img.focus || { x: 0.5, y: 0.5 }) };
  const pos = () => `--x:${Math.round(focus.x * 100)}%;--y:${Math.round(focus.y * 100)}%`;
  return dialog(html`
    <h2 class="h2">Pick the focus point</h2>
    <p class="small muted">Tap the part that must always show. When the site crops the photo for phones and grids, it keeps this spot in view.</p>
    <div class="focus-pick" data-pick data-css="${pos()}"><img src="${src}" alt="${img.alt || ''}"><span class="focus-dot"></span></div>
    <div class="row"><span class="tiny muted">How it crops:</span>
      <img class="crop-prev" src="${src}" alt="" data-css="--ratio:${ratio};${pos()}">
      <img class="crop-prev crop-sq" src="${src}" alt="" data-css="${pos()}"></div>
    <div class="dlg-foot"><button type="button" class="btn" data-done="">Cancel</button><button type="button" class="btn btn-primary" data-act-focus>Save</button></div>`, {
    label: 'Pick the focus point',
    onMount(d, finish) {
      const pick = $('[data-pick]', d);
      const set = (ev) => {
        const r = pick.querySelector('img').getBoundingClientRect();
        focus = { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) };
        focus = { x: Math.round(focus.x * 100) / 100, y: Math.round(focus.y * 100) / 100 };
        for (const el of d.querySelectorAll('[data-pick], .crop-prev')) {
          el.style.setProperty('--x', `${focus.x * 100}%`);
          el.style.setProperty('--y', `${focus.y * 100}%`);
        }
      };
      pick.addEventListener('click', set);
      $('[data-act-focus]', d).addEventListener('click', () => finish(focus));
    },
  }).then((v) => (v && typeof v === 'object' ? v : null));
}

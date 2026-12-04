import { html, setHtml, on, pickFile } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { ACCENTS, WALLS, getLook, setLook, resetLook, getWallPhoto, saveWallPhoto, applyWallPhoto } from '../core/prefs.js';
import { prepImage } from '../core/photo.js';

const MODES = [['auto', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']];
const RADII = [['sharp', 'Sharp'], ['soft', 'Soft'], ['round', 'Round']];
const DENSITY = [['comfy', 'Roomy'], ['compact', 'Compact']];
const TEXT = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']];

export default async function appearance(page, ctx) {
  const { kit } = ctx;
  const brand = ctx.store?.settings?.brandColor || '';
  const accents = brand && !ACCENTS.some((a) => a.hex.toLowerCase() === brand.toLowerCase())
    ? [{ name: 'Brand', hex: brand }, ...ACCENTS] : ACCENTS;
  let hasPhoto = !!(await getWallPhoto());
  if (!ctx.alive) return;

  const seg = (key, opts, look) => html`<div class="seg" role="group">${opts.map(([v, label]) => html`<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${look[key] === v}">${label}</button>`)}</div>`;

  const draw = () => {
    const look = getLook();
    const custom = !accents.some((a) => a.hex.toLowerCase() === look.accent.toLowerCase());
    setHtml(page, html`
      <p class="small muted">Make the admin yours. This is saved on this device only, so everyone on your team can pick their own look, and it never changes your website.</p>

      <div class="cards">
        <section class="card stack" aria-labelledby="ac-h">
          <h2 class="h2" id="ac-h">Colour</h2>
          <div class="swatches" role="group" aria-labelledby="ac-h">
            ${accents.map((a) => html`<button type="button" class="swatch" data-accent="${a.hex}" data-css="--sw:${a.hex}" aria-pressed="${a.hex.toLowerCase() === look.accent.toLowerCase()}" aria-label="${a.name}" title="${a.name}"></button>`)}
            <label class="swatch swatch-custom" aria-pressed="${custom}" title="Pick any colour"><input type="color" data-custom value="${look.accent}" aria-label="Pick any colour"></label>
          </div>
          <p class="tiny muted">Buttons and highlights use it. Text made from it is adjusted so it stays easy to read.</p>
          <div class="field"><span class="label">Light or dark</span>${seg('mode', MODES, look)}</div>
        </section>

        <section class="card preview-card stack" aria-label="Preview">
          <div class="stack-sm">
            <span class="eyebrow">Preview</span>
            <div class="row"><span class="pill s-live">Live</span><span class="pill s-ready">Ready</span><span class="tag t-pro">Pro</span></div>
            <div class="meter" role="img" aria-label="Example meter"><i data-css="--w:62%"></i></div>
            <div class="row-wrap"><button type="button" class="btn btn-primary btn-sm" tabindex="-1">Publish</button><button type="button" class="btn btn-sm" tabindex="-1">Cancel</button><a class="small" href="#/appearance" tabindex="-1">A link</a></div>
          </div>
        </section>
      </div>

      <section class="card stack" aria-labelledby="wl-h">
        <h2 class="h2" id="wl-h">Wallpaper</h2>
        <div class="walls" role="group" aria-labelledby="wl-h">${WALLS.map((w) => html`
          <button type="button" class="wall-opt" data-wall="${w.id}" aria-pressed="${look.wall === w.id}">
            <span class="wall-prev" data-w="${w.id}">${w.id === 'none' ? icon('x', 18) : w.id === 'photo' && !hasPhoto ? icon('camera', 20) : ''}</span>${w.name}</button>`)}</div>
        ${look.wall === 'photo' || hasPhoto ? html`<div class="row-wrap">
          <button type="button" class="btn btn-sm" data-act="photo">${icon('image', 16)} ${hasPhoto ? 'Change photo' : 'Choose a photo'}</button>
          ${hasPhoto ? html`<button type="button" class="btn btn-sm btn-ghost" data-act="photo-remove">Remove photo</button>` : ''}
        </div>` : ''}
        ${look.wall !== 'none' ? html`
          <div class="field"><div class="label-row"><label class="label" for="dim">Fade the wallpaper</label><span class="count">${Math.round(look.dim * 100)}%</span></div>
            <input id="dim" type="range" min="0" max="0.85" step="0.05" value="${look.dim}" data-dim></div>
          <label class="switch"><input type="checkbox" role="switch" data-frost ${look.frost ? 'checked' : ''}><span class="switch-ui"></span><span class="switch-text"><span class="small strong">Frosted panels</span><span class="help">Lets the wallpaper show softly behind cards. Turn off if it feels slow on an older phone.</span></span></label>` : ''}
      </section>

      <section class="card stack" aria-labelledby="ly-h">
        <h2 class="h2" id="ly-h">Layout</h2>
        <div class="field"><span class="label">Corners</span>${seg('radius', RADII, look)}</div>
        <div class="field"><span class="label">Spacing</span>${seg('density', DENSITY, look)}</div>
        <div class="field"><span class="label">Text size</span>${seg('text', TEXT, look)}</div>
      </section>

      <div><button type="button" class="btn btn-ghost" data-act="reset">${icon('refresh', 18)} Back to the default look</button></div>`);
  };
  draw();

  const set = (patch, redraw = true) => { setLook(patch); if (redraw) draw(); };

  const offs = [
    on(page, 'click', '[data-accent]', (b) => set({ accent: b.dataset.accent })),
    on(page, 'input', '[data-custom]', (el) => set({ accent: el.value }, false)),
    on(page, 'change', '[data-custom]', (el) => set({ accent: el.value })),
    on(page, 'click', '[data-set]', (b) => set({ [b.dataset.set]: b.dataset.v })),
    on(page, 'click', '[data-wall]', async (b) => {
      if (b.dataset.wall === 'photo' && !hasPhoto) return choosePhoto();
      set({ wall: b.dataset.wall });
    }),
    on(page, 'input', '[data-dim]', (el) => { set({ dim: Number(el.value) }, false); el.closest('.field').querySelector('.count').textContent = `${Math.round(Number(el.value) * 100)}%`; }),
    on(page, 'change', '[data-frost]', (el) => set({ frost: el.checked })),
  ];

  async function choosePhoto() {
    const [file] = await pickFile({ accept: 'image/*' });
    if (!file) return;
    try {
      const out = await prepImage(file, { maxSide: 1920, targetBytes: 350 * 1024 });
      await saveWallPhoto(out.blob);
      hasPhoto = true;
      await applyWallPhoto();
      set({ wall: 'photo', dim: Math.max(getLook().dim, 0.35) });
      toast('Wallpaper set. Only this device sees it.');
    } catch (e) {
      toast(e.message || 'That photo couldn’t be used.', { tone: 'bad' });
    }
  }

  ctx.act({
    photo: choosePhoto,
    'photo-remove': async () => {
      await saveWallPhoto(null);
      hasPhoto = false;
      await applyWallPhoto();
      set({ wall: getLook().wall === 'photo' ? 'none' : getLook().wall });
      toast('Photo removed.');
    },
    reset: () => { resetLook(); draw(); toast('Appearance reset to the standard look.'); },
  });
  return () => offs.forEach((f) => f());
}

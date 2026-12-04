import { html, setHtml, on, pickFile, download, bytes } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { prepImage, canWebp } from '../core/photo.js';

const SIDES = [1200, 1600, 2000, 2560];
const SHAPES = [
  { id: 'orig', label: 'As taken', ratio: null },
  { id: 'portrait', label: 'Portrait 4:5', ratio: 0.8 },
  { id: 'square', label: 'Square', ratio: 1 },
  { id: 'wide', label: 'Wide 16:9', ratio: 16 / 9 },
];

export default function photoPrep(page, ctx) {
  const { store, access } = ctx;
  const opts = { side: 2000, shape: 'orig' };
  const results = [];
  const canMedia = access.can('media');

  setHtml(page, html`
    <header class="stack-sm">
      <h1 class="h1">Photo prep</h1>
      <p class="small muted">Makes phone photos small enough to load fast, without visible quality loss. It all happens on this device, and location data in the photo is removed.</p>
    </header>
    ${canWebp() ? '' : html`<div class="notice notice-info">${icon('info', 18)}<span>This browser saves JPEG instead of WebP, so files come out a bit bigger. Chrome or Edge make the smallest files.</span></div>`}
    <section class="card stack" aria-label="Settings">
      <div class="field"><span class="label" id="side-l">Longest side</span>
        <div class="seg" role="group" aria-labelledby="side-l">${SIDES.map((s) => html`<button type="button" data-side="${s}" aria-pressed="${s === opts.side}">${s}px</button>`)}</div>
        <p class="help">2000px is sharp on any phone or laptop. Use 1200px for small thumbnails.</p></div>
      <div class="field"><span class="label" id="shape-l">Shape</span>
        <div class="chips-wrap" role="group" aria-labelledby="shape-l">${SHAPES.map((s) => html`<button type="button" class="chip" data-shape="${s.id}" aria-pressed="${s.id === opts.shape}">${s.label}</button>`)}</div>
        <p class="help">Cropping keeps the middle of the photo. For photos used in entries, keep "As taken" and set a focus point there instead.</p></div>
      <div class="drop" data-drop tabindex="0" role="button" aria-label="Choose photos">
        ${icon('upload', 26)}<span class="strong">Choose photos</span><span class="tiny muted">or drop them here. JPEG, PNG, WebP or GIF.</span>
      </div>
    </section>
    <div class="stack" data-results></div>`);

  const $res = page.querySelector('[data-results]');
  const nudge = ctx.careNudge('Photos keep coming out large?');

  const draw = () => {
    if (!results.length) return setHtml($res, '');
    const ready = results.filter((r) => r.out);
    setHtml($res, html`
      <div class="row between"><h2 class="h2">${results.length === 1 ? 'Your photo' : `${results.length} photos`}</h2>
        ${ready.length > 1 ? html`<button type="button" class="btn btn-sm" data-act="dl-all">${icon('download', 16)} Download all</button>` : ''}</div>
      <div class="cards">${results.map((r, i) => {
        if (r.error) return html`<div class="card card-bad"><p class="strong small clip">${r.file.name}</p><p class="small">${r.error}</p></div>`;
        if (!r.out) return html`<div class="card"><p class="strong small clip">${r.file.name}</p><div class="sk sk-card"></div><p class="tiny muted" data-step="${i}">Working on it…</p></div>`;
        const o = r.out;
        const saved = Math.max(0, Math.round((1 - o.blob.size / o.before.bytes) * 100));
        return html`<article class="card">
          <img class="prep-img" src="${r.url}" alt="" width="${o.w}" height="${o.h}">
          <p class="strong small clip">${o.name}</p>
          <dl class="kv">
            <dt>Before</dt><dd>${bytes(o.before.bytes)}${o.before.w ? ` · ${o.before.w}×${o.before.h}` : ''}</dd>
            <dt>After</dt><dd><strong>${bytes(o.blob.size)}</strong> · ${o.w}×${o.h}${saved ? html` · <span class="ok-text">${saved}% smaller</span>` : ''}</dd>
          </dl>
          ${o.note ? html`<p class="tiny muted">${o.note}</p>` : ''}
          ${o.over ? html`<p class="tiny warn-text">Still over 500 KB. It will work, but try 1600px for a lighter file.</p>${nudge}` : ''}
          <div class="row-wrap">
            <button type="button" class="btn btn-sm" data-act="dl" data-i="${i}">${icon('download', 16)} Download</button>
            ${canMedia ? html`<button type="button" class="btn btn-sm" data-act="send" data-i="${i}" ${r.sent ? 'disabled' : ''}>${r.sent ? html`${icon('check', 16)} In Media` : html`${icon('upload', 16)} Add to Media`}</button>` : ''}
          </div>
        </article>`;
      })}</div>`);
  };

  async function run(files) {
    const start = results.length;
    for (const f of files) results.push({ file: f });
    draw();
    const shape = SHAPES.find((s) => s.id === opts.shape);
    for (let i = start; i < results.length; i++) {
      const r = results[i];
      try {
        r.out = await prepImage(r.file, {
          maxSide: opts.side, ratio: shape.ratio,
          onStep: ({ bytes: b }) => { const el = $res.querySelector(`[data-step="${i}"]`); if (el) el.textContent = `Trying… ${bytes(b)}`; },
        });
        r.url = URL.createObjectURL(r.out.blob);
      } catch (e) { r.error = e.message; }
      if (!ctx.alive) return;
      draw();
    }
  }

  const choose = async () => { const files = await pickFile({ accept: 'image/*', multiple: true }); if (files.length) run(files); };
  const drop = page.querySelector('[data-drop]');
  const offs = [
    on(page, 'click', '[data-side]', (b) => { opts.side = Number(b.dataset.side); page.querySelectorAll('[data-side]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }),
    on(page, 'click', '[data-shape]', (b) => { opts.shape = b.dataset.shape; page.querySelectorAll('[data-shape]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }),
    on(page, 'click', '[data-drop]', choose),
    on(page, 'keydown', '[data-drop]', (_, e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } }),
  ];
  const over = (e) => { e.preventDefault(); drop.classList.add('is-over'); };
  const leave = () => drop.classList.remove('is-over');
  const dropped = (e) => { e.preventDefault(); leave(); const files = Array.from(e.dataTransfer.files).filter((f) => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name)); if (files.length) run(files); };
  drop.addEventListener('dragover', over); drop.addEventListener('dragleave', leave); drop.addEventListener('drop', dropped);

  ctx.act({
    dl: (b) => { const r = results[Number(b.dataset.i)]; download(r.out.name, r.out.blob); },
    'dl-all': async () => { for (const r of results.filter((x) => x.out)) { download(r.out.name, r.out.blob); await new Promise((ok) => setTimeout(ok, 300)); } },
    send: async (b) => {
      const r = results[Number(b.dataset.i)];
      b.disabled = true; b.textContent = 'Uploading…';
      try {
        const up = await store.upload(r.out, { onProgress: (p) => { b.textContent = `Uploading ${Math.round(p * 100)}%`; } });
        await store.addMedia({ ...up, w: up.w || r.out.w, h: up.h || r.out.h, bytes: up.bytes || r.out.blob.size, alt: '', focus: { x: 0.5, y: 0.5 } });
        r.sent = true; draw();
        toast('Added to Media. Give it a description there.', { action: { label: 'Open Media', run: () => ctx.nav('#/media') } });
      } catch (e) { b.disabled = false; draw(); toast(e.message, { tone: 'bad' }); }
    },
  });

  return () => { offs.forEach((f) => f()); results.forEach((r) => r.url && URL.revokeObjectURL(r.url)); };
}

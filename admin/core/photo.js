import { slug } from '../../shared/content.js';

const QUALITIES = [0.85, 0.78, 0.7];
const MAX_ROUNDS = 6;
const GIF_CAP = 8 * 1024 * 1024;

let webp;
export function canWebp() {
  if (webp === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    webp = c.toDataURL('image/webp').startsWith('data:image/webp');
  }
  return webp;
}

export async function readHeader(file) {
  const isGif = /gif/i.test(file.type);
  const b = new Uint8Array(await file.slice(0, isGif ? Math.min(file.size, 20e6) : 512 * 1024).arrayBuffer());
  const u16 = (i, le) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
  const u32 = (i, le) => (le ? (u16(i, 1) | (u16(i + 2, 1) << 16)) >>> 0 : ((u16(i) << 16) | u16(i + 2)) >>> 0);
  const ascii = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  const out = { type: 'unknown', w: 0, h: 0, orientation: 1, animated: false };

  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return { ...out, type: 'png', w: u32(16), h: u32(20) };
  if (ascii(0, 4) === 'GIF8') {
    let frames = 0;
    for (let i = 0; i < b.length - 3; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04 && ++frames > 1) break;
    return { ...out, type: 'gif', w: u16(6, 1), h: u16(8, 1), animated: frames > 1 };
  }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const chunk = ascii(12, 4);
    if (chunk === 'VP8 ') return { ...out, type: 'webp', w: u16(26, 1) & 0x3fff, h: u16(28, 1) & 0x3fff };
    if (chunk === 'VP8L') return { ...out, type: 'webp', w: 1 + (((b[22] & 0x3f) << 8) | b[21]), h: 1 + (((b[24] & 0xf) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6)) };
    if (chunk === 'VP8X') return { ...out, type: 'webp', w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), animated: !!(b[20] & 0x02) };
    return { ...out, type: 'webp' };
  }
  if (ascii(4, 8).includes('ftyp') && /heic|heix|mif1|hevc/.test(ascii(8, 16))) return { ...out, type: 'heic' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    out.type = 'jpeg';
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      const len = u16(i + 2);
      if (m === 0xe1 && ascii(i + 4, 4) === 'Exif') {
        const t = i + 10;
        const le = ascii(t, 2) === 'II';
        const ifd = t + u32(t + 4, le);
        const n = u16(ifd, le);
        for (let k = 0; k < n; k++) {
          const e = ifd + 2 + k * 12;
          if (u16(e, le) === 0x0112) out.orientation = u16(e + 8, le);
        }
      }
      if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
        out.h = u16(i + 5);
        out.w = u16(i + 7);
        break;
      }
      i += 2 + len;
    }
  }
  return out;
}

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

async function decode(file, w, h) {
  if (w && h && 'createImageBitmap' in window) {
    try { return await createImageBitmap(file, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', imageOrientation: 'from-image' }); }
    catch {}
  }
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  }
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  return img;
}

function hasTransparency(src, sw, sh) {
  const c = document.createElement('canvas');
  const s = Math.min(1, 64 / Math.max(sw, sh));
  c.width = Math.max(1, Math.round(sw * s));
  c.height = Math.max(1, Math.round(sh * s));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

export async function prepImage(file, opts = {}) {
  const o = { maxSide: 2000, targetBytes: 500 * 1024, ratio: null, focus: { x: 0.5, y: 0.5 }, bg: '#FFFFFF', ...opts };
  const head = await readHeader(file);
  const base = slug(file.name.replace(/\.[^.]+$/, ''));
  const before = { bytes: file.size, w: head.w, h: head.h, type: head.type };

  if (head.type === 'heic') {
    throw new Error("This photo is in iPhone's HEIC format, which browsers can't open. On the iPhone, go to Settings > Camera > Formats and pick Most Compatible, or send the photo to yourself on WhatsApp first.");
  }
  if (head.type === 'gif' && head.animated) {
    if (file.size > GIF_CAP) throw new Error('This animated GIF is over 8 MB. Try a shorter or smaller one.');
    return { blob: file, name: `${base}.gif`, type: 'image/gif', w: head.w, h: head.h, passthrough: true, before, note: 'Animated GIF kept as it is, so the animation still plays.' };
  }
  if (!/^image\//.test(file.type) && head.type === 'unknown') throw new Error("That file isn't a photo this tool can open.");

  let w = head.w, h = head.h;
  if (head.type === 'jpeg' && head.orientation >= 5 && head.orientation <= 8) [w, h] = [h, w];

  const box = (W, H) => {
    if (!o.ratio) return { x: 0, y: 0, w: W, h: H };
    let cw = W, ch = H;
    if (W / H > o.ratio) cw = H * o.ratio; else ch = W / o.ratio;
    const x = Math.min(Math.max(o.focus.x * W - cw / 2, 0), W - cw);
    const y = Math.min(Math.max(o.focus.y * H - ch / 2, 0), H - ch);
    return { x, y, w: cw, h: ch };
  };

  let scale = 1;
  if (w && h) { const c = box(w, h); scale = Math.min(1, o.maxSide / Math.max(c.w, c.h)); }
  const src = await decode(file, w && h ? Math.round(w * scale) : 0, w && h ? Math.round(h * scale) : 0);
  const sw = src.width || src.naturalWidth;
  const sh = src.height || src.naturalHeight;
  const crop = box(sw, sh);
  const fit = Math.min(1, o.maxSide / Math.max(crop.w, crop.h));

  const transparent = ['png', 'webp', 'gif'].includes(head.type) && hasTransparency(src, sw, sh);
  const type = canWebp() ? 'image/webp' : transparent ? 'image/png' : 'image/jpeg';
  const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[type];

  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  let best = null;
  let s = fit;
  rounds: for (let round = 0; round < MAX_ROUNDS; round++) {
    canvas.width = Math.max(1, Math.round(crop.w * s));
    canvas.height = Math.max(1, Math.round(crop.h * s));
    g.imageSmoothingQuality = 'high';
    if (type === 'image/jpeg') { g.fillStyle = o.bg; g.fillRect(0, 0, canvas.width, canvas.height); }
    else g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
    const qs = type === 'image/png' ? [undefined] : QUALITIES;
    for (let qi = 0; qi < qs.length; qi++) {
      const blob = await toBlob(canvas, type, qs[qi]);
      if (!blob) continue;
      if (!best || blob.size < best.blob.size) best = { blob, quality: qs[qi], w: canvas.width, h: canvas.height };
      o.onStep?.({ round, quality: qs[qi], bytes: blob.size });
      if (blob.size <= o.targetBytes) break rounds;
      if (qi === 0 && blob.size > o.targetBytes * 3 && qs.length > 1) qi = qs.length - 2;
    }
    s *= 0.9;
    await new Promise((r) => setTimeout(r));
  }
  src.close?.();
  canvas.width = canvas.height = 0;
  return {
    blob: best.blob, name: `${base}.${ext}`, type, w: best.w, h: best.h, quality: best.quality,
    transparent, over: best.blob.size > o.targetBytes, before,
    note: type !== 'image/webp' ? `This browser can't make WebP, so it saved a ${ext.toUpperCase()} instead.` : '',
  };
}

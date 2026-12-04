export function imageUrl(cloudName, img, { w, h, crop = 'fill', format } = {}) {
  if (!img) return '';
  if (img.src) return img.src;
  const t = [format ? `f_${format}` : 'f_auto', 'q_auto'];
  if (w || h) {
    t.push(`c_${crop}`);
    if (w) t.push(`w_${Math.round(w)}`);
    if (h) t.push(`h_${Math.round(h)}`);
    if (crop === 'fill') {
      if (img.focus && img.w && img.h) {
        t.push('g_xy_center', `x_${Math.round(img.focus.x * img.w)}`, `y_${Math.round(img.focus.y * img.h)}`);
      } else t.push('g_auto');
    }
  }
  return `https://res.cloudinary.com/${cloudName}/image/upload/${t.join(',')}/${img.id}`;
}

export function srcset(cloudName, img, widths = [320, 640, 960, 1280], ratio) {
  return widths
    .map((w) => `${imageUrl(cloudName, img, { w, h: ratio ? w / ratio : undefined })} ${w}w`)
    .join(', ');
}

import { types, pages as pageDefs, typeKeys } from '../../shared/schema.js';
import { defaultPlan, resolvePlan, monthStart } from '../../shared/plans.js';
import { prepareContent } from '../../shared/publish-check.js';
import { entryTitle, newId } from '../../shared/content.js';
import { settingsSeed, projectSeed } from '../../shared/settings.js';
import { sampleEntry, samplePage } from '../../shared/sample.js';

const KEY = 'kit:demo:v5';
const SESSION = 'kit:demo:session';
const DAY = 86400000;
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const SHAPES = {
  dress: 'M165 70h70l12 70 58 300H95l58-300z M165 70l-25-40M235 70l25-40',
  hoodie: 'M115 125l55-30q30 30 60 0l55 30 50 85-38 22-17-30v220H120V202l-17 30-38-22z',
  suit: 'M130 80h140l20 150h-40l-10 210h-45l-5-180-5 180h-45l-10-210h-40z',
};
function art(bg, fg, shape) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${bg}"/><path d="${SHAPES[shape]}" fill="${fg}" stroke="${fg}" stroke-width="6" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const img = (id, bg, fg, shape, alt) => ({ id: `demo/${id}`, w: 1600, h: 2000, alt, focus: { x: 0.5, y: 0.4 }, src: art(bg, fg, shape) });

const PALETTE = [['#F6DDE4', '#D98BA0'], ['#DDE6F1', '#4F76A8'], ['#E4EFDF', '#5E8F54'], ['#F4EAD3', '#B8913F']];
SHAPES.plain = 'M110 130h180v240H110z';

function seedFromSchema(put, meta, now) {
  const ids = [];
  const first = {};
  for (const [typeKey, t] of Object.entries(types)) {
    const imgKey = t.fields[t.image] ? t.image : null;
    for (let i = 0; i < 4; i++) {
      const id = `sample${i + 1}`;
      const fields = sampleEntry(t, i, now);
      const status = i === 3 ? 'draft' : i === 2 ? 'ready' : 'live';
      const images = imgKey && status !== 'draft' ? [img(`${typeKey}-${id}`, ...PALETTE[i % PALETTE.length], 'plain', `${fields[t.title]} photo`)] : [];
      if (imgKey) fields[imgKey] = images;
      put(`${typeKey}/${id}`, { ...fields, imageIds: images.map((x) => x.id), status, order: i, ...meta(i % 3 ? 'demo-owner' : 'demo-editor', i % 3 ? 'Ade' : 'Tola', (i + 1) * 3 * DAY) });
      if (status === 'live' && typeKey === typeKeys[0]) ids.push(id);
      if (i === 0) first[typeKey] = fields[t.title];
    }
  }
  for (const [pk, p] of Object.entries(pageDefs)) {
    const doc = samplePage(p, now);
    put(`pages/${pk}`, { ...doc, updatedAt: now - 20 * DAY });
  }
  const m = typeKeys[0];
  const title = (n) => `${types[m].one[0].toUpperCase()}${types[m].one.slice(1)} ${n}`;
  return { type: m, id: 'sample1', title: first[m] || title(1), second: title(2), third: title(3), ids };
}

function taps(views, r) {
  const ch = { whatsapp: Math.round(views * (0.06 + r() * 0.04)), call: Math.round(views * (0.01 + r() * 0.015)), email: Math.round(views * r() * 0.01), sms: Math.round(views * r() * 0.005) };
  return { taps: ch.whatsapp + ch.call + ch.email + ch.sms, ch };
}

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function seed(kit) {
  const now = Date.now();
  const docs = {};
  const put = (path, data) => { docs[path] = data; };
  const meta = (by, name, ago) => ({ updatedAt: now - ago, updatedBy: by, updatedByName: name, createdAt: now - ago - 20 * DAY });
  const stock = !!(types.items?.fields?.sizes && types.lookbook);
  let star;
  if (stock) {
    const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
    const items = [
      ['pink', 'Pink pinstripe dress', 'Women', 'live', [img('pink-dress', '#F6DDE4', '#D98BA0', 'dress', 'Pink pinstripe dress on a mannequin')], {}, 6],
      ['hoodie', 'Burgundy hoodie set', 'Unisex', 'live', [img('burgundy-hoodie', '#EBD9DC', '#7A2333', 'hoodie', 'Burgundy hoodie and joggers set'), img('burgundy-hoodie-2', '#E3D3D6', '#6A1C2B', 'hoodie', 'Burgundy hoodie set, side view')], {}, 1],
      ['oat', 'Oatmeal trouser suit', 'Women', 'live', [img('oatmeal-suit', '#F1EBDF', '#B9A88A', 'suit', 'Oatmeal trouser suit')], {}, 8],
      ['smock', 'Dark smocked dress', 'Women', 'live', [img('smocked-dress', '#DDDCE3', '#2E2C3A', 'dress', 'Dark smocked midi dress')], { soldOut: true }, 9],
      ['cape', 'Orange cape-sleeve suit', 'Women', 'ready', [img('orange-cape', '#FBE3D2', '#D9622B', 'suit', '')], {}, 0.2],
      ['navy', 'Navy waistcoat and skirt', 'Women', 'live', [img('navy-waistcoat', '#DCE2EE', '#24345E', 'suit', 'Navy waistcoat and pencil skirt')], {}, 10],
      ['linen', 'Linen shirt dress', 'Women', 'ready', [], {}, 0.1],
      ['wrap', 'Wrap top', 'Women', 'draft', [], { price: undefined }, 0.05],
    ];
    const PRICES = [42000, 48500, 55000, 39000, 61000, 52000, 34500, 18000];
    const SIZE_SETS = [SIZES, ['M', 'L', 'XL', 'XXL'], SIZES, ['S', 'M', 'L'], SIZES, ['S', 'M', 'L', 'XL'], ['M', 'L'], ['S', 'M']];
    items.forEach(([id, name, category, status, images, extra, agoDays], i) => {
      put(`items/${id}`, {
        name, price: PRICES[i], sizes: SIZE_SETS[i], category, fabric: '', description: '', images, soldOut: false,
        imageIds: images.map((x) => x.id), status, order: i, ...meta(i % 3 ? 'demo-owner' : 'demo-editor', i % 3 ? 'Ade' : 'Tola', agoDays * DAY), ...extra,
      });
    });
    put('lookbook/office', { title: 'Monday at the office', caption: 'The oatmeal suit with a navy shell.', images: [img('look-office', '#ECE6DA', '#8C7B5E', 'suit', 'Oatmeal suit styled for the office')], imageIds: ['demo/look-office'], status: 'live', order: 0, ...meta('demo-owner', 'Ade', 12 * DAY) });
    put('lookbook/weekend', { title: 'Weekend in burgundy', caption: '', images: [img('look-weekend', '#EBD9DC', '#7A2333', 'hoodie', 'Burgundy hoodie set styled for the weekend')], imageIds: ['demo/look-weekend'], status: 'draft', order: 1, ...meta('demo-owner', 'Ade', 3 * DAY) });

    const home = { hero: { headline: 'Corporate wear that fits like it was made for you', sub: 'Ready-made pieces for work and for teams. Order on WhatsApp, delivered in Nigeria within 48 hours of payment.', button: 'Shop the collection' }, bulk: { title: 'Dressing a team?', body: 'Bulk orders from 50 pieces, ready in a week, with your logo embroidered or printed.' } };
    put('pages/home', { ...home, _live: { ...home, hero: { ...home.hero, headline: 'Ready-made corporate wear for work and teams' } }, ...meta('demo-owner', 'Ade', 0.3 * DAY) });
    put('pages/delivery', { notes: { delivery: 'Same-day delivery in Ilorin. Other cities in 2 to 4 days by courier.', exchange: 'Wrong size? Exchange within 3 days if the item is unworn and unwashed.' }, updatedAt: now - 20 * DAY });
    put('pages/faq', { list: { items: [
      { q: 'How fast is delivery?', a: 'Anywhere in Nigeria within 48 hours of confirming your payment.' },
      { q: 'Can I exchange a size?', a: 'Yes, within 3 days, as long as the item is unworn and unwashed.' },
      { q: 'Do you take bulk orders?', a: 'Yes, from 50 pieces. They are ready one week after payment is confirmed.' },
    ] }, updatedAt: now - 20 * DAY });
    star = { type: 'items', id: 'hoodie', title: 'Burgundy hoodie set', second: 'Navy waistcoat and skirt', third: 'Oatmeal trouser suit', ids: ['pink', 'hoodie', 'oat', 'smock', 'navy'] };
  } else {
    star = seedFromSchema(put, meta, now);
  }

  put('config/plan', defaultPlan('growth'));
  put('config/site', {
    business: stock ? { address: '12 Taiwo Road, Ilorin', hours: 'Open Monday to Saturday' } : { address: '12 Sample Street', hours: 'Open every day' },
    contact: { main: 'whatsapp', whatsapp: '2348012345678', phone: '2348012345678', email: 'hello@example.com' },
    announcement: { on: true, text: stock ? 'New in: the burgundy hoodie set' : 'Sample announcement. Change it in Site info.', until: now + 5 * DAY },
    social: { instagram: stock ? 'https://instagram.com/perfectfit605' : '', tiktok: '', facebook: '' },
    forms: { formsUrl: 'https://forms.gle/your-form' },
    care: {},
    updatedAt: now - 15 * DAY,
  });

  put('config/settings', { ...settingsSeed(kit), updatedAt: now - 30 * DAY });
  put('config/project', { ...projectSeed(kit, { name: 'Ade', email: 'owner@example.com' }), details: { launched: now - 40 * DAY, domainFrom: 'Whogohost', domainRenews: now + 320 * DAY, notes: '' }, updatedAt: now - 30 * DAY });
  put('config/seo', {
    site: stock ? { title: 'Corporate wear in Ilorin | Perfect Fit', description: 'Ready-made corporate wear for individuals and teams. Order on WhatsApp or by phone, delivered in Nigeria within 48 hours.', sameEverywhere: true, keywords: ['corporate wear', 'office dresses ilorin', 'staff uniforms'] } : { title: kit.defaults?.name || 'My site', description: 'A short line that says what the business does and who it is for.', sameEverywhere: true, keywords: [] },
    images: {},
    updatedAt: now - 30 * DAY,
  });
  put('users/demo-owner', { name: 'Ade', email: 'owner@example.com', role: 'owner', active: true, createdAt: now - 40 * DAY });
  put('users/demo-editor', { name: 'Tola', email: 'tola@example.com', role: 'editor', publish: false, active: true, createdAt: now - 30 * DAY });
  put('users/demo-super', { name: 'Samuel', email: 'you@example.com', role: 'super', hidden: true, active: true, createdAt: now - 41 * DAY });

  put('publishes/p1', { status: 'live', by: 'demo-owner', byName: 'Ade', startedAt: now - 2 * DAY, finishedAt: now - 2 * DAY + 70000, entries: 5 });
  put('publishes/p2', { status: 'failed', by: 'demo-owner', byName: 'Ade', startedAt: now - 2 * DAY - 3600000, finishedAt: now - 2 * DAY - 3500000, errors: [{ type: star.type, id: star.id, title: star.title, message: `${star.title}: photo 2 has no description` }] });
  put('publishes/p3', { status: 'live', by: 'demo-owner', byName: 'Ade', startedAt: now - 9 * DAY, finishedAt: now - 9 * DAY + 64000, entries: 4 });

  put('activity/a1', { type: 'entry.update', col: star.type, id: star.id, title: star.title, before: { ...clone(docs[`${star.type}/${star.id}`]), ...(stock ? { price: 44000 } : {}) }, by: 'demo-editor', byName: 'Tola', at: now - DAY });
  put('activity/a2', { type: 'entry.delete', col: star.type, id: 'removed', title: stock ? 'Ankara wrap skirt' : 'Removed sample', before: stock ? { name: 'Ankara wrap skirt', price: 35000, sizes: ['S', 'M', 'L'], category: 'Women', images: [], status: 'draft', order: 20 } : { ...clone(docs[`${star.type}/${star.id}`]), status: 'draft' }, by: 'demo-owner', byName: 'Ade', at: now - 3 * DAY });
  put('activity/a3', { type: 'publish', title: 'Published 5 live items', by: 'demo-owner', byName: 'Ade', at: now - 2 * DAY });

  put('inbox/m1', { type: 'order', name: 'Chioma A.', phone: '2348011111111', prefers: 'whatsapp', item: star.title, size: 'M', qty: 1, message: 'Is this available in M? I need it before Friday.', status: 'new', page: '/shop/burgundy-hoodie-set', createdAt: now - 40 * 60000 });
  put('inbox/m2', { type: 'bulk', name: 'Kunle O.', company: 'Brightway Schools', phone: '2348022222222', email: 'kunle@example.com', prefers: 'email', item: star.second, size: 'Mixed', qty: 60, message: 'Staff uniforms for 60 teachers, with our logo embroidered. Can we get them in two weeks?', status: 'new', page: '/bulk', createdAt: now - 3 * 3600000 });
  put('inbox/m3', { type: 'enquiry', name: 'Halima B.', phone: '2348033333333', prefers: 'call', message: 'Do you deliver to Abuja?', status: 'replied', page: '/contact', createdAt: now - 26 * 3600000, handledBy: 'Tola' });
  put('inbox/m4', { type: 'order', name: 'Femi K.', phone: '2348044444444', item: star.third, size: 'L', qty: 1, message: '', status: 'done', page: '/shop/oatmeal-trouser-suit', createdAt: now - 4 * DAY, handledBy: 'Ade' });

  const r = rng(605);
  const itemIds = star.ids;
  for (let d = 59; d >= 0; d--) {
    const date = new Date(now - d * DAY).toLocaleDateString('en-CA', { timeZone: kit.defaults?.timezone || 'UTC' });
    const weekend = [0, 6].includes(new Date(now - d * DAY).getDay());
    const trend = 1 + (59 - d) / 90;
    const views = Math.round((weekend ? 70 : 45) * trend * (0.7 + r() * 0.6));
    const it = {};
    itemIds.forEach((id, i) => { it[id] = Math.round(views * (0.28 - i * 0.04) * (0.6 + r() * 0.8)); });
    put(`insights/${date}`, {
      date, views, ...taps(views, r), forms: r() < 0.35 ? 1 + Math.floor(r() * 2) : 0,
      pages: { home: Math.round(views * 0.45), shop: Math.round(views * 0.35), bulk: Math.round(views * 0.08), contact: Math.round(views * 0.05) },
      items: it,
      src: { instagram: Math.round(views * 0.46), whatsapp: Math.round(views * 0.24), google: Math.round(views * 0.16), direct: Math.round(views * 0.14) },
    });
  }

  for (const [path, d] of Object.entries(docs)) {
    if (!typeKeys.includes(path.split('/')[0])) continue;
    for (const im of d.images || []) {
      put(`media/${im.id.replace(/\//g, '__')}`, { publicId: im.id, w: im.w, h: im.h, bytes: 180000 + Math.round(r() * 200000), format: 'webp', alt: im.alt, focus: im.focus, src: im.src, createdAt: d.createdAt });
    }
  }
  const spare = img('old-banner', '#E8E8E3', '#9A9A92', 'dress', '');
  put('media/demo__old-banner', { publicId: spare.id, w: 1600, h: 2000, bytes: 410000, format: 'webp', alt: '', focus: spare.focus, src: spare.src, createdAt: now - 25 * DAY });
  return { docs };
}

const OPS = {
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b,
  '>': (a, b) => a > b, '>=': (a, b) => a >= b, 'array-contains': (a, b) => Array.isArray(a) && a.includes(b),
  'in': (a, b) => b.includes(a), 'not-in': (a, b) => !b.includes(a),
};
const getP = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
function setP(o, p, v) { const ks = p.split('.'); let x = o; ks.slice(0, -1).forEach((k) => { x = x[k] = x[k] && typeof x[k] === 'object' ? x[k] : {}; }); x[ks[ks.length - 1]] = v; }

export function createDemoBackend(kit) {
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  if (!state?.docs) state = seed(kit);
  for (const d of Object.values(state.docs)) {
    for (const v of Object.values(d)) if (Array.isArray(v)) v.forEach((x) => { if (x?.src?.startsWith('blob:')) x.src = art('#E8E8E3', '#B9B9B2', 'dress'); });
    if (d.src?.startsWith?.('blob:')) d.src = art('#E8E8E3', '#B9B9B2', 'dress');
  }
  let saveT;
  const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }, 150); };
  const docs = () => state.docs;
  const idOf = (p) => p.split('/').pop();
  const out = (p) => (docs()[p] ? { id: idOf(p), ...clone(docs()[p]) } : null);
  const inCol = (col) => Object.keys(docs()).filter((p) => p.startsWith(`${col}/`) && p.split('/').length === 2);

  function applyUpdate(path, patch, mustExist) {
    if (!docs()[path] && mustExist) throw Object.assign(new Error("That item doesn't exist any more."), { code: 'NOT_FOUND' });
    const next = clone(docs()[path] || {});
    for (const [k, v] of Object.entries(patch)) setP(next, k, clone(v));
    docs()[path] = next;
  }

  const db = {
    async get(path) { await wait(); return out(path); },
    async set(path, data) { await wait(); docs()[path] = clone(data); persist(); return out(path); },
    async update(path, patch, { mustExist = false } = {}) { await wait(); applyUpdate(path, patch, mustExist); persist(); return out(path); },
    async create(path, data) {
      await wait();
      if (docs()[path]) throw Object.assign(new Error('That item already exists.'), { code: 'ALREADY_EXISTS' });
      docs()[path] = clone(data); persist(); return out(path);
    },
    async remove(path) { await wait(); delete docs()[path]; persist(); },
    async list(col) { await wait(); return inCol(col).map(out); },
    async query(col, { where = [], orderBy = [], limit } = {}) {
      await wait();
      let rows = inCol(col).map(out).filter((d) => where.every(([f, op, v]) => OPS[op](getP(d, f), v)));
      if (orderBy.length) {
        rows.sort((a, b) => {
          for (const [f, dir] of orderBy) {
            const x = getP(a, f), y = getP(b, f);
            if (x === y) continue;
            const c = x == null ? -1 : y == null ? 1 : x < y ? -1 : 1;
            return dir === 'desc' ? -c : c;
          }
          return 0;
        });
      }
      return limit ? rows.slice(0, limit) : rows;
    },
    async count(col, opts) { return (await db.query(col, opts)).length; },
    async commit(writes) {
      await wait();
      for (const w of writes) {
        if (w.op === 'delete') delete docs()[w.path];
        else if (w.op === 'set' || w.op === 'create') docs()[w.path] = clone(w.data);
        else if (w.op === 'update') applyUpdate(w.path, w.data, w.mustExist);
        else if (w.op === 'increment') { const d = clone(docs()[w.path] || {}); for (const [k, n] of Object.entries(w.data)) setP(d, k, (getP(d, k) || 0) + n); docs()[w.path] = d; }
      }
      persist();
    },
  };

  let session = null;
  const UIDS = { owner: 'demo-owner', editor: 'demo-editor', super: 'demo-super' };
  function makeSession(role) {
    const uid = UIDS[role] || UIDS.owner;
    const u = docs()[`users/${uid}`] || {};
    const claims = role === 'super' ? { role: 'super', super: true } : { role, publish: !!u.publish };
    session = { uid, email: u.email, claims };
    return session;
  }

  const auth = {
    async restore() {
      await wait();
      try { const s = JSON.parse(localStorage.getItem(SESSION) || 'null'); return s ? makeSession(s.role) : null; } catch { return null; }
    },
    async signIn(email, password, role = 'owner') {
      await wait(250);
      try { localStorage.setItem(SESSION, JSON.stringify({ role })); } catch {}
      return makeSession(role);
    },
    async signOut() { session = null; localStorage.removeItem(SESSION); },
    async sendReset() { await wait(300); },
    async checkReset() { return 'owner@example.com'; },
    async confirmReset() { await wait(300); return 'owner@example.com'; },
    async token() { return 'demo'; },
    get session() { return session; },
  };

  const plan = () => resolvePlan(docs()['config/plan']);
  const fail = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }); };
  const me = () => docs()[`users/${session?.uid}`] || {};

  function runBuild(id) {
    const p = plan();
    const entries = Object.fromEntries(typeKeys.map((t) => [t, inCol(t).map((path) => ({ id: idOf(path), ...docs()[path] }))]));
    const pageDocs = Object.fromEntries(Object.keys(pageDefs).map((k) => [k, docs()[`pages/${k}`] || {}]));
    const { errors, live } = prepareContent({ plan: p, entries, pages: pageDocs, site: docs()['config/site'] || {}, settings: docs()['config/settings'] || {}, seo: docs()['config/seo'] || {}, kit });
    const now = Date.now();
    if (errors.length) {
      docs()[`publishes/${id}`] = { ...docs()[`publishes/${id}`], status: 'failed', finishedAt: now, errors };
    } else {
      docs()[`publishes/${id}`] = { ...docs()[`publishes/${id}`], status: 'live', finishedAt: now, entries: live };
      for (const key of Object.keys(pageDefs)) {
        const d = docs()[`pages/${key}`];
        if (!d) continue;
        const snap = {};
        for (const s of Object.keys(pageDefs[key].sections)) if (d[s]) snap[s] = clone(d[s]);
        d._live = snap;
      }
    }
    persist();
  }

  const handlers = {
    async media({ action, publicId }) {
      if (action === 'usage') return { credits: 6.4, limit: kit.cloudinary.freeCredits || 25, storageMb: 212, bandwidthMb: 3140, transformations: 1180 };
      if (action === 'delete') {
        for (const t of typeKeys) {
          for (const path of inCol(t)) {
            const e = docs()[path];
            if (e.status === 'live' && (e.imageIds || []).includes(publicId)) fail(`A live ${types[t].one} still uses this photo (${entryTitle(types[t], e)}). Take it off that ${types[t].one} first.`, 409);
          }
        }
        delete docs()[`media/${publicId.replace(/\//g, '__')}`];
        persist();
        return { ok: true };
      }
      fail('Unknown action');
    },
    async publish({ action, deployId, reason }) {
      const c = session.claims;
      const isOwner = c.super || c.role === 'owner';
      if (action === 'start') {
        if (!isOwner && !c.publish) fail('Only the owner, or an editor with Direct publish, can publish.', 403);
        const p = plan();
        const month = inCol('publishes').filter((x) => docs()[x].startedAt >= monthStart()).length;
        if (month >= p.limits.publishesPerMonth && !c.super) fail(`You've used all ${p.limits.publishesPerMonth} publishes for this month. They reset on the 1st.`, 429);
        const running = inCol('publishes').some((x) => docs()[x].status === 'building' && docs()[x].startedAt > Date.now() - 15 * 60000);
        if (running) fail('A publish is already running. It usually takes about a minute.', 409);
        const id = `p${Date.now()}`;
        docs()[`publishes/${id}`] = { status: 'building', by: session.uid, byName: me().name || 'You', startedAt: Date.now() };
        persist();
        setTimeout(() => runBuild(id), 3500);
        return { id };
      }
      if (action === 'deploys') {
        const rows = inCol('publishes').map(out).filter((x) => x.status === 'live').sort((a, b) => b.startedAt - a.startedAt);
        return { deploys: rows.map((x, i) => ({ id: x.id, at: x.finishedAt || x.startedAt, by: x.byName, current: i === 0 })) };
      }
      if (action === 'rollback') {
        if (!isOwner) fail('Only the owner can do this.', 403);
        const id = newId();
        docs()[`activity/${id}`] = { type: 'site.rollback', title: 'Put an earlier version of the site back live', deployId, reason, by: session.uid, byName: me().name, at: Date.now() };
        persist();
        return { ok: true };
      }
      fail('Unknown action');
    },
    async team({ action, email, name, uid, on }) {
      const c = session.claims;
      if (!(c.super || c.role === 'owner')) fail('Only the owner can manage the team.', 403);
      const p = plan();
      const active = inCol('users').map(out).filter((u) => !u.hidden && u.active !== false);
      const link = 'https://example.com/admin/?mode=resetPassword&oobCode=DEMO';
      if (action === 'invite') {
        if (active.length >= p.limits.logins) fail(`Your plan has ${p.limits.logins} logins and they're all in use. Remove someone first, or ask about a bigger plan.`, 409);
        if (active.some((u) => u.email === email)) fail('That person is already on the team.', 409);
        const id = `demo-${newId(8)}`;
        docs()[`users/${id}`] = { name, email, role: 'editor', publish: false, active: true, invited: true, createdAt: Date.now() };
        persist();
        return { uid: id, link };
      }
      if (action === 'resend') return { link };
      if (action === 'setPublish') { docs()[`users/${uid}`].publish = !!on; persist(); return { ok: true }; }
      if (action === 'remove') { delete docs()[`users/${uid}`]; persist(); return { ok: true }; }
      fail('Unknown action');
    },
  };

  async function fn(name, body = {}) {
    await wait(300);
    if (!handlers[name]) fail('Unknown function', 404);
    return handlers[name](body);
  }

  async function upload(file) {
    await wait(500);
    return { id: `demo/${file.name.replace(/\.[^.]+$/, '')}-${Date.now().toString(36)}`, w: file.w, h: file.h, bytes: file.blob.size, format: file.name.split('.').pop(), src: URL.createObjectURL(file.blob) };
  }

  const demo = {
    setTier(tier) { docs()['config/plan'] = defaultPlan(tier); persist(); },
    get tier() { return plan().tier; },
    reset() { state = seed(kit); localStorage.removeItem(KEY); localStorage.removeItem(SESSION); },
  };

  return { mode: 'demo', auth, db, fn, upload, demo };
}

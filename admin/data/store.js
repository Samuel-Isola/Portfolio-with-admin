import { types, pages as pageDefs, site as siteDef, typeKeys } from '../../shared/schema.js';
import { resolvePlan, allowedTypes, monthStart } from '../../shared/plans.js';
import { imageIdsOf, newId, entryTitle, SYSTEM_FIELDS } from '../../shared/content.js';
import { settingsDef, projectDef, resolveSettings, resolveMaker } from '../../shared/settings.js';
import { seoDef } from '../../shared/seo.js';
import { configureFormat } from '../core/format.js';

const BRAND = 'kit:brand';
export function cachedBrand() {
  try { return JSON.parse(localStorage.getItem(BRAND) || 'null'); } catch { return null; }
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (b.createdAt ?? 0) - (a.createdAt ?? 0);
const mediaKey = (publicId) => publicId.replace(/\//g, '__');

function setPath(obj, path, v) {
  const parts = path.split('.');
  let o = obj;
  parts.slice(0, -1).forEach((p) => { o = o[p] = o[p] && typeof o[p] === 'object' ? o[p] : {}; });
  o[parts[parts.length - 1]] = v;
}

function snapshot(type, e) {
  const out = {};
  for (const k of [...Object.keys(types[type].fields), 'status', 'order', 'imageIds', 'goLiveAt', 'createdAt']) {
    if (e[k] !== undefined) out[k] = e[k];
  }
  return out;
}

export function createStore(backend, kit) {
  const { db, fn, auth } = backend;
  const cache = new Map();
  const subs = new Set();
  const snapped = new Set();
  const emit = (what) => subs.forEach((f) => { try { f(what); } catch (e) { console.error(e); } });
  const cached = (key, load, fresh) => {
    if (fresh || !cache.has(key)) cache.set(key, load().catch((e) => { cache.delete(key); throw e; }));
    return cache.get(key);
  };

  const store = {
    kit, backend, mode: backend.mode, types, pageDefs, siteDef, settingsDef, projectDef, seoDef,
    user: null, plan: null, site: null, settingsDoc: {}, settings: resolveSettings({}, kit), project: {}, maker: resolveMaker({}, kit), seo: {},
    on(f) { subs.add(f); return () => subs.delete(f); },
    emit,

    async start(session) {
      const c = session.claims || {};
      const [me, plan, site, settings, project, seo] = await Promise.all([
        db.get(`users/${session.uid}`).catch(() => null),
        db.get('config/plan'),
        db.get('config/site'),
        db.get('config/settings').catch(() => null),
        db.get('config/project').catch(() => null),
        db.get('config/seo').catch(() => null),
      ]);
      store.user = {
        uid: session.uid,
        email: session.email,
        name: me?.name || String(session.email || 'there').split('@')[0],
        role: c.super ? 'super' : c.role || 'editor',
        isSuper: !!c.super,
        publish: !!c.publish,
      };
      store.plan = resolvePlan(plan);
      store.site = site || {};
      store.settingsDoc = settings || {};
      store.project = project || {};
      store.seo = seo || {};
      store._resolve();
      if (me && (me.invited || Date.now() - (me.lastSignIn || 0) > 6 * 3600000)) {
        db.update(`users/${session.uid}`, { lastSignIn: Date.now(), invited: false }).catch(() => {});
      }
    },
    _resolve() {
      store.settings = resolveSettings(store.settingsDoc, kit);
      store.maker = resolveMaker(store.project, kit);
      configureFormat(store.settings);
      try { localStorage.setItem(BRAND, JSON.stringify({ name: store.settings.name, url: store.settings.url, maker: store.maker })); } catch { }
    },
    async saveConfig(name, patch) {
      store.guard();
      const target = { settings: 'settingsDoc', project: 'project', seo: 'seo' }[name];
      const data = store.stamp(patch);
      await db.update(`config/${name}`, data);
      for (const [k, v] of Object.entries(data)) setPath(store[target], k, v);
      store._resolve();
      emit(name === 'project' ? 'project' : 'change');
      if (name === 'settings') emit('settings');
    },
    async signOut() { cache.clear(); snapped.clear(); store.user = null; await auth.signOut(); },
    clearCache() { cache.clear(); },

    allowedTypes(all = false) { return all ? typeKeys : allowedTypes(store.plan, typeKeys); },
    stamp(patch) { return { ...patch, updatedAt: Date.now(), updatedBy: store.user.uid, updatedByName: store.user.name }; },
    get paused() { return store.plan?.maintenance?.on && !store.user?.isSuper; },
    guard() { if (store.paused) throw new Error(store.plan.maintenance.message || 'Updates are paused for maintenance. Try again later.'); },

    entries(type, { fresh } = {}) {
      return cached(`entries:${type}`, () => db.list(type).then((l) => l.sort(byOrder)), fresh);
    },
    async entry(type, id) {
      const list = cache.has(`entries:${type}`) ? await store.entries(type) : null;
      return list?.find((e) => e.id === id) || db.get(`${type}/${id}`);
    },
    async _patchCache(type, id, data) {
      if (!cache.has(`entries:${type}`)) return;
      const list = await store.entries(type);
      const e = list.find((x) => x.id === id);
      if (e) Object.assign(e, data);
    },
    async saveEntry(type, id, patch, prev) {
      store.guard();
      const def = types[type];
      const data = store.stamp(patch);
      if (Object.keys(patch).some((k) => def.fields[k]?.type === 'images')) data.imageIds = imageIdsOf(def, { ...prev, ...patch });
      const key = `${type}/${id}`;
      if (prev && store.plan.features.activity && !snapped.has(key)) {
        snapped.add(key);
        await store.log('entry.update', { col: type, id, title: entryTitle(def, prev), before: snapshot(type, prev) }).catch(() => snapped.delete(key));
      }
      await db.update(key, data);
      await store._patchCache(type, id, data);
      emit('change');
      return data;
    },
    async createEntry(type, data = {}) {
      store.guard();
      const def = types[type];
      const list = await store.entries(type);
      const id = newId();
      const order = list.length ? Math.min(...list.map((e) => e.order ?? 0)) - 1 : 0;
      const doc = store.stamp({ status: 'draft', order, createdAt: Date.now(), ...data, imageIds: imageIdsOf(def, data) });
      await db.create(`${type}/${id}`, doc);
      list.unshift({ id, ...doc });
      emit('change');
      return id;
    },
    async duplicate(type, e) {
      const def = types[type];
      const data = snapshot(type, e);
      delete data.order; delete data.createdAt; delete data.goLiveAt;
      data.status = 'draft';
      if (typeof data[def.title] === 'string') data[def.title] = `${data[def.title]} (copy)`.slice(0, def.fields[def.title].max || 200);
      return store.createEntry(type, data);
    },
    async deleteEntry(type, e) {
      store.guard();
      if (store.plan.features.activity) {
        await store.log('entry.delete', { col: type, id: e.id, title: entryTitle(types[type], e), before: snapshot(type, e) });
      }
      await db.remove(`${type}/${e.id}`);
      if (cache.has(`entries:${type}`)) {
        const list = await store.entries(type);
        const i = list.findIndex((x) => x.id === e.id);
        if (i >= 0) list.splice(i, 1);
      }
      emit('change');
    },
    async bulk(type, ids, patch) {
      store.guard();
      const data = store.stamp(patch);
      await db.commit(ids.map((id) => ({ op: 'update', path: `${type}/${id}`, data, mustExist: true })));
      for (const id of ids) await store._patchCache(type, id, data);
      emit('change');
    },
    async bulkDelete(type, list) {
      store.guard();
      if (store.plan.features.activity) {
        for (const e of list) await store.log('entry.delete', { col: type, id: e.id, title: entryTitle(types[type], e), before: snapshot(type, e) });
      }
      await db.commit(list.map((e) => ({ op: 'delete', path: `${type}/${e.id}` })));
      const all = await store.entries(type);
      for (const e of list) { const i = all.findIndex((x) => x.id === e.id); if (i >= 0) all.splice(i, 1); }
      emit('change');
    },
    async reorder(type, orderedIds) {
      store.guard();
      const list = await store.entries(type);
      const writes = [];
      orderedIds.forEach((id, i) => {
        const e = list.find((x) => x.id === id);
        if (e && e.order !== i) { e.order = i; writes.push({ op: 'update', path: `${type}/${id}`, data: store.stamp({ order: i }) }); }
      });
      await db.commit(writes);
      list.sort(byOrder);
      emit('change');
    },
    async importRows(type, rows) {
      store.guard();
      const def = types[type];
      const list = await store.entries(type);
      let created = 0, updated = 0;
      const writes = rows.map((row) => {
        const { id, status, ...data } = row;
        data.imageIds = imageIdsOf(def, data);
        if (id && list.some((e) => e.id === id)) {
          updated++;
          return { op: 'update', path: `${type}/${id}`, data: store.stamp(data) };
        }
        created++;
        return { op: 'create', path: `${type}/${newId()}`, data: store.stamp({ status: 'draft', order: list.length + created, createdAt: Date.now(), ...data }) };
      });
      await db.commit(writes);
      cache.delete(`entries:${type}`);
      emit('change');
      return { created, updated };
    },
    async countLive(keys = store.allowedTypes()) {
      const counts = await Promise.all(keys.map((t) => db.count(t, { where: [['status', '==', 'live']] })));
      return counts.reduce((a, b) => a + b, 0);
    },

    page(key, { fresh } = {}) { return cached(`page:${key}`, () => db.get(`pages/${key}`).then((d) => d || {}), fresh); },
    async savePage(key, patch) {
      store.guard();
      const data = store.stamp(patch);
      await db.update(`pages/${key}`, data);
      const doc = await store.page(key);
      for (const [k, v] of Object.entries(data)) setPath(doc, k, v);
      emit('change');
    },
    async saveSite(patch, { quiet = false } = {}) {
      store.guard();
      const data = quiet ? patch : store.stamp(patch);
      await db.update('config/site', data);
      for (const [k, v] of Object.entries(data)) setPath(store.site, k, v);
      if (!quiet) emit('change');
    },

    recentPublishes(n = 10, { fresh } = {}) {
      return cached(`publishes:${n}`, () => db.query('publishes', { orderBy: [['startedAt', 'desc']], limit: n }), fresh);
    },
    async lastLive() {
      return (await store.recentPublishes(10, { fresh: true })).find((p) => p.status === 'live') || null;
    },
    publishCount() { return db.count('publishes', { where: [['startedAt', '>=', monthStart()]] }); },
    async pending() {
      const last = await store.lastLive();
      const since = last?.startedAt || 0;
      const items = [];
      const lists = await Promise.all(store.allowedTypes().map((t) =>
        db.query(t, { where: [['updatedAt', '>', since]], orderBy: [['updatedAt', 'desc']], limit: 30 }).then((rows) => [t, rows])));
      for (const [t, rows] of lists) {
        for (const e of rows) items.push({ label: entryTitle(types[t], e), what: types[t].one, at: e.updatedAt, by: e.updatedByName, href: `#/edit/${t}/${e.id}` });
      }
      for (const key of Object.keys(pageDefs)) {
        const doc = await store.page(key);
        if ((doc.updatedAt || 0) > since) items.push({ label: `${pageDefs[key].label} page text`, what: 'page', at: doc.updatedAt, by: doc.updatedByName, href: `#/pages/${key}` });
      }
      if ((store.site.updatedAt || 0) > since) items.push({ label: 'Site info', what: 'settings', at: store.site.updatedAt, by: store.site.updatedByName, href: '#/site' });
      if ((store.settingsDoc.updatedAt || 0) > since) items.push({ label: 'Site settings', what: 'settings', at: store.settingsDoc.updatedAt, by: store.settingsDoc.updatedByName, href: '#/settings' });
      if ((store.seo.updatedAt || 0) > since) items.push({ label: 'Search and sharing', what: 'settings', at: store.seo.updatedAt, by: store.seo.updatedByName, href: '#/seo' });
      items.sort((a, b) => b.at - a.at);
      return { since, last, count: items.length, items };
    },
    async publish() {
      store.guard();
      const r = await fn('publish', { action: 'start' });
      cache.delete('publishes:10');
      emit('publish');
      return r.id;
    },
    publishStatus(id) { return db.get(`publishes/${id}`); },

    media({ fresh } = {}) {
      return cached('media', () => db.list('media').then((l) => l.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))), fresh);
    },
    async addMedia(img) {
      if (!store.plan.features.media && !store.user.isSuper) return;
      const doc = { publicId: img.id, w: img.w, h: img.h, bytes: img.bytes || 0, format: img.format || '', alt: img.alt || '', focus: img.focus || null, src: img.src || null, createdAt: Date.now(), by: store.user.uid };
      await db.set(`media/${mediaKey(img.id)}`, doc);
      if (cache.has('media')) (await store.media()).unshift({ id: mediaKey(img.id), ...doc });
    },
    async saveMedia(item, patch) {
      store.guard();
      await db.update(`media/${item.id}`, patch);
      Object.assign(item, patch);
      for (const t of store.allowedTypes()) {
        const using = await db.query(t, { where: [['imageIds', 'array-contains', item.publicId]] });
        for (const e of using) {
          const changes = {};
          for (const [k, f] of Object.entries(types[t].fields)) {
            if (f.type !== 'images' || !Array.isArray(e[k])) continue;
            if (e[k].some((img) => img.id === item.publicId)) {
              changes[k] = e[k].map((img) => (img.id === item.publicId ? { ...img, ...patch } : img));
            }
          }
          if (Object.keys(changes).length) {
            const stamped = store.stamp(changes);
            await db.update(`${t}/${e.id}`, stamped);
            await store._patchCache(t, e.id, stamped);
          }
        }
      }
    },
    async usedBy(publicId) {
      const out = [];
      for (const t of store.allowedTypes(true)) {
        const rows = await db.query(t, { where: [['imageIds', 'array-contains', publicId]] }).catch(() => []);
        rows.forEach((e) => out.push({ type: t, id: e.id, title: entryTitle(types[t], e), status: e.status }));
      }
      return out;
    },
    async deleteMedia(item) {
      store.guard();
      await fn('media', { action: 'delete', publicId: item.publicId });
      if (cache.has('media')) {
        const list = await store.media();
        const i = list.indexOf(item);
        if (i >= 0) list.splice(i, 1);
      }
    },
    mediaUsage() { return cached('mediaUsage', () => fn('media', { action: 'usage' })); },
    upload(file, opts) { store.guard(); return backend.upload(file, { folder: kit.cloudinary.folder, ...opts }); },

    inbox({ fresh } = {}) {
      return cached('inbox', () => db.query('inbox', { orderBy: [['createdAt', 'desc']], limit: 150 }), fresh);
    },
    newCount() { return db.count('inbox', { where: [['status', '==', 'new']] }); },
    async updateInbox(msg, patch) {
      const data = { ...patch, handledBy: store.user.name, handledAt: Date.now() };
      await db.update(`inbox/${msg.id}`, data);
      Object.assign(msg, data);
      emit('inbox');
    },

    insights(fromDay) {
      return cached(`insights:${fromDay}`, () => db.query('insights', { where: [['date', '>=', fromDay]], orderBy: [['date', 'asc']] }));
    },

    users({ fresh } = {}) {
      return cached('users', () => db.list('users').then((l) => l.filter((u) => !u.hidden && u.active !== false).sort((a, b) => (a.role === 'owner' ? -1 : 1) - (b.role === 'owner' ? -1 : 1) || (a.createdAt || 0) - (b.createdAt || 0))), fresh);
    },
    async team(action, body = {}) {
      store.guard();
      const r = await fn('team', { action, ...body });
      cache.delete('users');
      return r;
    },

    activity({ fresh } = {}) {
      return cached('activity', () => db.query('activity', { orderBy: [['at', 'desc']], limit: 80 }), fresh);
    },
    async log(type, data) {
      if (!store.plan.features.activity && !store.user.isSuper) return;
      await db.create(`activity/${newId()}`, { type, ...data, by: store.user.uid, byName: store.user.name, at: Date.now() });
      cache.delete('activity');
    },
    async restore(act) {
      store.guard();
      const data = store.stamp({ ...act.before });
      await db.set(`${act.col}/${act.id}`, data);
      cache.delete(`entries:${act.col}`);
      await store.log(act.type === 'entry.delete' ? 'entry.undelete' : 'entry.restore', { col: act.col, id: act.id, title: act.title });
      emit('change');
    },
    deploys() { return fn('publish', { action: 'deploys' }); },
    async rollback(deployId, reason) {
      const r = await fn('publish', { action: 'rollback', deployId, reason });
      cache.delete('activity');
      return r;
    },

    async savePlan(plan) {
      await db.set('config/plan', plan);
      store.plan = resolvePlan(plan);
      emit('plan');
    },
  };
  return store;
}

export { SYSTEM_FIELDS };

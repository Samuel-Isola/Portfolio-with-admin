import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, reset, docs, calls, post, authed } from './_mock.js';
import { defaultPlan } from '../shared/plans.js';
import kit from '../shared/site.config.js';
import form from '../server/handlers/form.js';
import track from '../server/handlers/track.js';
import publish from '../server/handlers/publish.js';
import team from '../server/handlers/team.js';
import media from '../server/handlers/media.js';
import { runSchedule } from '../server/schedule.js';
import { mainType, goodEntry, withoutId, imageKey, titleKey } from './_fixtures.js';

const item = (over = {}) => ({ ...withoutId(goodEntry(mainType)), imageIds: imageKey() ? ['site/a'] : [], order: 0, createdAt: 1, ...over });
const broken = imageKey() ? { [imageKey()]: [] } : { [titleKey()]: '' };
const owner = { sub: 'owner1', role: 'owner' };
const editor = { sub: 'ed1', role: 'editor' };
const today = new Date().toISOString().slice(0, 10);

beforeEach(() => reset({
  'config/plan': defaultPlan('pro'),
  'users/owner1': { name: 'Ada', role: 'owner', active: true },
  'users/ed1': { name: 'Tola', role: 'editor', active: true },
}));

const body = async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) });
const writes = () => calls.filter((c) => c.url.includes(':commit') || c.method === 'PATCH');

test('form: a real message lands in the inbox', async () => {
  const r = await body(await form(post({ name: 'Bisi', phone: '+234 801 234 5678', message: 'Do you have size M?', startedAt: Date.now() - 10000 }), env));
  assert.equal(r.status, 200);
  const msg = [...docs.entries()].find(([k]) => k.startsWith('inbox/'))?.[1];
  assert.equal(msg.name, 'Bisi');
  assert.equal(msg.phone, '+2348012345678');
  assert.equal(msg.status, 'new');
});

test('form: bots get a polite yes and nothing is saved', async () => {
  assert.equal((await form(post({ name: 'x', phone: '08012345678', website: 'spam.com' }), env)).status, 200);
  assert.equal((await form(post({ name: 'x', phone: '08012345678', startedAt: Date.now() }), env)).status, 200);
  assert.equal(writes().length, 0);
});

test('form: email-only messages are fine, and the reply channel must have its detail', async () => {
  assert.equal((await form(post({ name: 'Bisi', email: 'bisi@example.com', prefers: 'email' }), env)).status, 200);
  const saved = [...docs.entries()].find(([k, v]) => k.startsWith('inbox/') && v.email === 'bisi@example.com')[1];
  assert.equal(saved.prefers, 'email');
  assert.equal((await form(post({ name: 'Bisi', email: 'bisi@example.com', prefers: 'call' }), env)).status, 400);
  assert.equal((await form(post({ name: 'Bisi', email: 'not-an-email' }), env)).status, 400);
});

test('form: no way to reply, bad numbers and other sites are refused', async () => {
  assert.equal((await form(post({ name: 'Bisi' }), env)).status, 400);
  assert.equal((await form(post({ name: 'Bisi', phone: '12' }), env)).status, 400);
  assert.equal((await form(post({ name: 'Bisi', phone: '08012345678' }, { Origin: 'https://evil.example' }), env)).status, 403);
});

test('track: counts a visit, its page and source', async () => {
  const r = await track(post({ e: 'view', p: 'home', s: 'instagram' }), env);
  assert.equal(r.status, 204);
  const day = docs.get(`insights/${today}`);
  assert.equal(day.views, 1);
  assert.equal(day.pages.home, 1);
  assert.equal(day.src.instagram, 1);
  assert.equal(day.date, today);
  await track(post({ e: 'wa' }), env);
  await track(post({ e: 'tap', c: 'email' }), env);
  await track(post({ e: 'tap', c: 'fax' }), env);
  await track(post({ e: 'view', p: 'home' }), env);
  assert.equal(docs.get(`insights/${today}`).views, 2);
  assert.equal(docs.get(`insights/${today}`).taps, 2);
  assert.equal(docs.get(`insights/${today}`).ch.whatsapp, 1);
  assert.equal(docs.get(`insights/${today}`).ch.email, 1);
  assert.equal(docs.get(`insights/${today}`).src.instagram, 1);
});

test('track: bots and junk are ignored', async () => {
  await track(post({ e: 'view', p: 'home' }, { 'User-Agent': 'Googlebot/2.1' }), env);
  await track(post({ e: 'nope' }), env);
  await track(post({ e: 'item', i: '../../bad' }), env);
  assert.equal(docs.has(`insights/${today}`), false);
});

test('publish: needs a signed-in team member', async () => {
  assert.equal((await publish(post({ action: 'start' }), env)).status, 401);
  assert.equal((await publish(post({ action: 'start' }, { Authorization: 'Bearer forged.token.here' }), env)).status, 401);
});

test('publish: an editor without "Can publish" is turned away', async () => {
  const r = await body(await publish(await authed(editor, { action: 'start' }), env));
  assert.equal(r.status, 403);
  assert.match(r.error, /Ready/);
});

test('publish: the owner starts a build and presses the deploy hook', async () => {
  const r = await body(await publish(await authed(owner, { action: 'start' }), env));
  assert.equal(r.status, 200);
  assert.equal(docs.get(`publishes/${r.id}`).status, 'building');
  assert.equal(docs.get(`publishes/${r.id}`).byName, 'Ada');
  assert.ok(calls.some((c) => c.url === env.DEPLOY_HOOK_URL));
  assert.equal((await publish(await authed(owner, { action: 'start' }), env)).status, 409);
});

test('publish: paused for maintenance', async () => {
  docs.set('config/plan', { ...defaultPlan('pro'), maintenance: { on: true, message: 'Back soon' } });
  const r = await body(await publish(await authed(owner, { action: 'start' }), env));
  assert.equal(r.status, 423);
});

test('team: the owner invites an editor and gets a login link to our admin', async () => {
  const r = await body(await team(await authed(owner, { action: 'invite', name: 'Kemi', email: 'Kemi@Shop.com' }), env));
  assert.equal(r.status, 200);
  assert.equal(r.link, `${kit.defaults.url}/admin/?mode=resetPassword&oobCode=CODE123`);
  assert.equal(docs.get('users/new-uid').email, 'kemi@shop.com');
  assert.equal(docs.get('users/new-uid').publish, false);
  const claims = calls.find((c) => c.body?.customAttributes);
  assert.deepEqual(JSON.parse(claims.body.customAttributes), { role: 'editor', publish: false });
});

test('team: editors cannot manage the team, and seats are limited', async () => {
  assert.equal((await team(await authed(editor, { action: 'invite', name: 'K', email: 'k@x.com' }), env)).status, 403);
  docs.set('config/plan', { ...defaultPlan('starter'), limits: { ...defaultPlan('starter').limits, logins: 2 } });
  const r = await body(await team(await authed(owner, { action: 'invite', name: 'K', email: 'k@x.com' }), env));
  assert.equal(r.status, 403);
  assert.match(r.error, /logins/);
});

test('media: signs uploads only inside the site folder', async () => {
  const ok = await body(await media(await authed(editor, { action: 'sign', folder: `site/${mainType}` }), env));
  assert.equal(ok.status, 200);
  assert.match(ok.signature, /^[0-9a-f]{40}$/);
  assert.equal(ok.apiKey, 'key');
  assert.equal(ok.secret, undefined, 'the secret never leaves the server');
  assert.equal((await media(await authed(editor, { action: 'sign', folder: 'other' }), env)).status, 400);
});

test('media: a photo used by a live entry cannot be deleted', { skip: !imageKey() && 'no photo field' }, async () => {
  docs.set(`${mainType}/i1`, item());
  assert.equal((await media(await authed(owner, { action: 'delete', publicId: 'site/a' }), env)).status, 409);
  docs.set(`${mainType}/i1`, item({ status: 'hidden' }));
  assert.equal((await media(await authed(owner, { action: 'delete', publicId: 'site/a' }), env)).status, 200);
});

test('schedule: due Ready entries go live and the site publishes', async () => {
  docs.set(`${mainType}/due`, item({ status: 'ready', goLiveAt: Date.now() - 60000 }));
  docs.set(`${mainType}/later`, item({ status: 'ready', goLiveAt: Date.now() + 3600000 }));
  docs.set(`${mainType}/broken`, item({ status: 'ready', goLiveAt: Date.now() - 60000, ...broken }));
  const r = await runSchedule(env);
  assert.equal(r.published, 1);
  assert.equal(docs.get(`${mainType}/due`).status, 'live');
  assert.equal(docs.get(`${mainType}/due`).goLiveAt, null);
  assert.equal(docs.get(`${mainType}/later`).status, 'ready');
  assert.equal(docs.get(`${mainType}/broken`).status, 'ready', 'an entry that fails its checks waits');
  assert.equal(docs.get(`publishes/${r.publishId}`).by, 'scheduler');
  assert.ok([...docs.values()].some((d) => d.type === 'entry.golive'));
});

test('schedule: does nothing on plans without scheduled drops', async () => {
  docs.set('config/plan', defaultPlan('growth'));
  docs.set(`${mainType}/due`, item({ status: 'ready', goLiveAt: Date.now() - 60000 }));
  const r = await runSchedule(env);
  assert.ok(r.skipped);
  assert.equal(docs.get(`${mainType}/due`).status, 'ready');
});

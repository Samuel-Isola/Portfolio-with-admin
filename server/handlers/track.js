import { loadPlan, loadSettings, serverDb, dayKey } from '../core.js';

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|lighthouse|headless|pingdom|uptime/i;
const KEY = /^[a-z0-9_-]{1,40}$/i;
const CHANNELS = ['whatsapp', 'call', 'sms', 'email'];
const SOURCES = ['instagram', 'whatsapp', 'google', 'facebook', 'tiktok', 'direct', 'other'];
const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export default async function track(request, env = {}) {
  if (request.method !== 'POST') return done();
  try {
    if (BOT.test(request.headers.get('User-Agent') || '')) return done();
    const text = await request.text();
    if (text.length > 500) return done();
    const b = JSON.parse(text || '{}');
    const plan = await loadPlan(env);
    if (!plan.features.insights) return done();

    const inc = {};
    if (b.e === 'view') {
      inc.views = 1;
      if (KEY.test(b.p || '')) inc[`pages.${b.p}`] = 1;
      if (b.s) inc[`src.${SOURCES.includes(b.s) ? b.s : 'other'}`] = 1;
    } else if (b.e === 'tap' || b.e === 'wa') {
      const ch = b.e === 'wa' ? 'whatsapp' : b.c;
      if (!CHANNELS.includes(ch)) return done();
      inc.taps = 1;
      inc[`ch.${ch}`] = 1;
    } else if (b.e === 'item' && KEY.test(b.i || '')) {
      inc[`items.${b.i}`] = 1;
    } else {
      return done();
    }
    const day = dayKey(Date.now(), (await loadSettings(env)).timezone);
    await serverDb(env).commit([{ op: 'increment', path: `insights/${day}`, data: inc, set: { date: day } }]);
  } catch (e) {
    console.error(e);
  }
  return done();
}

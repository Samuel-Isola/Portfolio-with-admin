import { handler, readJson, json, fail, loadPlan, loadSettings, serverDb, dayKey } from '../core.js';
import { newId } from '../../shared/content.js';

const TYPES = ['order', 'bulk', 'enquiry'];
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

const PREFERS = ['whatsapp', 'call', 'sms', 'email'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sameSite(request, siteUrl) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    return host === new URL(siteUrl).host || host === new URL(request.url).host;
  } catch { return false; }
}

export default handler(async (request, env) => {
  const settings = await loadSettings(env);
  if (!sameSite(request, settings.url)) fail(403, 'This form only works on the website it belongs to.');
  const b = await readJson(request, 8000);
  if (b.website || (b.startedAt && Date.now() - Number(b.startedAt) < 2500)) return json({ ok: true });

  const plan = await loadPlan(env);
  if (!plan.features.inbox) fail(403, 'This form is not switched on.');

  const msg = {
    type: TYPES.includes(b.type) ? b.type : 'enquiry',
    name: clip(b.name, 60),
    phone: clip(b.phone, 20).replace(/[^\d+]/g, ''),
    email: clip(b.email, 120).toLowerCase(),
    prefers: PREFERS.includes(b.prefers) ? b.prefers : '',
    company: clip(b.company, 80),
    item: clip(b.item, 80),
    itemId: clip(b.itemId, 40),
    size: clip(b.size, 20),
    qty: Math.max(0, Math.min(100000, Number.parseInt(b.qty, 10) || 0)),
    message: clip(b.message, 1000),
    page: clip(b.page, 40),
    status: 'new',
    createdAt: Date.now(),
  };
  if (!msg.name) fail(400, 'Please add your name.');
  if (msg.phone && !/^\+?\d{7,15}$/.test(msg.phone)) fail(400, 'Please check the phone number. Include the country code, like +234.');
  if (msg.email && !EMAIL_RE.test(msg.email)) fail(400, 'Please check the email address.');
  if (!msg.phone && !msg.email) fail(400, 'Please add a phone number or an email address so we can reply.');
  if (msg.prefers === 'email' && !msg.email) fail(400, 'You chose email for the reply. Please add your email address.');
  if (['whatsapp', 'call', 'sms'].includes(msg.prefers) && !msg.phone) fail(400, 'Please add your phone number so we can reply the way you chose.');
  const day = dayKey(Date.now(), settings.timezone);

  const db = serverDb(env);
  await db.commit([
    { op: 'create', path: `inbox/${newId()}`, data: msg },
    ...(plan.features.insights ? [{ op: 'increment', path: `insights/${day}`, data: { forms: 1 }, set: { date: day } }] : []),
  ]);
  return json({ ok: true });
});

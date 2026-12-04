import { writeFile } from 'node:fs/promises';
import { connect } from './_env.js';
import { defaultPlan, TIERS } from '../shared/plans.js';
import { ensureUser, setClaims, loginLink } from '../server/auth-admin.js';
import { buildRules, deploy } from './rules.js';
import { resolveSettings, settingsSeed, projectSeed } from '../shared/settings.js';
import { seoSeed } from '../shared/seo.js';

const args = {};
process.argv.slice(2).forEach((a, i, all) => { if (a.startsWith('--')) args[a.slice(2)] = all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true; });
const say = (s) => console.log(s);

const { env, kit, db, projectId } = await connect();
const defaults = resolveSettings({}, kit);
say(`Setting up ${defaults.name} on Firebase project ${projectId}\n`);

try {
  const plan = await db.get('config/plan');
  if (!plan || args['reset-plan']) {
    const tier = TIERS.includes(args.tier) ? args.tier : 'starter';
    await db.set('config/plan', defaultPlan(tier));
    say(`Plan: ${tier}`);
  } else say(`Plan: kept (${plan.tier}). Add --reset-plan --tier <starter|growth|pro> to replace it.`);
} catch (e) {
  if (e.status === 404 || /database/i.test(e.detail || '')) throw new Error('Firestore is not created yet. Firebase console > Build > Firestore Database > Create database.');
  throw e;
}
if (!(await db.get('config/site'))) {
  await db.set('config/site', { business: {}, contact: { main: '' } });
  say('Site info: created. The owner adds contact details on the Site info page.');
}
if (!(await db.get('config/settings'))) {
  await db.set('config/settings', settingsSeed(kit));
  say(`Site settings: created (${defaults.language}, ${defaults.timezone}, ${defaults.currency}).`);
}
const project = await db.get('config/project');
if (!project) {
  await db.set('config/project', projectSeed(kit, { name: args['owner-name'], email: args.owner && String(args.owner).trim().toLowerCase() }));
  say('Project settings: created with the owner and maker details.');
} else if (args.owner && !project.owner?.name) {
  await db.update('config/project', { 'owner.name': args['owner-name'] || 'Owner', 'owner.email': String(args.owner).trim().toLowerCase() });
}
if (!(await db.get('config/seo'))) {
  await db.set('config/seo', seoSeed(defaults));
  say('Search and sharing: created with the site name as the title.');
}

try {
  const { googleToken } = await import('../server/google.js');
  const r = await fetch(`https://identitytoolkit.googleapis.com/admin/v2/projects/${projectId}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await googleToken(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ signIn: { email: { enabled: true, passwordRequired: true } } }),
  });
  if (!r.ok) throw new Error(String(r.status));
  say('Sign-in: email and password is on.');
} catch {
  say('Sign-in: switch on Email/Password in Firebase console > Authentication > Sign-in method.');
}

const links = [];
async function person(email, name, role) {
  email = String(email).trim().toLowerCase();
  const uid = await ensureUser(env, email, name);
  if (role === 'super') {
    await setClaims(env, uid, { role: 'super', super: true });
    await db.set(`users/${uid}`, { name, email, role: 'super', hidden: true, active: false, createdAt: Date.now() });
  } else {
    await setClaims(env, uid, { role: 'owner' });
    const existing = await db.get(`users/${uid}`);
    await db.set(`users/${uid}`, { ...(existing || {}), name, email, role: 'owner', publish: true, active: true, invited: !existing?.lastSignIn, createdAt: existing?.createdAt || Date.now() });
  }
  links.push({ who: `${name} (${role})`, link: await loginLink(env, email) });
}
if (args.owner) await person(args.owner, args['owner-name'] || 'Owner', 'owner');
if (args.super) await person(args.super, args['super-name'] || kit.maker?.name || 'Site maker', 'super');
if (!args.owner && !args.super) say('People: none added. Use --owner and --super to add logins.');

const rules = buildRules();
await writeFile(new URL('../firestore.rules', import.meta.url), rules);
if (args['no-rules']) say('Rules: written to firestore.rules (not published).');
else await deploy(rules);

if (links.length) {
  say('\nSend each person their link. It opens the admin and asks them to choose a password.');
  say('Links work once and expire after about an hour. For a fresh owner link, run setup again. For staff, use Team > Send a new login link.\n');
  links.forEach((l) => say(`${l.who}:\n  ${l.link}\n`));
}
say('Done.');

import { handler, readJson, json, fail, staff, loadPlan, serverDb, canPublish, displayName } from '../core.js';
import { startPublish } from '../publish.js';
import { listDeploys, rollback, canListDeploys } from '../hosts.js';
import { newId } from '../../shared/content.js';

export default handler(async (request, env) => {
  const user = await staff(request, env);
  const { action, deployId, reason } = await readJson(request);
  const plan = await loadPlan(env, { fresh: true });

  if (action === 'start') {
    if (!canPublish(user, plan)) fail(403, 'Only the owner can publish. Mark your changes Ready and they will publish them.');
    const id = await startPublish(env, plan, { by: user.uid, byName: await displayName(env, user) });
    return json({ id });
  }

  if (action === 'deploys' || action === 'rollback') {
    if (!user.isOwner) fail(403, 'Only the owner can do this.');
    if (!plan.features.history && !user.super) fail(403, 'Site versions come with Pro.');
    if (!canListDeploys(env)) fail(500, 'Site versions are not set up yet. Ask your site maker.');
  }

  if (action === 'deploys') {
    const db = serverDb(env);
    const [deploys, pubs] = await Promise.all([listDeploys(env), db.query('publishes', { orderBy: [['startedAt', 'desc']], limit: 40 })]);
    const live = pubs.filter((p) => p.status === 'live');
    const named = deploys.map((d) => {
      const p = live.find((x) => Math.abs((x.finishedAt || x.startedAt) - d.at) < 10 * 60000);
      return { ...d, by: p?.byName || '' };
    });
    return json({ deploys: named });
  }

  if (action === 'rollback') {
    if (!deployId) fail(400, 'Pick a version.');
    await rollback(env, deployId);
    const byName = await displayName(env, user);
    await serverDb(env).create(`activity/${newId()}`, { type: 'site.rollback', title: 'Put an earlier site version back live', reason: String(reason || '').slice(0, 200), by: user.uid, byName, at: Date.now() });
    return json({ ok: true });
  }

  return fail(400, 'Unknown action.');
});

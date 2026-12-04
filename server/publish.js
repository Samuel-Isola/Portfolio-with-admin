import { serverDb, fail } from './core.js';
import { triggerBuild } from './hosts.js';
import { monthStart } from '../shared/plans.js';
import { newId } from '../shared/content.js';

const STALE = 20 * 60000;

export async function startPublish(env, plan, { by, byName }) {
  if (!env.DEPLOY_HOOK_URL) fail(500, 'Publishing is not set up yet. Ask your site maker.');
  const db = serverDb(env);
  if (plan.maintenance.on && by !== 'scheduler') fail(423, plan.maintenance.message || 'Updates are paused for maintenance.');

  const month = await db.query('publishes', { where: [['startedAt', '>=', monthStart()]], orderBy: [['startedAt', 'desc']], limit: 200 });
  const running = month.find((p) => p.status === 'building');
  if (running && Date.now() - running.startedAt < STALE) fail(409, 'A publish is already running. It usually takes about a minute.');
  if (running) await db.update(`publishes/${running.id}`, { status: 'failed', finishedAt: Date.now(), errors: [{ message: 'The build stopped without reporting back. Try publishing again.' }] });

  const used = month.filter((p) => p.status !== 'failed').length;
  if (used >= plan.limits.publishesPerMonth) {
    fail(429, `You've used all ${plan.limits.publishesPerMonth} publishes for this month. They reset on the 1st, or ask about a bigger plan.`);
  }

  const id = newId();
  await db.create(`publishes/${id}`, { status: 'building', startedAt: Date.now(), by, byName, errors: [] });
  try {
    await triggerBuild(env);
  } catch (e) {
    await db.update(`publishes/${id}`, { status: 'failed', finishedAt: Date.now(), errors: [{ message: "The site host didn't answer. Nothing changed. Try again in a minute." }] });
    console.error(e);
    fail(502, "The site host didn't answer. Nothing changed. Try again in a minute.");
  }
  return id;
}

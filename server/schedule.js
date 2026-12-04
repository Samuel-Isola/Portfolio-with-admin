import { serverDb, loadPlan } from './core.js';
import { startPublish } from './publish.js';
import { types, typeKeys } from '../shared/schema.js';
import { allowedTypes } from '../shared/plans.js';
import { validateEntry } from '../shared/checks.js';
import { entryTitle, newId } from '../shared/content.js';

const BY = { by: 'scheduler', byName: 'Scheduled drop' };

export async function runSchedule(env, now = Date.now()) {
  const plan = await loadPlan(env, { fresh: true });
  if (!plan.features.schedule) return { skipped: 'Scheduled drops are not on this plan.' };
  if (plan.maintenance.on) return { skipped: 'Updates are paused.' };
  const db = serverDb(env);

  const building = await db.query('publishes', { where: [['status', '==', 'building']], limit: 1 });
  if (building.length && now - building[0].startedAt < 20 * 60000) return { skipped: 'A publish is running.' };

  const due = [];
  let live = 0;
  for (const t of allowedTypes(plan, typeKeys)) {
    live += await db.count(t, { where: [['status', '==', 'live']] });
    const rows = await db.query(t, { where: [['goLiveAt', '<=', now]], limit: 100 });
    for (const e of rows) {
      if (e.status === 'ready' && !validateEntry(types[t], e).length) due.push({ t, e });
    }
  }
  if (!due.length) return { published: 0 };

  const room = Math.max(0, plan.limits.liveEntries - live);
  const go = due.slice(0, room);
  if (!go.length) return { skipped: 'The plan has no room for more live entries.' };

  const at = Date.now();
  await db.commit([
    ...go.map(({ t, e }) => ({ op: 'update', path: `${t}/${e.id}`, data: { status: 'live', goLiveAt: null, updatedAt: at, updatedBy: BY.by, updatedByName: BY.byName } })),
    ...(plan.features.activity ? go.map(({ t, e }) => ({
      op: 'create', path: `activity/${newId()}`,
      data: { type: 'entry.golive', col: t, id: e.id, title: `${entryTitle(types[t], e)} went live on schedule`, by: BY.by, byName: BY.byName, at },
    })) : []),
  ]);

  try {
    const id = await startPublish(env, plan, BY);
    return { published: go.length, publishId: id };
  } catch (err) {
    await db.create(`publishes/${newId()}`, {
      status: 'failed', startedAt: at, finishedAt: Date.now(), ...BY,
      errors: [{ message: `${go.length === 1 ? 'A scheduled item is' : `${go.length} scheduled items are`} set live but the site could not publish: ${err.message}` }],
    });
    return { published: 0, error: err.message };
  }
}

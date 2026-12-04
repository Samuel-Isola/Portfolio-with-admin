import { readFile, rm } from 'node:fs/promises';
import { loadEnv, connect, HANDOFF } from './_env.js';

const env0 = await loadEnv();
const handoff = await readFile(HANDOFF, 'utf8').then(JSON.parse, () => null);
if (!env0.GOOGLE_SERVICE_ACCOUNT || !handoff) {
  console.log('Nothing to mark live.');
} else {
  const { db } = await connect();
  const at = Date.now();
  await db.commit([
    ...Object.entries(handoff.pages).map(([key, snap]) => ({ op: 'update', path: `pages/${key}`, data: { _live: snap } })),
    ...(handoff.id ? [{ op: 'update', path: `publishes/${handoff.id}`, data: { status: 'live', finishedAt: at, entries: handoff.live } }] : []),
  ]);
  await rm(HANDOFF, { force: true });
  console.log(handoff.id ? 'Publish marked live.' : 'Page snapshots saved (this build came from a code push).');
}

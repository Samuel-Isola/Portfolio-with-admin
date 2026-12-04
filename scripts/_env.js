import { readFile } from 'node:fs/promises';

export async function loadEnv() {
  const env = {};
  try {
    const text = await readFile(new URL('../.env', import.meta.url), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      env[m[1]] = v;
    }
  } catch {}
  return { ...env, ...process.env };
}

export async function connect() {
  const env = await loadEnv();
  const kit = (await import('../shared/site.config.js')).default;
  const { createFirestore } = await import('../shared/firestore.js');
  const { googleToken } = await import('../server/google.js');
  const projectId = env.FIREBASE_PROJECT_ID || kit.firebase.projectId;
  if (!projectId) throw new Error('Add your Firebase project ID to shared/site.config.js (firebase.projectId).');
  if (!env.GOOGLE_SERVICE_ACCOUNT) throw new Error('GOOGLE_SERVICE_ACCOUNT is not set. Put it in .env (local) or the host settings.');
  const db = createFirestore({ projectId, getToken: () => googleToken(env) });
  return { env, kit, db, projectId };
}

export const HANDOFF = new URL('../.kit-publish.json', import.meta.url);

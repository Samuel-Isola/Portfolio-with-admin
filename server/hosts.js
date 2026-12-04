const cf = (env) => ({
  base: `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/pages/projects/${env.CF_PROJECT_NAME}`,
  headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
});
const nl = (env) => ({
  base: `https://api.netlify.com/api/v1/sites/${env.NETLIFY_SITE_ID}`,
  headers: { Authorization: `Bearer ${env.NETLIFY_TOKEN}`, 'Content-Type': 'application/json' },
});

const isNetlify = (env) => String(env.HOST || '').toLowerCase() === 'netlify';

async function call(url, opts) {
  const r = await fetch(url, opts);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Host said ${r.status}: ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}

export async function triggerBuild(env) {
  if (!env.DEPLOY_HOOK_URL) throw new Error('DEPLOY_HOOK_URL is not set.');
  const r = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
  if (!r.ok) throw new Error(`Deploy hook said ${r.status}`);
}

export function canListDeploys(env) {
  return isNetlify(env) ? !!(env.NETLIFY_SITE_ID && env.NETLIFY_TOKEN) : !!(env.CF_ACCOUNT_ID && env.CF_PROJECT_NAME && env.CF_API_TOKEN);
}

export async function listDeploys(env) {
  if (isNetlify(env)) {
    const { base, headers } = nl(env);
    const [site, rows] = await Promise.all([call(base, { headers }), call(`${base}/deploys?per_page=30`, { headers })]);
    return rows.filter((d) => d.state === 'ready' && d.context === 'production')
      .map((d) => ({ id: d.id, at: Date.parse(d.published_at || d.created_at), current: d.id === site.published_deploy?.id }));
  }
  const { base, headers } = cf(env);
  const d = await call(`${base}/deployments?env=production&per_page=30`, { headers });
  const rows = (d.result || []).filter((x) => x.latest_stage?.status === 'success' || x.latest_stage?.name === 'deploy');
  const project = await call(base, { headers });
  const currentId = project.result?.canonical_deployment?.id;
  return rows.map((x) => ({ id: x.id, at: Date.parse(x.created_on), current: x.id === currentId }));
}

export async function rollback(env, id) {
  if (isNetlify(env)) {
    const { base, headers } = nl(env);
    return call(`${base}/deploys/${encodeURIComponent(id)}/restore`, { method: 'POST', headers });
  }
  const { base, headers } = cf(env);
  return call(`${base}/deployments/${encodeURIComponent(id)}/rollback`, { method: 'POST', headers });
}

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './_env.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.env.PORT || 5173);
const env = await loadEnv();
const siteRoot = join(root, env.SITE_DIR || 'site');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};
const PRIVATE = /^\/(\.env|\.kit-publish\.json|server\/|scripts\/|node_modules\/|workers\/|netlify\/|functions\/)/;
const API = new Set(['media', 'publish', 'team', 'form', 'track']);

async function api(name, req, res) {
  if (!env.GOOGLE_SERVICE_ACCOUNT) {
    if (name === 'track') { res.writeHead(204).end(); return; }
    res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Add a .env file to use the server functions locally (see docs/LOCAL.md).' }));
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const { default: handler } = await import(`../server/handlers/${name}.js`);
  const response = await handler(request, env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function find(pathname) {
  for (const base of [root, siteRoot]) {
    let path = normalize(join(base, decodeURIComponent(pathname)));
    if (!path.startsWith(base)) return { status: 403 };
    let s = await stat(path).catch(() => null);
    if (s?.isDirectory()) {
      if (!pathname.endsWith('/')) return { redirect: `${pathname}/` };
      path = join(path, 'index.html');
      s = await stat(path).catch(() => null);
    }
    if (s?.isFile()) return { path };
  }
  return { status: 404 };
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const name = url.pathname.match(/^\/api\/([a-z]+)$/)?.[1];
    if (name && API.has(name)) return await api(name, req, res);
    if (PRIVATE.test(url.pathname)) { res.writeHead(404).end(); return; }
    const hit = await find(url.pathname);
    if (hit.redirect) { res.writeHead(301, { location: hit.redirect + url.search }).end(); return; }
    if (!hit.path) { res.writeHead(hit.status, { 'content-type': 'text/plain' }).end(hit.status === 404 ? 'Not found' : ''); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(hit.path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(hit.path));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'content-type': 'text/plain' }).end(String(e));
  }
}).listen(port, () => {
  console.log(`Admin (sample data): http://localhost:${port}/admin/?demo`);
  console.log(`Admin (your project): http://localhost:${port}/admin/${env.GOOGLE_SERVICE_ACCOUNT ? '' : '  (add .env first, see docs/LOCAL.md)'}`);
  console.log(`Website:              http://localhost:${port}/`);
});

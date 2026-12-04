import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { types, pages, site, typeKeys } from '../shared/schema.js';
import { SYSTEM_FIELDS, optionValues } from '../shared/content.js';
import { settingsDef, projectDef } from '../shared/settings.js';
import { seoDef } from '../shared/seo.js';

const STATUSES = ['draft', 'ready', 'live', 'hidden'];
const q = (a) => `[${a.map((s) => `'${s}'`).join(', ')}]`;
const slack = (max) => max * 2 + 20;

function fieldCheck(v, f) {
  switch (f.type) {
    case 'text': case 'textarea':
      return `(${v} is string && ${v}.size() <= ${slack(f.max || 500)})`;
    case 'url': case 'email': case 'phone':
      return `(${v} is string && ${v}.size() <= 300)`;
    case 'money': case 'number':
      return `(${v} == null || ${v} is number)`;
    case 'date':
      return `(${v} == null || ${v} is int)`;
    case 'toggle':
      return `${v} is bool`;
    case 'select':
      return `(${v} == null || ${v} == '' || ${v} in ${q(optionValues(f.options))})`;
    case 'color':
      return `(${v} == null || ${v} == '' || (${v} is string && ${v}.matches('^#[0-9a-fA-F]{6}$')))`;
    case 'currency':
      return `(${v} is string && ${v}.matches('^[A-Z]{3}$'))`;
    case 'timezone':
      return `(${v} is string && ${v}.size() <= 64 && ${v}.matches('^[A-Za-z0-9_+/-]+$'))`;
    case 'locale':
      return `(${v} is string && ${v}.size() <= 35 && ${v}.matches('^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'))`;
    case 'keywords':
      return `(${v} is list && ${v}.size() <= 10)`;
    case 'image':
      return `(${v} == null || (${v} is map && ${v}.keys().hasOnly(['id', 'w', 'h', 'alt', 'focus', 'src']) && ${v}.id is string && ${v}.id.size() <= 300))`;
    case 'tags':
      return `(${v} is list && ${v}.size() <= ${f.options.length} && ${v}.toSet().difference(${q(f.options)}.toSet()).size() == 0)`;
    case 'images':
      return `(${v} is list && ${v}.size() <= ${f.max || 10})`;
    case 'list':
      return `(${v} is list && ${v}.size() <= ${f.max || 50})`;
    default:
      return 'true';
  }
}

const optional = (obj, key, f) => `(!('${key}' in ${obj}) || ${fieldCheck(`${obj}.${key}`, f)})`;

function typeBlock(key, def, first) {
  const fields = Object.keys(def.fields);
  const checks = Object.entries(def.fields).map(([k, f]) => `        && ${optional('d', k, f)}`).join('\n');
  const fn = `valid_${key}`;
  return `
    function ${fn}(d) {
      return d.keys().hasOnly(${q([...fields, ...SYSTEM_FIELDS])})
        && d.get('status', 'draft') in ${q(STATUSES)}
        && (!('order' in d) || d.order is number)
        && (!('imageIds' in d) || (d.imageIds is list && d.imageIds.size() <= 60))
        && (!('goLiveAt' in d) || d.goLiveAt == null || d.goLiveAt is int)
${checks};
    }
    match /${key}/{id} {
      allow read: if isStaff();
      allow create: if canWrite() && ${first ? 'true' : "has('allTypes')"} && stamped() && statusOk() && ${fn}(request.resource.data);
      allow update: if canWrite() && ${first ? 'true' : "has('allTypes')"} && stamped() && statusOk() && ${fn}(request.resource.data);
      allow delete: if canWrite() && (canPublish() || resource.data.get('status', 'draft') != 'live');
    }`;
}

function sectionedCheck(def, extraKeys = []) {
  const lines = [];
  for (const [sKey, s] of Object.entries(def.sections)) {
    const inner = Object.entries(s.fields).map(([k, f]) => optional(`d.${sKey}`, k, f)).join('\n          && ');
    lines.push(`(!('${sKey}' in d) || (d.${sKey} is map && d.${sKey}.keys().hasOnly(${q(Object.keys(s.fields))})\n          && ${inner}))`);
  }
  return `d.keys().hasOnly(${q([...Object.keys(def.sections), ...extraKeys])})\n        && ${lines.join('\n        && ')}`;
}

export function buildRules() {
  const pageKeys = Object.keys(pages);
  return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function role() { return signedIn() ? request.auth.token.get('role', '') : ''; }
    function isSuper() { return signedIn() && request.auth.token.get('super', false) == true; }
    function isOwner() { return role() == 'owner' || isSuper(); }
    function isStaff() { return role() in ['owner', 'editor'] || isSuper(); }
    function plan() { return get(/databases/$(database)/documents/config/plan).data; }
    function has(f) { return isSuper() || plan().features.get(f, false) == true; }
    function paused() { return !isSuper() && plan().get('maintenance', {}).get('on', false) == true; }
    function canWrite() { return isStaff() && !paused(); }
    function canPublish() { return isOwner() || (role() == 'editor' && request.auth.token.get('publish', false) == true && has('directPublish')); }
    function stamped() { return request.resource.data.get('updatedBy', '') == request.auth.uid && request.resource.data.get('updatedAt', 0) is int; }
    function statusOk() {
      let s = request.resource.data.get('status', 'draft');
      return canPublish() || s in ['draft', 'ready'] || (resource != null && s == resource.data.get('status', 'draft'));
    }
${typeKeys.map((k, i) => typeBlock(k, types[k], i === 0)).join('\n')}

${pageKeys.map((k) => `    function validPage_${k}(d) {
      return ${sectionedCheck(pages[k], ['_live', 'updatedAt', 'updatedBy', 'updatedByName'])};
    }`).join('\n')}
    match /pages/{key} {
      allow read: if isStaff();
      allow create, update: if canWrite() && stamped()
        && !request.resource.data.diff(resource == null ? {} : resource.data).affectedKeys().hasAny(['_live'])
        && (${pageKeys.map((k) => `(key == '${k}' && validPage_${k}(request.resource.data))`).join('\n          || ')});
    }

    function validSite(d) {
      return ${sectionedCheck(site, ['care', 'updatedAt', 'updatedBy', 'updatedByName'])}
        && (!('care' in d) || (d.care is map && d.care.keys().hasOnly(['hiddenUntil', 'never'])));
    }
    match /config/site {
      allow read: if isStaff();
      allow create, update: if isOwner() && !paused() && validSite(request.resource.data);
    }
    function validSettings(d) {
      return ${sectionedCheck(settingsDef, ['updatedAt', 'updatedBy', 'updatedByName'])};
    }
    match /config/settings {
      allow read: if isStaff();
      allow create, update: if isOwner() && !paused() && validSettings(request.resource.data);
    }

    function validProject(d) {
      return ${sectionedCheck(projectDef, ['updatedAt', 'updatedBy', 'updatedByName'])};
    }
    match /config/project {
      allow read: if isOwner();
      allow create, update: if isOwner() && !paused() && validProject(request.resource.data)
        && (isSuper() || !request.resource.data.diff(resource == null ? {} : resource.data).affectedKeys().hasAny(['maker']));
    }

    function validSeo(d) {
      return ${sectionedCheck(seoDef, ['updatedAt', 'updatedBy', 'updatedByName'])};
    }
    match /config/seo {
      allow read: if isStaff();
      allow create, update: if isOwner() && !paused() && validSeo(request.resource.data);
    }

    match /config/plan {
      allow read: if isStaff();
      allow write: if isSuper();
    }

    match /media/{id} {
      allow read: if isStaff();
      allow create, update: if canWrite() && has('media')
        && request.resource.data.keys().hasOnly(['publicId', 'w', 'h', 'bytes', 'format', 'alt', 'focus', 'src', 'createdAt', 'by', 'updatedAt', 'updatedBy', 'updatedByName'])
        && request.resource.data.get('alt', '') is string && request.resource.data.get('alt', '').size() <= 200;
    }

    match /inbox/{id} {
      allow read: if isStaff() && has('inbox');
      allow update: if canWrite() && has('inbox')
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'handledBy', 'handledAt'])
        && request.resource.data.status in ['new', 'replied', 'done'];
      allow delete: if isOwner() && has('inbox');
    }

    match /publishes/{id} { allow read: if isStaff(); }
    match /insights/{day} { allow read: if isStaff() && has('insights'); }

    match /activity/{id} {
      allow read: if isOwner() && has('history');
      allow create: if isStaff() && has('activity')
        && request.resource.data.by == request.auth.uid
        && request.resource.data.keys().hasOnly(['type', 'col', 'id', 'title', 'before', 'reason', 'by', 'byName', 'at'])
        && request.resource.data.type in ['entry.update', 'entry.delete', 'entry.restore', 'entry.undelete', 'publish'];
    }

    match /users/{uid} {
      allow read: if isOwner() || (signedIn() && request.auth.uid == uid);
      allow update: if signedIn() && request.auth.uid == uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['lastSignIn', 'invited'])
        && request.resource.data.invited == false && request.resource.data.lastSignIn is int;
    }
  }
}
`;
}

export async function deploy(source) {
  const { loadEnv } = await import('./_env.js');
  const { googleToken } = await import('../server/google.js');
  const env = await loadEnv();
  const kit = (await import('../shared/site.config.js')).default;
  const projectId = env.FIREBASE_PROJECT_ID || kit.firebase.projectId;
  const token = await googleToken(env);
  const api = `https://firebaserules.googleapis.com/v1/projects/${projectId}`;
  const call = async (url, method, body) => {
    const r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${method} ${url}: ${d.error?.message || r.status}`);
    return d;
  };
  const rs = await call(`${api}/rulesets`, 'POST', { source: { files: [{ name: 'firestore.rules', content: source }] } });
  const release = `projects/${projectId}/releases/cloud.firestore`;
  try {
    await call(`https://firebaserules.googleapis.com/v1/${release}`, 'PATCH', { release: { name: release, rulesetName: rs.name } });
  } catch {
    await call(`${api}/releases`, 'POST', { name: release, rulesetName: rs.name });
  }
  console.log(`Rules published to ${projectId}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = buildRules();
  await writeFile(new URL('../firestore.rules', import.meta.url), source);
  console.log('Wrote firestore.rules');
  if (process.argv.includes('--deploy')) await deploy(source);
}

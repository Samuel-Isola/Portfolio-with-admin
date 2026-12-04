import { html, raw, setHtml, on } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox, askText } from '../core/ui.js';
import { ago, dateTime, plural, fmt } from '../core/format.js';
import { formatValue } from '../../shared/content.js';

const TABS = [['changes', 'Changes'], ['deleted', 'Deleted'], ['site', 'Site versions']];
const VERB = { 'entry.update': 'edited', 'entry.restore': 'restored an earlier version of', 'entry.undelete': 'brought back', 'entry.delete': 'deleted', publish: '', 'site.rollback': '', 'entry.golive': '' };

export default async function history(page, ctx) {
  const { store, kit } = ctx;
  const tab = TABS.some(([k]) => k === ctx.params[0]) ? ctx.params[0] : 'changes';

  const tabs = html`<nav class="chips" aria-label="History">${TABS.map(([k, label]) => html`<a class="chip" href="#/history/${k}" ${k === tab ? raw('aria-current="page"') : ''}>${label}</a>`)}</nav>`;
  setHtml(page, html`${tabs}<div data-body><div class="sk sk-row"></div><div class="sk sk-row"></div></div>`);
  const body = page.querySelector('[data-body]');

  if (tab === 'site') return siteVersions(body, ctx);

  const acts = await store.activity({ fresh: true });
  if (!ctx.alive) return;

  const current = new Map();
  for (const t of store.allowedTypes(true)) for (const e of await store.entries(t).catch(() => [])) current.set(`${t}/${e.id}`, e);
  const diff = (a) => {
    const def = store.types[a.col];
    const now = current.get(`${a.col}/${a.id}`);
    if (!def || !now || !a.before) return [];
    const out = [];
    for (const [k, f] of Object.entries(def.fields)) {
      if (JSON.stringify(a.before[k] ?? null) === JSON.stringify(now[k] ?? null)) continue;
      const was = f.type === 'images' ? formatValue(f, a.before[k]) : formatValue(f, a.before[k], fmt());
      out.push(`${f.label} was ${was || 'empty'}`);
    }
    if ((a.before.status || 'draft') !== (now.status || 'draft')) out.push(`Status was ${a.before.status || 'draft'}`);
    return out;
  };

  const rows = acts.filter((a) => (tab === 'deleted' ? a.type === 'entry.delete' : a.type !== 'entry.delete'));
  const draw = () => {
    if (!rows.length) {
      setHtml(body, html`<div class="card empty">${icon('undo', 28)}<p class="h2">${tab === 'deleted' ? 'Nothing deleted lately' : 'No changes yet'}</p><p class="small">${tab === 'deleted' ? 'Deleted entries show up here, so you can bring them back.' : 'Each time someone edits an entry, the version before is kept here.'}</p></div>`);
      return;
    }
    setHtml(body, html`<p class="small muted">${tab === 'deleted' ? 'Bring back an entry someone deleted. It returns as it was, as a draft if it was live.' : 'The last 80 changes. Restoring puts that version back in the admin; publish to show it on the site.'}</p>
      <div class="list">${rows.map((a) => {
        const changes = a.type === 'entry.update' ? diff(a) : [];
        const exists = current.has(`${a.col}/${a.id}`);
        const can = (a.type === 'entry.update' && exists && changes.length) || (a.type === 'entry.delete' && !exists);
        return html`<div class="li li-tall">
          ${icon({ publish: 'rocket', 'site.rollback': 'undo', 'entry.delete': 'trash', 'entry.golive': 'clock' }[a.type] || 'file')}
          <span class="li-main"><span class="li-title">${VERB[a.type] ? html`${a.byName || 'Someone'} ${VERB[a.type]} ${a.title}` : html`${a.title}${a.byName ? ` (${a.byName})` : ''}`}</span>
            <span class="li-sub" title="${dateTime(a.at)}">${ago(a.at)}${changes.length ? ` · ${changes.slice(0, 2).join(' · ')}${changes.length > 2 ? ` · +${changes.length - 2} more` : ''}` : ''}${a.reason ? ` · ${a.reason}` : ''}</span></span>
          ${can ? html`<button type="button" class="btn btn-sm" data-act="restore" data-id="${a.id}">${a.type === 'entry.delete' ? 'Bring back' : 'Restore'}</button>` : ''}
        </div>`;
      })}</div>`);
  };
  draw();

  ctx.act({
    restore: async (b) => {
      const a = rows.find((x) => x.id === b.dataset.id);
      const del = a.type === 'entry.delete';
      const ok = await confirmBox({
        title: del ? `Bring back ${a.title}?` : `Restore this version of ${a.title}?`,
        body: del ? 'It comes back as it was when deleted.' : `It replaces what is there now${diff(a).length ? ` (${diff(a).join(', ')})` : ''}. The current version is kept here too.`,
        ok: del ? 'Bring back' : 'Restore',
      });
      if (!ok) return;
      const before = { ...a.before };
      if (before.status === 'live') before.status = del ? 'draft' : before.status;
      const now = current.get(`${a.col}/${a.id}`);
      if (now && !del) await store.log('entry.update', { col: a.col, id: a.id, title: a.title, before: Object.fromEntries(Object.entries(now).filter(([k]) => k !== 'id')) });
      await store.restore({ ...a, before });
      toast(del ? `${a.title} is back as a draft.` : `${a.title} restored. Publish to show it on the site.`, { action: { label: 'Open the entry', run: () => ctx.nav(`#/edit/${a.col}/${a.id}`) } });
      ctx.nav(`#/history/${tab}?t=${Date.now()}`);
    },
  });
}

async function siteVersions(body, ctx) {
  const { store, kit } = ctx;
  let deploys = [];
  try { ({ deploys } = await store.deploys()); }
  catch (e) { setHtml(body, html`<div class="card card-bad"><p class="small">${e.message}</p></div>`); return; }
  if (!ctx.alive) return;
  if (!deploys.length) {
    setHtml(body, html`<div class="card empty">${icon('rocket', 28)}<p class="h2">No site versions yet</p><p class="small">Each publish makes a version you can go back to.</p></div>`);
    return;
  }
  setHtml(body, html`
    <div class="notice notice-info">${icon('info', 18)}<span>If something looks wrong on the site after a publish, put the version before it back live. It takes about a minute. Your admin stays as it is, so you can fix the problem and publish again.</span></div>
    <div class="list">${deploys.slice(0, 20).map((d, i) => html`<div class="li li-tall">
      ${icon('rocket')}
      <span class="li-main"><span class="li-title">${dateTime(d.at)}</span><span class="li-sub">${d.by ? `Published by ${d.by}` : 'Published'} · ${ago(d.at)}</span></span>
      ${d.current ? html`<span class="pill s-live">Live now</span>` : html`<button type="button" class="btn btn-sm" data-act="rollback" data-id="${d.id}" data-at="${d.at}">Put back live</button>`}
    </div>`)}</div>
    <p class="tiny muted">${plural(Math.min(deploys.length, 20), 'version')} shown.</p>`);

  ctx.act({
    rollback: async (b) => {
      const reason = await askText({ title: 'Put this version back live?', label: 'What went wrong? (for your records)', placeholder: 'The new banner covered the menu', ok: 'Put it back live', required: false });
      if (reason === null) return;
      await store.rollback(b.dataset.id, reason);
      toast('That version is going back live. The site updates in about a minute.');
      ctx.nav(`#/history/site?t=${Date.now()}`);
    },
  });
}

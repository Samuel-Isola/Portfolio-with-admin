import { html, setHtml, on, pct } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmBox, copyText, sheet } from '../core/ui.js';
import { contactHref } from '../../shared/contact.js';
import { ago, plural } from '../core/format.js';

export default async function team(page, ctx) {
  const { store, access, kit } = ctx;
  let users = await store.users({ fresh: true });
  if (!ctx.alive) return;
  const limit = store.plan.limits.logins;
  const canDirect = access.can('directPublish');
  let invite = null;
  const inviteText = (i) => `Hi ${i.name}, here's your login for the ${store.settings.name} website admin. Open this link and choose a password: ${i.link}\n\nThe link works once.`;

  const draw = () => {
    const active = users.filter((u) => u.active !== false);
    const p = pct(active.length, limit);
    const full = active.length >= limit;
    setHtml(page, html`
      <section class="card" aria-labelledby="seat-h">
        <div class="usage"><div class="usage-head"><span class="strong" id="seat-h">Logins</span><span>${active.length} of ${limit} used</span></div>
          <div class="meter ${p >= 100 ? 'is-full' : p >= 80 ? 'is-warn' : ''}" role="img" aria-label="${active.length} of ${limit} logins used"><i data-css="--w:${p}%"></i></div></div>
        <p class="tiny muted">Everyone gets their own login, so you can see who changed what and remove someone without changing your password.</p>
      </section>

      <section class="stack-sm" aria-labelledby="mem-h">
        <h2 class="eyebrow" id="mem-h">People</h2>
        <div class="list">${users.map((u) => {
          const me = u.id === store.user.uid;
          const owner = u.role === 'owner';
          return html`<div class="li li-tall">
            <span class="mono">${(u.name || u.email || '?').slice(0, 1).toUpperCase()}</span>
            <span class="li-main"><span class="li-title">${u.name || u.email}${me ? html` <span class="tag t-you">You</span>` : ''}</span>
              <span class="li-sub">${u.email}${u.invited ? ' · invite sent' : u.lastSignIn ? ` · signed in ${ago(u.lastSignIn)}` : ''}</span></span>
            ${owner ? html`<span class="tag t-owner">Owner</span>` : html`
              <span class="row">
                ${canDirect ? html`<label class="switch switch-sm" title="Lets them publish without waiting for you"><input type="checkbox" role="switch" data-publish="${u.id}" ${u.publish ? 'checked' : ''}><span class="switch-ui"></span><span class="tiny hide-m">Can publish</span><span class="sr-only">${u.name} can publish</span></label>` : ''}
                <button type="button" class="icon-btn" data-act="member" data-id="${u.id}" aria-label="Options for ${u.name || u.email}">${icon('more', 18)}</button>
              </span>`}
          </div>`;
        })}</div>
        ${canDirect ? html`<p class="tiny muted">"Can publish" lets an editor put changes live without waiting for you. Everyone else marks entries Ready, and you publish.</p>` : ''}
      </section>

      ${invite ? html`<section class="card card-ok" aria-live="polite">
        <h2 class="h2">Invite ready for ${invite.name}</h2>
        <p class="small">Send them this link. They choose a password and they're in. It works once.</p>
        <input class="input input-sm" readonly value="${invite.link}" aria-label="Invite link">
        <div class="row-wrap">
          <button type="button" class="btn btn-sm" data-act="copy-link">${icon('copy', 16)} Copy link</button>
          ${invite.email ? html`<a class="btn btn-sm btn-primary" href="${contactHref('email', { email: invite.email }, { subject: `Your login for the ${store.settings.name} admin`, text: inviteText(invite) })}">${icon('mail', 16)} Email it</a>` : ''}
          <a class="btn btn-sm" href="https://wa.me/?text=${encodeURIComponent(inviteText(invite))}" target="_blank" rel="noopener">${icon('chat', 16)} Send on WhatsApp</a>
          <button type="button" class="btn btn-sm btn-ghost" data-act="invite-done">Done</button>
        </div>
      </section>` : ''}

      <section class="card" aria-labelledby="inv-h">
        <h2 class="h2" id="inv-h">Add someone</h2>
        ${full ? html`<p class="small">All ${plural(limit, 'login')} on your plan are in use. Remove someone first, or <a href="#/plan">see bigger plans</a>.</p>` : html`
        <form class="stack" data-invite novalidate>
          <div class="grid2 grid-1m">
            <div class="field"><label class="label" for="inv-name">Name</label><input id="inv-name" class="input" name="name" required maxlength="40" autocomplete="off"></div>
            <div class="field"><label class="label" for="inv-email">Email</label><input id="inv-email" class="input" name="email" type="email" required autocomplete="off" autocapitalize="off" spellcheck="false"></div>
          </div>
          <p class="help">They join as an editor: they can add and edit entries and page text, and mark things ready for you to publish.</p>
          <div><button type="submit" class="btn btn-primary">${icon('plus', 18)} Create invite</button></div>
        </form>`}
      </section>`);
  };
  draw();

  const reload = async () => { users = await store.users({ fresh: true }); if (ctx.alive) draw(); };

  const offs = [
    on(page, 'submit', '[data-invite]', async (form, e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      const email = form.email.value.trim().toLowerCase();
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Add their name and a full email address.', { tone: 'bad' });
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        const r = await store.team('invite', { name, email });
        invite = { name, email, link: r.link };
        await reload();
      } catch (err) { btn.disabled = false; toast(err.message, { tone: 'bad' }); }
    }),
    on(page, 'change', '[data-publish]', async (el) => {
      const u = users.find((x) => x.id === el.dataset.publish);
      el.disabled = true;
      try {
        await store.team('setPublish', { uid: u.id, on: el.checked });
        u.publish = el.checked;
        toast(el.checked ? `${u.name} can publish now. It applies the next time they open the admin.` : `${u.name} now marks things ready for you.`);
      } catch (err) { el.checked = !el.checked; toast(err.message, { tone: 'bad' }); }
      el.disabled = false;
    }),
  ];

  ctx.act({
    'copy-link': async () => { if (await copyText(invite.link)) toast('Link copied.'); },
    'invite-done': () => { invite = null; draw(); },
    member: async (b) => {
      const u = users.find((x) => x.id === b.dataset.id);
      await sheet(u.name || u.email, [
        { label: 'Send a new login link', icon: 'refresh', sub: 'If they lost the invite or forgot their password', run: async () => {
          const r = await store.team('resend', { uid: u.id });
          invite = { name: u.name || u.email, email: u.email, link: r.link };
          draw();
        } },
        { label: 'Remove from the team', icon: 'trash', danger: true, sub: 'They can no longer sign in', run: async () => {
          if (!(await confirmBox({ title: `Remove ${u.name || u.email}?`, body: 'Their login stops working straight away. What they made stays.', ok: 'Remove', danger: true }))) return;
          await store.team('remove', { uid: u.id });
          toast(`${u.name || 'They'} can no longer sign in.`);
          await reload();
        } },
      ]);
    },
  });
  return () => offs.forEach((f) => f());
}

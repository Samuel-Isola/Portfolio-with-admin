# Deploy a new client site

For the portfolio, follow [PORTFOLIO.md](PORTFOLIO.md). It uses steps 1 to 5 below for Firebase and Cloudinary, then the Netlify section near the end for the host. In step 6, `npm run seed` replaces adding the content by hand.

This takes about an hour the first time and 20 minutes once you know it. Everything here runs on free plans: Firebase (Spark), Cloudinary (Free) and Cloudflare (Free).

You'll need: a Google account for Firebase, a Cloudinary account, a Cloudflare account, the site code in a GitHub repo, and Node.js 20+ on your computer.

**The one rule:** secrets go in `.env` on your computer and in the host's settings. Never in `shared/site.config.js` (it ships to every visitor's browser) and never in Git. The secrets are `GOOGLE_SERVICE_ACCOUNT`, `CLOUDINARY_API_SECRET`, `DEPLOY_HOOK_URL`, `CF_API_TOKEN` and `NETLIFY_TOKEN`.

## The order at a glance

1. Firebase project and web app
2. Sign-in and database
3. Service key into `.env`
4. Cloudinary keys
5. Fill in `shared/site.config.js`
6. Run setup, then add the basics locally
7. Put the site on Cloudflare Pages
8. Add the deploy hook (this makes Publish work)
9. Send the owner their login
10. Pro only: the scheduler and site versions
11. Custom domain

---

## 1. Firebase project and web app

1. Go to https://console.firebase.google.com and click **Create a project**. Name it after the client (for example `perfect-fit`). Google Analytics is not needed.
2. On the project home, click the **web icon** (`</>`) to add a web app. Give it any nickname. Skip Firebase Hosting.
3. Firebase shows a config block. Copy two values into `shared/site.config.js`:
   - `apiKey` goes in `firebase.apiKey`
   - `projectId` goes in `firebase.projectId`

These two are public on purpose. The browser needs them to sign in. The security comes from the rules, not from hiding them.

## 2. Sign-in and database

1. **Authentication > Get started > Sign-in method > Email/Password > Enable > Save.** (Setup in step 6 tries to switch this on for you, but doing it here is quicker to check.)
2. **Firestore Database > Create database.**
   - Location: pick one in Europe, such as `europe-west2` (London). It's the closest to Nigeria. **You can't change it later.**
   - Start in **production mode**. Setup publishes the real rules for you.

## 3. Service key into `.env`

The server functions and scripts use this key to act as an admin. Treat it like a password.

1. **Project settings (gear icon) > Service accounts > Generate new private key.** A `.json` file downloads.
2. Turn it into one line:
   - Linux or Mac: `base64 -w0 perfect-fit-xxxx.json` (on Mac: `base64 -i perfect-fit-xxxx.json`)
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("perfect-fit-xxxx.json"))`
3. In the kit folder, copy `.env.example` to `.env` and paste the output after `GOOGLE_SERVICE_ACCOUNT=`. Fill in `FIREBASE_PROJECT_ID=perfect-fit` (your project ID). Every line in `.env.example` is explained in these steps; leave a line empty if you don't need it yet.
4. Move the `.json` file somewhere safe outside the project, or delete it once the site works. You can always generate a new one.

## 4. Cloudinary keys

1. Sign up at https://cloudinary.com (one account per client keeps their photo allowance separate).
2. **Settings > API Keys.** Copy the cloud name, API key and API secret.
3. In `.env`:

```
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=123456789
CLOUDINARY_API_SECRET=the-secret
CLOUDINARY_FOLDER=site
```

4. Put the cloud name (not the key or secret) in `shared/site.config.js` under `cloudinary.cloudName`.

Uploads are always signed by the server. Don't create an unsigned upload preset, and if Cloudinary offers one, leave it off.

## 5. Fill in `shared/site.config.js`

This file ships to every visitor's browser, so only public values go in it. Open it and set:

- `firebase`: the web app config from step 1 (`apiKey`, `authDomain`, `projectId`). The Firebase `apiKey` is public by design; the database rules protect the data.
- `cloudinary`: `cloudName` and `folder` only. Never the API key or secret.
- `defaults`: the starting values for the client's **Site settings** page:
  - `name`: the business name
  - `url`: the live address. Use the `*.pages.dev` address for now. You'll know it in step 7 (it's `https://PROJECT-NAME.pages.dev`).
  - `language`: a locale code like `en-NG`, `en-GB`, `en-US` or `fr-FR`. It sets how dates and numbers are written.
  - `timezone`: a time zone name like `Africa/Lagos`, `Europe/London` or `America/New_York`
  - `currency`: a three-letter code like `NGN`, `GHS`, `KES`, `USD` or `GBP`
  - `brandColor`: shows as an accent choice in Appearance
- `maker`: how the client reaches you. `prefers` is `whatsapp`, `call`, `sms` or `email`; fill in the matching `whatsapp`, `phone` or `email`. `carePrice` and `careCovers` describe your monthly management offer.
- `help`: links to short how-to videos, if you have them

Setup copies `defaults` into Firestore once. After that, the owner changes these in **Settings > Site settings** and you change your own details in **Settings > Project settings** (as super admin). Editing `defaults` later does nothing for a site that's already set up.

If the client's content isn't products and a lookbook, edit `shared/schema.js` now. The admin, the rules and the build all follow it. See "Change what the admin manages" in the README.

## 6. Run setup, then add the basics locally

Setup creates the plan, the site settings, the project record, the search and sharing settings and your hidden login, and publishes the Firestore rules. Set this line in `.env` first so your login link opens your local admin:

```
SITE_URL=http://localhost:5173
```

Then run (one line):

```
npm run setup -- --tier growth --super you@email.com --super-name "Samuel"
```

- `--tier` is `starter`, `growth` or `pro`. You can change it any time from Super admin.
- It's safe to run setup again. It keeps an existing plan unless you add `--reset-plan`.

It prints a link. Start the preview (`npm run dev`), open the link, choose your password, and you're in the real admin on your computer.

Now fill in the basics. **The build refuses to publish while these are empty**, so do them before the first deploy:

- **Site info:** at least one way to reach the business (WhatsApp, phone or email) and the **Main contact button**.
- **Site settings:** check the name, address, language, time zone and currency.
- **Search and sharing:** a site title and description. Add the favicon and social preview image if the client has a logo.
- **Project settings:** the owner's details and the domain renewal date.
- **Page text:** the Home headline and the Delivery note (any field marked with a `*`).
- **Products:** add a few, or bulk-import a spreadsheet: `npm run import -- items products.csv` (they arrive as drafts; open each one, add photos, set it Live).

Moving a client from Google Sheets? In the sheet, use **File > Download > Comma-separated values (.csv)** and import that file.

## 7. Put the site on Cloudflare Pages

Push the kit (with the client's site in `site/`) to a GitHub repo. Check `.env` is not in the repo.

1. In Cloudflare, go to **Workers & Pages > Create > Pages > Connect to Git** and choose the repo.
2. Build settings:

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |

3. Under **Environment variables**, add these for **Production**. Click **Encrypt** on every secret:

| Name | Value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `GOOGLE_SERVICE_ACCOUNT` | same as `.env` (encrypt) |
| `FIREBASE_PROJECT_ID` | your project ID |
| `CLOUDINARY_CLOUD_NAME` | your cloud name |
| `CLOUDINARY_API_KEY` | from Cloudinary |
| `CLOUDINARY_API_SECRET` | from Cloudinary (encrypt) |
| `CLOUDINARY_FOLDER` | `site` |

Don't add `SITE_URL` here. That line is only for your computer.

4. Click **Save and Deploy**. The first build takes a minute or two.

The build runs three steps: it reads the content from Firestore and checks it (`build-content.js`), puts the site together in `dist/` (`assemble.js`), then marks the publish live in the admin (`mark-live.js`). If a live product is missing a photo description, for example, the build stops, the old site stays up, and the admin dashboard lists what to fix.

5. Once it's live, open **Settings > Builds** (it may be called **Builds & deployments**) and under **Branch control** turn off **preview deployments**. Preview builds don't have your secrets, which is safe, but they aren't needed either.

6. If the address is different from what you put in `defaults.url` in step 5, open **Settings > Site settings** in the admin and change **Website address**. Login links, the form check and the search tags all use it.

Your site maker login now works on the live admin too: `https://YOUR-SITE/admin/`.

**Using a site generator** (Eleventy, Astro and so on)? Change the build command so the generator runs between the steps, and tell assemble where it wrote the site:

```
node scripts/build-content.js && npx @11ty/eleventy && SITE_DIR=_site node scripts/assemble.js && node scripts/mark-live.js
```

The generator reads the JSON from `content/`.

## 8. Add the deploy hook (this makes Publish work)

The admin's Publish button presses a deploy hook, which tells Cloudflare to rebuild the site.

1. In the Pages project: **Settings > Builds > Deploy hooks > Add deploy hook.** Name it `Publish`, branch `main`.
2. Copy the URL and add it as an encrypted variable: `DEPLOY_HOOK_URL`.
3. Variable changes only reach the next deployment, so trigger one: **Deployments > ... > Retry deployment** on the latest one.
4. In the admin, change something small and press **Publish**. After a minute or two it should say your site is updated.

Anyone with the hook URL can start a build, so keep it secret. If it ever leaks, delete it and add a new one.

## 9. Send the owner their login

1. Empty the `SITE_URL` line in `.env` (so the link opens the live admin, not your computer).
2. Run:

```
npm run setup -- --owner owner@theirshop.com --owner-name "Ada"
```

This also fills the owner's name and email into **Project settings** if they're still empty.

3. Send the owner the printed link on WhatsApp. It opens the admin and asks them to choose a password. Links work once and expire after about an hour. If they miss it, run the same command again for a fresh link.
4. Send them `docs/MANAGE.md` (or the shared version of it) so they know their way around.

From here the owner invites their own staff from **Team**. Each invite counts against the plan's login limit.

## 10. Pro only: the scheduler and site versions

### Scheduled drops

Cloudflare Pages has no timer of its own, so a tiny separate Worker checks every 10 minutes for entries due to go live, sets them live and publishes.

```
cd workers
npx wrangler login
```

Edit `workers/wrangler.toml`: set `name` (for example `perfect-fit-scheduler`) and `FIREBASE_PROJECT_ID`. Then:

```
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT
npx wrangler secret put DEPLOY_HOOK_URL
npx wrangler deploy
```

Paste the same values as in Pages when asked. Cron triggers are included on the free Workers plan. Each run costs a few Firestore reads, well inside the free limit.

To check it's working: schedule a test product for a few minutes from now, wait, and it should go live and publish on its own. In Cloudflare, the Worker's **Logs** show each run.

### Site versions and rollback

This lets the owner put an earlier version of the site back live from **History**.

1. **My Profile > API Tokens > Create Token > Create Custom Token.** Permission: **Account, Cloudflare Pages, Edit**. Limit it to this client's account.
2. Add to the Pages variables (encrypt the token):

| Name | Value |
| --- | --- |
| `CF_ACCOUNT_ID` | your account ID (in the dashboard address bar or the account home sidebar) |
| `CF_PROJECT_NAME` | the Pages project name |
| `CF_API_TOKEN` | the token (encrypt) |

3. Retry the latest deployment so the variables take effect.

## 11. Custom domain

1. Pages project > **Custom domains > Set up a custom domain**, and follow the steps.
2. In the admin, open **Settings > Site settings** and change **Website address** to the new domain, then press **Publish** so the search tags and share links use it too.

---

## Hosting on Netlify instead

The server code is the same. Only the thin adapter files differ, and they're already in `netlify/`.

1. **Add new project > Import an existing project**, choose the repo. `netlify.toml` already sets the build command, the `dist` folder and Node 22.
2. Add the same environment variables as in step 7, plus `HOST=netlify`.
3. Deploy hook: **Project configuration > Build & deploy > Build hooks > Add build hook.** Save it as `DEPLOY_HOOK_URL` and redeploy.
4. Scheduled drops work with no extra setup: `netlify/functions/scheduler.js` runs every 10 minutes.
5. Site versions: create a personal access token (**User settings > Applications**) and add `NETLIFY_SITE_ID` (the project's ID, in its general settings) and `NETLIFY_TOKEN`.

## About Cloudflare Pages and Workers

Cloudflare is gradually folding Pages features into Workers. Pages still works and is supported, and nothing in this kit depends on Pages-only features. All the logic lives in `server/`, with five one-line adapter files in `functions/api/`. If you ever move a client to Workers, you'd add a small Worker entry that sends `/api/*` requests to the same handlers.

## The site's HTML and search tags

Each page in `site/` needs one line in its `<head>` so the build knows which page it is:

```html
<meta name="kit-page" content="home">
```

Use the page key from `shared/schema.js` (`home`, `delivery`, `faq` and so on). At build time, `assemble.js` replaces the page's `<title>`, description, keywords, canonical link, favicon links and Open Graph and X (Twitter) tags with what the owner set in **Search and sharing**, and sets `<html lang>` from **Site settings**. Pages without the line are left alone. The build log says how many pages it tagged.

The admin limits keywords to 10, blocks near-duplicates and warns about repeated words. Google ignores the keywords tag, so don't promise clients rankings from it.

## Before you hand over: checklist

- [ ] `.env` is not in the repo (`git status` doesn't show it)
- [ ] `shared/site.config.js` has no keys other than the Firebase `apiKey` and `projectId`
- [ ] Sign in works on the live admin, as you and as the owner
- [ ] **Site settings** shows the right address, time zone and currency, and the preview box looks right
- [ ] **Search and sharing** has a title, description, favicon and preview image; sharing the live link on WhatsApp shows the picture
- [ ] **Project settings** has the owner's details and the domain renewal date
- [ ] A photo uploads and shows on the site
- [ ] Publish finishes and the site shows the change
- [ ] A test form message arrives in Inbox (Growth and Pro)
- [ ] Insights shows a visit after you open the site in a private window (your own browser is skipped once you've signed in to the admin)
- [ ] Pro: a scheduled test entry went live on its own
- [ ] The owner has their login link and the how-to guide

## When something goes wrong

| What you see | What to do |
| --- | --- |
| Build fails with "Publish stopped" | Read the list in the build log or on the admin dashboard. Fix those entries or the empty required fields and publish again. |
| Setup says "Firestore is not created yet" | Step 2: create the database. |
| Setup says email sign-in is not switched on | Step 2: enable Email/Password. |
| Can't create a service account key | Some Google Workspace accounts block keys. Use a personal Google account for the Firebase project. |
| Publish says "Publishing is not set up yet" | `DEPLOY_HOOK_URL` is missing, or you didn't redeploy after adding it (step 8). |
| Publish says "The site host didn't answer" | The hook URL is wrong or was deleted. Make a new one (step 8). |
| Login links or form messages fail after a domain change | **Website address** in Site settings still has the old domain. Change it and publish. |
| Shared links show no picture or an old one | Add a preview image in Search and sharing and publish. WhatsApp and Facebook keep old previews for a while; Facebook's Sharing Debugger can refresh it. |
| Uploads fail | Check the four `CLOUDINARY_` variables in Pages, then redeploy. |
| "Missing or insufficient permissions" in the admin | The rules weren't published. Run `npm run rules:deploy`. Also run it after every schema change. |
| A publish shows as building for a long time | After 20 minutes it's marked as stopped and the next Publish works. Check the build log in Cloudflare for the cause. |
| The owner's link says it expired | Run `npm run setup -- --owner their@email.com --owner-name "Ada"` again. Editors' links: the owner uses **Team > Send a new login link**. |

# Run the kit on your computer

You only need Node.js 20 or newer. There is nothing to install with npm.

## 1. Start the preview

Open a terminal in the kit folder and run:

```
npm run dev
```

(Same thing without npm: `node scripts/dev.js`.)

You'll see three addresses:

| Address | What it opens |
| --- | --- |
| http://localhost:5173/admin/?demo | The admin with sample data. No Firebase needed. |
| http://localhost:5173/admin/ | The admin on your real Firebase project (needs a `.env`, see step 3) |
| http://localhost:5173/ | The website in `site/` |

Port 5173 busy? Pick another: `PORT=8080 npm run dev`.

Stop the preview with Ctrl + C.

## 2. Try the admin with sample data

Open http://localhost:5173/admin/?demo. The sign-in screen has two extra rows that only show in demo mode:

- **Sign in as:** Owner (the client), Editor (a staff member) or You (site maker, the hidden super login).
- **Plan:** Starter, Growth or Pro. Pick one to see what that plan unlocks and what it locks.

Sign in with any of them. Everything works: adding products, uploading photos (they stay in the browser), publishing (it pretends to build for a few seconds), the inbox, insights, team, history, appearance, and the three settings pages (Site settings, Search and sharing, Project settings).

Good to know:

- Demo data lives in this browser only. Nothing goes online.
- **Reset** in the demo bar at the top puts the sample data back.
- Signed in as You (site maker), open **Super admin** in the menu to switch the client's plan, preview as owner or editor, and pause updates.
- To test a different role, sign out from the menu and pick again.
- Try switching the currency or time zone in **Site settings** and watch prices and dates change across the admin. Reset the demo to go back to naira.

### Test on your phone

Your phone and computer must be on the same Wi-Fi. Find your computer's local address (on Lubuntu: `hostname -I`, use the first one) and open `http://THAT-ADDRESS:5173/admin/?demo` on the phone.

## 3. Connect to a real Firebase project

Do this once the project exists (see [DEPLOY.md](DEPLOY.md), steps 1 to 3).

1. Copy `.env.example` to `.env` in the kit folder.
2. Fill in at least `GOOGLE_SERVICE_ACCOUNT` and `FIREBASE_PROJECT_ID`. Add the Cloudinary lines if you want photo uploads to work locally.
3. Add `SITE_URL=http://localhost:5173` so login links from setup and Team open your local admin.
4. Restart `npm run dev`.

Run `npm run setup` once (DEPLOY.md, step 6) so the settings, project and search documents exist.

Now http://localhost:5173/admin/ signs in with real accounts and reads real data. The server functions (`/api/...`) also run locally with your `.env`, so uploads, invites and publishing behave just like on the live site.

Careful: **Publish** presses the real deploy hook if `DEPLOY_HOOK_URL` is set. Leave that line empty locally if you don't want local clicks to rebuild the live site.

`.env` holds secrets. It is already in `.gitignore`. Never commit it or send it to anyone.

## 4. Useful commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs the automated checks (about a second, no internet needed) |
| `npm run rules` | Writes `firestore.rules` from the schema, without publishing |
| `npm run rules:deploy` | Writes and publishes the rules to Firebase |
| `npm run sample` | Writes sample content into `content/` from the schema, so the site previews without Firebase |
| `npm run build` | Builds the site into `dist/` exactly like the host does |
| `npm run import -- items file.csv` | Bulk-imports a spreadsheet as draft products |

Run `npm test` after changing anything in `shared/` or `server/`.

## 5. Preview the built site

```
npm run build
npx serve dist
```

Without a `.env`, the build skips Firebase and uses the sample files already in `content/`. That's a quick way to check `dist/` looks right before a first deploy. With a `.env`, the build also writes the search and share tags into each page that has the `kit-page` line, so open the built pages and check the `<head>`. (`npx serve` downloads a tiny static server the first time. Any static server works.)

## If something looks wrong

- **Blank admin:** open the browser console (F12). A red error usually names the file.
- **"Add a .env file to use the server functions locally":** expected in demo mode. Only the real admin needs `/api`.
- **Changes don't show:** the preview sends no-cache headers, so a normal refresh is enough. If it still looks old, check you edited the file in the kit folder, not a copy in `dist/`.
- **Login link opens the live site instead of localhost:** add `SITE_URL=http://localhost:5173` to `.env`.

# The Trust Researcher: setup and how it works

This is your portfolio (`samuelisola.netlify.app`) with the site kit's admin added. The pages you already had look the same. The home page, the five case studies and the field notes list are now made from content you edit at `/admin/`, and everything else is still hand-written.

## What happens when you press Publish

1. The admin saves a publish record and presses your Netlify deploy hook.
2. Netlify runs `npm run build`:
   - `scripts/build-content.js` reads your content from Firestore and checks it. If something is wrong, the build stops and the live site stays as it was.
   - `scripts/build-pages.js` copies `site/` to `.site/` and makes the home page, every case study, the field notes list and every note written in the admin from `render/`. It rewrites the footer on the hand-written pages, so a new WhatsApp number or social link reaches them too, and makes `sitemap.xml`.
   - `scripts/assemble.js` copies `.site/` to `dist/`, adds the admin, and joins your `_headers` with the admin's.
   - `scripts/mark-live.js` tells the admin the site is updated.

`npm run dev` runs the page builder and serves `.site/` locally. It reads the content in `content/`, which is a copy of what you last published or seeded.

## Setup, once

Do these in order. `docs/DEPLOY.md` has the detail for steps 1 to 5 (Firebase, the service key, Cloudinary). Use its "Hosting on Netlify instead" part for the host.

1. **Firebase and Cloudinary.** Create the Firebase project, turn on email and password sign-in, create Firestore, make a service account key and get your Cloudinary keys.
2. **Fill in `shared/site.config.js`.** Add `firebase.apiKey`, `firebase.projectId` and `cloudinary.cloudName`. Everything else in it is already set for this site.
3. **Make `.env`** from `.env.example` with the service key, the Cloudinary keys and `SITE_URL=http://localhost:5173`. Never commit it.
4. **Run setup.** Use two emails: an owner login (the one you will use every day) and a hidden super login (Plan, Project settings and the tier switch). A Gmail plus address works for the second one.

   ```
   npm run setup -- --tier pro --owner you@gmail.com --owner-name "Samuel Isola" --super you+admin@gmail.com --super-name "Samuel"
   ```

   It prints two login links. Open each one and choose a password.
5. **Check, then seed.** `npm run seed:check` checks the content in `content/` and prints what is wrong, if anything. `npm run seed` writes it to Firestore: the five case studies, the three field notes, the review, the home page words, the field notes list words, your contact details and the search titles. It refuses to run when the collections already have entries. Add `--force` to write anyway.
6. **Look around locally.** `npm run dev`, then open `http://localhost:5173/` for the site and `/admin/` for the admin.
7. **Put it on Netlify.** Import the repo. `netlify.toml` already has the build command, the `dist` folder and Node 22. Add these in **Site configuration > Environment variables**:

   | Name | Value |
   | --- | --- |
   | `GOOGLE_SERVICE_ACCOUNT` | the service key, as one line |
   | `FIREBASE_PROJECT_ID` | your Firebase project ID |
   | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | from Cloudinary |
   | `CLOUDINARY_FOLDER` | `portfolio` |
   | `HOST` | `netlify` |
   | `DEPLOY_HOOK_URL` | the build hook from **Build & deploy > Build hooks** |
   | `NETLIFY_SITE_ID`, `NETLIFY_TOKEN` | for Site versions on Pro |

8. **Publish the database rules:** `npm run rules:deploy`.
9. **Check the live site** (below), then sign in at `/admin/` and press Publish once to confirm the loop works.

Secrets live only in Netlify's settings and your local `.env`. Never put them in `shared/site.config.js` or the repo.

## Check the live site

- Open the home page, a case study and the field notes list. They should look the same as before.
- On the home page, tap **Get my free audit**, fill in the form and confirm Formspree receives it.
- Accept the cookie notice, open the admin **Insights** and confirm a visit appears.
- View source on a case study and confirm the title, description and share image are right.
- Open `/sitemap.xml` and confirm every case study and note is listed.

## What you should know

- **Home title and description are shorter.** The kit keeps search titles to 60 letters and descriptions to 160. The title is now "Landing page audits that find why visitors don't enquire" and the description ends "In Nigeria and abroad." (The old one ended "For businesses in Nigeria and abroad.") Case study descriptions can run to 180 letters.
- **The CV link.** The pages link `The Trust Researcher - Samuel Isola_cv.pdf` but the file in the folder is all lowercase. The page builder copies it to the capitalised name so the link works on Netlify, which is case sensitive.
- **Page icons.** The site keeps the icons it already has. Set a **Site icon** under Search and sharing only if you want to replace them.
- **Cloudinary photos** are allowed by the `img-src` line in `site/_headers`. If you add another image host, add it there.
- **Headers.** A `/*` rule in `site/_headers` is spread over the site's own files and folders when the site is assembled, so your security headers never reach `/admin/`, which has its own stricter ones.
- **The 404 page** keeps its own footer, because it uses links from the site root. If your contact details change, edit that footer by hand.
- **Currency** is set to USD because the site shows no prices. It does nothing until you add prices.
- **Notes written in the admin** are made at `trust_studies/articles/<page address>.html`, the same place as your three hand-written ones.
- **Structured data.** The St. Rina Creamery case study used to print "&amp;" in its structured data. It now prints "&".

## Where things are

| Path | What it is |
| --- | --- |
| `shared/schema.js` | The fields the admin shows for case studies, field notes, reviews and the home page |
| `render/pages.js` | The markup for the home page, case studies, field notes list and notes |
| `render/layout.js` | Head, header and footer |
| `render/text.js` | Turns the admin's stars, dashes and links into HTML |
| `scripts/build-pages.js` | Runs the render files and writes `.site/` |
| `content/` | The copy of your content used by `npm run dev` and tests. Do not edit by hand once you are live. |
| `seed/` | Starting search settings for `npm run seed` |
| `site/` | Everything that stays hand-written |

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the pages and serves the site and admin locally |
| `npm run pages` | Builds the pages into `.site/` |
| `npm run seed:check` | Checks the content in `content/` |
| `npm run seed` | Writes `content/` to Firestore |
| `npm run build` | The full production build |
| `npm test` | Runs the tests |

## Adding a field to a case study

1. Add it to `projects.fields` in `shared/schema.js`.
2. Show it in `projectPage` in `render/pages.js`.
3. Run `npm test` and `npm run dev`.

`docs/TRACKING.md` explains the tracking. `docs/MANAGE.md` is the guide for using the admin.

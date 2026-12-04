# Managing your portfolio

Your admin is where you add case studies and field notes, change the words on the home page, add reviews and see how the site is doing. It works on your phone and your computer.

**Open it:** go to `samuelisola.netlify.app/admin/` and sign in with your email and password.

**Tip:** on your phone, open the admin in Chrome, tap the menu and choose **Add to Home screen**. It then opens like an app.

---

## How changes reach your site

Nothing you do in the admin shows on the website straight away. That's on purpose, so you can make several changes and check them first.

1. **Make your changes.** They save on their own as you type. You'll see "Saved" at the top.
2. **Press Publish.** The bar at the bottom shows how many changes are waiting.
3. **Wait a minute or two.** The site rebuilds, and the admin tells you when it's updated.

If something would break the site (a case study with no screenshot, for example), Publish stops and shows you exactly what to fix. Your site stays as it was until you publish again.

### What the labels mean

| Label | What it means |
| --- | --- |
| **Draft** | Only you and your team can see it. |
| **Ready** | Finished, waiting for the owner to put it live. |
| **Live** | On the website (after the next Publish). |
| **Hidden** | Taken off the website, but kept so you can bring it back. |

---

## What you manage here and what stays in the code

| In the admin | In the code |
| --- | --- |
| Case studies: every word, screenshot and score | The look of the site (`src/styles/style.css`) |
| Field notes: write them here, or list ones written by hand | The three field notes written by hand in `site/trust_studies/articles` |
| Reviews | The audit form's fields and where it sends (Formspree) |
| Home page words: headline, promises, problem cards, steps, FAQ, audit section | The sample audit note, your photo in About, the header and footer wording |
| Contact details and social links | The Shopify pages, the privacy notice and your CV file |
| Search title, description and share picture for the home page and the field notes list | Cookie notice and tracking (see `docs/TRACKING.md`) |

---

## Case studies

Open **Entries** and choose **Case studies**. They show on the home page in the order of this list, and each one gets its own page. The **Next** link at the bottom of a case study goes to the one below it in the list, and the last one goes back to the first.

### Add a case study

1. Tap **Add** (the + button at the top).
2. Fill in the name, the kind of business, what you built and the line under the title. Fields with a `*` are needed before it can go live.
3. Add the main screenshot. About 1184 by 675 pixels works well. Describe it in a few words so blind visitors and Google know what it shows.
4. Write **The brief** and **What I did**. Leave a blank line between paragraphs. Start a line with a dash and a space for a bullet. Put two stars around words to make them bold.
5. Fill in the three card lines (Problem, What I built, So far). They show on the home page.
6. Add the scores if you have them. Leave a score empty and it is simply left out. Use the notes under the scores to say plainly why one is low.
7. Say what the conversion numbers show in **Conversion results note**, or that there isn't enough traffic yet. I only show numbers I can back up.
8. Set it to **Live** and press **Publish**.

**Page address:** the end of the web address, like `imperial-embroidery-palace`. Changing it after you publish breaks old links, so only change it on a draft.

**Name in analytics:** keeps old reports in GA4 the same. Leave it blank on a new case study.

### Change or remove a case study

- **Tap one** to edit it.
- **Press and hold** (or tap the three dots) for quick actions: Hide from the site, Duplicate, Move to top, Delete.
- **Hide** is better than Delete when you might bring it back. On Pro, deleted entries can be brought back from History for a while.
- **Change the order:** open the three dots at the top of the list, choose **Change the order** and drag the case studies into place.

---

## Field notes

Open **Entries** and choose **Field notes**.

- **A note written here:** fill in the title, the line on the card, the minutes to read, the top photo and the **Note** box. In the Note box, leave a blank line between paragraphs, start a line with `##` for a heading or `###` for a smaller one, a dash and a space for a bullet, or `>` for a pull quote. Put two stars around words to make them bold and write `[words](https://example.com)` for a link. Publishing makes the page at `trust_studies/articles/` and the page address.
- **A note written by hand:** the three existing notes are listed here only so they show on the home page and the list. They have **Page written by hand** switched on, so publishing does not touch their pages. If you write a new note as an HTML file, copy one of the three, put it in `site/trust_studies/articles`, add an entry here with the same page address and switch **Page written by hand** on.

The home page shows the first three live notes in list order. The field notes list shows all of them.

---

## Reviews

Open **Entries** and choose **Reviews**.

- The first review that has a **Short version** shows next to the main button at the top of the home page.
- The first three live reviews show in **What clients say**.
- Paste the review exactly as the client wrote it. Pick the stars it really got.

---

## Photos

- Use real screenshots of the finished page, taken at the same width each time.
- Describe every photo in a few words, like "Imperial Embroidery Palace landing page hero: dark navy background and a gold crest". A live entry needs a description on every photo.

### Make big photos smaller first

Open **Photo prep**, choose your photos, and it makes them smaller without losing quality. Then add the smaller copies to the entry.

### Add photos to an entry

In the entry, tap **Add photo** and pick one. Then tap the photo for these options:

- **Write the description**
- **Pick the focus point:** tap the part that must always stay in view. The site crops around it on small screens.
- **Remove from this entry:** takes it off this entry. The photo stays in Media.

The photos already on the site (the five case study screenshots and the three note photos) stay as files in `site/public/images`. Add a new photo through the admin and it is stored on Cloudinary and delivered at the right size.

### Media (Growth and Pro)

**Media** shows every photo you've uploaded to Cloudinary. Use it to find photos with no description, see which entry uses a photo, and delete ones you no longer need. A photo used by a live entry can't be deleted until you swap it out.

---

## Words on the site

- **Page text:** pick **Home** or **Field notes list**, edit the words and press Publish. Put single stars around words to show them in italic in headings, like `Getting visitors but *few enquiries*?`.
- **Site info:** the town you work from, the ways people reach you (WhatsApp, phone and email), the **Main contact button**, your social links and the link to your form responses. The footer, the WhatsApp buttons and the structured data Google reads all follow these.

---

## Settings (owner only)

### Site settings

- **Site name:** The Trust Researcher.
- **Website address:** the full address, starting with `https://`. Login links, the sitemap, share links and every page's canonical address use it.
- **Brand colour, site language and time zone.** The time zone decides when an Insights day starts.

### Search and sharing

This page decides what Google and social apps show.

- **Home page and Field notes list:** open each one to set its title, description and preview picture. Keep titles to about 60 letters and descriptions to about 160, and the admin warns you if they repeat the same words too often.
- **Social preview image:** the picture shown when someone shares your link on WhatsApp, LinkedIn or X. Best at 1200 by 630 pixels.
- **Site icon:** leave it empty to keep the icons the site already has. Add one and it replaces them.
- Case study and field note pages take their title from the entry. Their **Search description** field is optional, and the line under the title is used when it is empty.

Changes go live the next time you publish. Google can take a few days to show a new title or description.

### Project settings

A record of who owns the website and the dates worth remembering: the owner, the domain and its renewal date, notes and the accounts behind the site. Passwords and secret keys are never kept here.

---

## Inbox (Growth and Pro)

The free audit form sends to Formspree, not to the admin, so the Inbox stays empty. Open new audit requests in your Formspree account. **Site info** keeps the link to it in **Form responses link**.

---

## Insights (Growth and Pro)

Counts that need no cookies and no personal details:

- **Visits each day** and **Contact taps:** how many times people tapped WhatsApp or email links
- **Where visitors came from:** Instagram, WhatsApp, Google and so on
- **Pages people opened**, and **Most viewed items:** your case studies and notes

This counter only runs for visitors who accepted the cookie notice, so the totals are lower than your real traffic. Your own visits don't count once you've signed in to the admin on that device.

---

## Team (owner only)

Give someone their own login, so you know who changed what.

1. Open **Team**, add their name and email, and tap **Create invite**.
2. Send them the link. They open it, choose a password, and they're in. The link works once.

Switch **Can publish** on or off for each person. Off means they mark things Ready and you publish. **Forgot your own password?** Tap **Forgot password?** on the sign-in page.

---

## History (Pro)

- **Changes:** every edit, with who made it and when. Tap **Restore** to put an entry back the way it was, or **Bring back** for one that was deleted.
- **Site versions:** every publish makes a version. If something goes wrong, open a past version and tap **Put back live**.

---

## Make the admin yours

Open **Appearance** to change how the admin looks on your device: colour, light or dark, wallpaper, corners and text size. These settings stay on this phone or computer. They don't change your website.

---

## Quick answers

**My new title doesn't show in Google yet.** Google checks sites on its own schedule. It can take a few days after you publish.

**I published but don't see the change.** Wait two minutes, then refresh. On your phone, pull down to refresh.

**Publish stopped and shows a list.** Tap each item in the list. It opens the exact thing to fix. Then publish again.

**A case study shows on the home page but its page is missing.** Check that its **Page address** is filled in and that the entry is **Live**, then publish again.

**I deleted something by mistake.** On Pro, open History to bring it back.

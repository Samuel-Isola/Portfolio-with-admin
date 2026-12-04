# Tracking on this site

The site counts visits in two separate ways. Both stay off until a visitor taps **Yes, that's fine** on the cookie notice, and both stay off for anyone who taps **No thanks** or sends a Global Privacy Control signal.

| Counter | What it is | Where you see it |
| --- | --- | --- |
| Google Analytics 4 and Microsoft Clarity | Loaded through Google Tag Manager by `src/scripts/tracking.js`. Sets cookies. | GA4 and Clarity dashboards |
| Visit counter | `site-snippets/kit-track.js`, loaded by `src/scripts/consent.js` right after `tracking.js`. No cookies, no IP address, no ID. | **Insights** in the admin (Growth and Pro) |

The privacy notice and the cookie notice both mention the visit counter. If you ever remove it, take the sentence out of `privacy.html` and the notice text in `consent.js` too.

## How tracking.js works

Three layers:

1. The page pushes labelled events into `dataLayer`.
2. Google Tag Manager (container `GTM-KD468KNB`) forwards them to GA4 and runs Clarity.
3. GA4 stores them. Ratios are worked out in GA4 Explore, never in the page.

Every event also carries `page_type`, read from `<body data-page-type="...">`. The values in use are `home`, `case_study`, `field_note`, `field_notes_index`, `offer`, `legal`, `campaign_authors` and `not_found`.

## Event names

Snake case, one meaning each.

| Event | Extra values | When it fires |
| --- | --- | --- |
| `cta_view` | `cta_location`, `cta_type` | A tracked button or link was seen. This is the denominator for click rate. |
| `cta_click` | `cta_location`, `cta_type` | A navigation button was clicked. |
| `whatsapp_click` | `cta_location` | A WhatsApp button was clicked. |
| `email_click` | `cta_location` | An email link was clicked. |
| `form_start` | `form_id` | The first field was focused. |
| `form_field` | `form_id`, `field_name`, `field_action` | `focus`, `complete` or `error`. Names only, never what was typed. |
| `form_abandon` | `form_id`, `last_field` | The form was started, the tab was hidden and it was never sent. |
| `audit_form_submit` | `form_id` | Formspree accepted the form. |
| `audit_thank_you_view` | none | The thank-you page was seen. This is the key event. |
| `authors_thank_you_view` | none | The authors campaign thank-you page was seen. The second key event. |
| `scroll_depth` | `percent` | 25, 50, 75 and 100. |
| `page_timing` | `ttfb_ms`, `load_ms`, `lcp_ms`, `cls_x1000` | Once per page, when it is hidden or closed. |

## Marking a button so it is tracked

Add `data-cta="where_it_is"` and `data-cta-type="audit"` (or `case_study`, `field_note`, `cv`, `social`, `whatsapp`, `email`). A link to `wa.me` is always counted as WhatsApp and a `mailto:` link as email, whatever the type says.

## What the page builder writes for you

The pages made by `scripts/build-pages.js` carry these names, so reports keep working when you add content in the admin.

| Button | `data-cta` | Type |
| --- | --- | --- |
| Header button | `header` | `audit` |
| Main button at the top of the home page | `hero` | `audit` |
| Case study card title | `work_` and the case study's **Name in analytics** | `case_study` |
| Last card in Selected work | `work_audit` | `audit` |
| Field note card title | `note_` and the note's **Name in analytics** | `field_note` |
| Link to the research under the problem cards | `problem_research` | `field_note` |
| All field notes | `notes_all` | `field_note` |
| Download my CV | `about_cv` and `footer_cv` | `cv` |
| WhatsApp next to the form | `audit_alt` | `whatsapp` |
| Footer links | `footer_x`, `footer_instagram`, `footer_linkedin`, `footer_whatsapp`, `footer_email` | |
| Band at the bottom of a case study | `case_band` | `audit` |
| Band at the bottom of a field note | `note_band` | `audit` |
| Band at the bottom of the field notes list | `notes_band` | `audit` |

**Name in analytics** is a field on every case study and field note. The five existing case studies and three existing notes already have the names they had before (`dhd`, `tmm`, `strina`, `casmir`, `imperial`, `meta_ads`, `headline`, `solutes`). Leave it blank on a new one and the page address is used with underscores.

## The visit counter's page names

The counter reads `data-page` on the body. The generated pages set it to `home`, `field-notes`, the case study address or the note address. A page without it gets its file name, or its folder name for an `index.html`.

## Checking it in the browser

Run `localStorage.setItem('tr_debug', '1')` in the browser console and reload. Every event is then printed to the console as it fires.

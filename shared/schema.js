import { CHANNEL_OPTIONS } from './contact.js';
import { CONTACT_NEEDS } from './settings.js';

const SLUG = '^[a-z0-9]+(-[a-z0-9]+)*$';
const SLUG_MESSAGE = 'Use lowercase letters, numbers and single dashes only, like imperial-embroidery-palace.';
const score = (label) => ({ type: 'number', label, range: [0, 100] });

export const types = {
  projects: {
    label: 'Case studies',
    one: 'case study',
    title: 'name',
    subtitle: ['tag', 'kind'],
    image: 'images',
    fields: {
      name:        { type: 'text', label: 'Project name', required: true, max: 60, placeholder: 'Imperial Embroidery Palace' },
      tag:         { type: 'text', label: 'Kind of business', required: true, max: 40, placeholder: 'Embroidery & branding', help: 'The small label on the case study card and above the title.' },
      kind:        { type: 'text', label: 'What you built', required: true, max: 60, placeholder: 'Landing page', help: 'Shown above the title, like Landing page and 3 persona pages.' },
      typeLine:    { type: 'text', label: 'Type line', max: 60, help: 'Optional. The Type line in the facts under the title. Leave blank to use What you built.' },
      lead:        { type: 'textarea', label: 'Line under the title', required: true, max: 240, help: 'One or two sentences that sum up the project.' },
      images:      { type: 'images', label: 'Main screenshot', min: 1, max: 1, ratio: 1.75, help: 'The large image at the top of the case study and on its card. About 1184 by 675 pixels works well.' },
      brief:       { type: 'textarea', label: 'The brief', required: true, max: 1600, help: 'Leave a blank line between paragraphs. Put **two stars** around words to make them bold.' },
      did:         { type: 'textarea', label: 'What I did', required: true, max: 2400, help: 'Leave a blank line between paragraphs. Start a line with a dash and a space for a bullet. Put **two stars** around words to make them bold.' },
      pull:        { type: 'text', label: 'Pull quote', max: 120, help: 'Optional. A short line shown in large type after What I did.' },
      shots:       { type: 'images', label: 'More screenshots', max: 4, ratio: 1.78, help: 'Optional. Shown in a row after What I did.' },
      shotCaptions: { type: 'textarea', label: 'Captions for the more screenshots', max: 300, help: 'One line per screenshot, in the same order.' },
      conversion:  { type: 'textarea', label: 'Conversion results note', required: true, max: 600, help: 'Say plainly what the numbers show, or that there is not enough traffic yet.' },
      mPerf:       score('Mobile: Performance'),
      mAccess:     score('Mobile: Accessibility'),
      mBest:       score('Mobile: Best practices'),
      mSeo:        score('Mobile: SEO'),
      dPerf:       score('Desktop: Performance'),
      dAccess:     score('Desktop: Accessibility'),
      dBest:       score('Desktop: Best practices'),
      dSeo:        score('Desktop: SEO'),
      mNote:       { type: 'text', label: 'Note under the mobile scores', max: 160, help: 'Optional. Say plainly why a score is low or what you are doing about it.' },
      dNote:       { type: 'text', label: 'Note under the desktop scores', max: 160, help: 'Optional. Same idea as the mobile note.' },
      problem:     { type: 'text', label: 'Card: the problem', required: true, max: 160, help: 'The Problem line on the home page card.' },
      built:       { type: 'text', label: 'Card: what I built', required: true, max: 240, help: 'The What I built line on the home page card.' },
      sofar:       { type: 'text', label: 'Card: so far', required: true, max: 200, help: 'The So far line on the home page card.' },
      slug:        { type: 'text', label: 'Page address', required: true, max: 60, pattern: SLUG, patternMessage: SLUG_MESSAGE, sample: 'sample-case-study', placeholder: 'imperial-embroidery-palace', help: 'The end of the web address. Changing it after publishing breaks old links.' },
      shortName:   { type: 'text', label: 'Short name', max: 40, help: 'Optional. Used in the Next link at the bottom. Leave blank to use the project name.' },
      trackId:     { type: 'text', label: 'Name in analytics', max: 30, pattern: '^[a-z0-9_]+$', patternMessage: 'Use lowercase letters, numbers and underscores only, like imperial.', sample: 'sample', help: 'Optional. Keeps old analytics reports the same. Leave blank to use the page address.' },
      description: { type: 'textarea', label: 'Search description', max: 180, help: 'Optional. The line under the title in Google. Leave blank to use the line under the title.' },
      role:        { type: 'text', label: 'My role', max: 40, placeholder: 'Design & development' },
      liveUrl:     { type: 'url', label: 'Link to the live page', help: 'Optional.' },
    },
  },
  notes: {
    label: 'Field notes',
    one: 'field note',
    title: 'title',
    subtitle: ['minutes'],
    image: 'images',
    fields: {
      title:    { type: 'text', label: 'Title', required: true, max: 110, placeholder: 'Do visitors actually read your headline?' },
      summary:  { type: 'textarea', label: 'Line on the card', required: true, max: 200, help: 'Shown on the home page and the field notes list.' },
      minutes:  { type: 'number', label: 'Minutes to read', required: true, range: [1, 60] },
      images:   { type: 'images', label: 'Top photo', min: 1, max: 1, ratio: 1.5, help: 'The large image at the top of the note, also used for sharing.' },
      lead:     { type: 'textarea', label: 'Introduction', max: 320, help: 'Shown under the title on the note page.' },
      body:     { type: 'textarea', label: 'Note', max: 14000, help: 'Leave a blank line between paragraphs. Start a line with ## for a heading, ### for a smaller heading, a dash and a space for a bullet, or > for a pull quote. Put **two stars** around words to make them bold and [words](https://example.com) for a link.' },
      byHand:   { type: 'toggle', label: 'Page written by hand', help: 'Turn on only when this note has its own HTML file in site/trust_studies/articles. The note then shows in lists but is not generated here.' },
      slug:     { type: 'text', label: 'Page address', required: true, max: 60, pattern: SLUG, patternMessage: SLUG_MESSAGE, sample: 'sample-field-note', placeholder: 'headline-skimming-research', help: 'The end of the web address. Changing it after publishing breaks old links.' },
      trackId:  { type: 'text', label: 'Name in analytics', max: 30, pattern: '^[a-z0-9_]+$', patternMessage: 'Use lowercase letters, numbers and underscores only, like headline.', sample: 'sample', help: 'Optional. Keeps old analytics reports the same. Leave blank to use the page address.' },
      description: { type: 'textarea', label: 'Search description', max: 180, help: 'Optional. The line under the title in Google. Leave blank to use the line on the card.' },
    },
  },
  reviews: {
    label: 'Reviews',
    one: 'review',
    title: 'name',
    subtitle: ['source'],
    fields: {
      name:   { type: 'text', label: 'Name', required: true, max: 60, placeholder: 'Aseibukun Joseph' },
      source: { type: 'text', label: 'Where it was written', max: 40, placeholder: 'Google review' },
      stars:  { type: 'select', label: 'Stars', required: true, options: ['5', '4', '3'] },
      quote:  { type: 'textarea', label: 'Review', required: true, max: 500, help: 'Paste it exactly as the customer wrote it.' },
      short:  { type: 'text', label: 'Short version for the top of the home page', max: 140, help: 'Optional. The first review with a short version shows next to the main button.' },
    },
  },
};

export const pages = {
  home: {
    label: 'Home',
    sections: {
      hero: {
        label: 'Top of the page',
        fields: {
          eyebrow:  { type: 'text', label: 'Small line above the headline', max: 80 },
          title:    { type: 'text', label: 'Headline', required: true, max: 100, help: 'Put *single stars* around the words to show in italic.' },
          lead:     { type: 'textarea', label: 'Line under the headline', max: 240 },
          bullets:  {
            type: 'list', label: 'Three promises', max: 4, one: 'promise',
            fields: {
              lead: { type: 'text', label: 'Bold start', required: true, max: 60 },
              text: { type: 'textarea', label: 'Rest of the line', required: true, max: 200 },
            },
          },
          button:   { type: 'text', label: 'Main button text', required: true, max: 30, placeholder: 'Get my free audit' },
          reassure: { type: 'text', label: 'Line under the button', max: 80 },
        },
      },
      problem: {
        label: 'The problem',
        fields: {
          title: { type: 'text', label: 'Heading', required: true, max: 140, help: 'Put *single stars* around the words to show in italic.' },
          lead:  { type: 'textarea', label: 'Line under the heading', max: 200 },
          cards: {
            type: 'list', label: 'Three kinds of doubt', max: 4, one: 'doubt',
            fields: {
              title: { type: 'text', label: 'Title', required: true, max: 60 },
              text:  { type: 'textarea', label: 'Text', required: true, max: 320 },
            },
          },
          linkLabel: { type: 'text', label: 'Link to the research', max: 60 },
        },
      },
      how: {
        label: 'How I work',
        fields: {
          title: { type: 'text', label: 'Heading', required: true, max: 80, help: 'Put *single stars* around the words to show in italic.' },
          lead:  { type: 'textarea', label: 'Line under the heading', max: 240 },
          steps: {
            type: 'list', label: 'Steps', max: 4, one: 'step',
            fields: {
              title: { type: 'text', label: 'Title', required: true, max: 40 },
              text:  { type: 'textarea', label: 'Text', required: true, max: 320 },
            },
          },
          pull: { type: 'text', label: 'Quote under the steps', max: 120 },
        },
      },
      work: {
        label: 'Selected work',
        fields: {
          title:    { type: 'text', label: 'Heading', required: true, max: 120, help: 'Put *single stars* around the words to show in italic.' },
          lead:     { type: 'textarea', label: 'Line under the heading', max: 220 },
          ctaTitle: { type: 'text', label: 'Last card: title', max: 90 },
          ctaText:  { type: 'text', label: 'Last card: text', max: 90 },
        },
      },
      notes: {
        label: 'Field notes',
        fields: {
          title: { type: 'text', label: 'Heading', required: true, max: 100, help: 'Put *single stars* around the words to show in italic.' },
        },
      },
      about: {
        label: 'About',
        fields: {
          title:  { type: 'text', label: 'Heading', required: true, max: 40 },
          first:  { type: 'textarea', label: 'First paragraph', required: true, max: 420 },
          second: { type: 'textarea', label: 'Second paragraph', max: 320 },
        },
      },
      faq: {
        label: 'Questions',
        fields: {
          title: { type: 'text', label: 'Heading', required: true, max: 60 },
          items: {
            type: 'list', label: 'Questions', max: 12, one: 'question',
            fields: {
              q: { type: 'text', label: 'Question', required: true, max: 90 },
              a: { type: 'textarea', label: 'Answer', required: true, max: 500, help: 'Use [words](page.html) to add a link.' },
            },
          },
        },
      },
      audit: {
        label: 'Free audit form',
        fields: {
          title:    { type: 'text', label: 'Heading', required: true, max: 100, help: 'Put *single stars* around the words to show in italic.' },
          lead:     { type: 'textarea', label: 'Line under the heading', max: 200 },
          checks:   {
            type: 'list', label: 'What they get', max: 6, one: 'line',
            fields: { text: { type: 'text', label: 'Line', required: true, max: 90 } },
          },
          hint:     { type: 'text', label: 'Line under the form button', max: 140 },
          whatsappText: { type: 'text', label: 'First words of a WhatsApp message', max: 160, help: 'Typed into the chat for the visitor when they tap a WhatsApp button.' },
        },
      },
    },
  },
  notes: {
    label: 'Field notes list',
    sections: {
      top: {
        label: 'Top of the page',
        fields: {
          title: { type: 'text', label: 'Headline', required: true, max: 80, help: 'Put *single stars* around the words to show in italic.' },
          lead:  { type: 'textarea', label: 'Line under the headline', max: 260 },
        },
      },
    },
  },
};

export const site = {
  sections: {
    business: {
      label: 'Where you work from',
      fields: {
        location: { type: 'text', label: 'Town and country', max: 80, placeholder: 'Ilorin, Nigeria' },
      },
    },
    contact: {
      label: 'How people reach you',
      fields: {
        main:     { type: 'select', label: 'Main contact button', required: true, options: CHANNEL_OPTIONS, needs: CONTACT_NEEDS, help: 'The button people see first. Every other way you fill in below still shows on the site.' },
        whatsapp: { type: 'phone', label: 'WhatsApp number', test: true, help: 'With the country code, like 2348012345678.' },
        phone:    { type: 'phone', label: 'Phone number for calls and texts', help: 'With the country code, like 2348012345678.' },
        email:    { type: 'email', label: 'Email address' },
      },
    },
    social: {
      label: 'Social links',
      fields: {
        x:         { type: 'url', label: 'X' },
        instagram: { type: 'url', label: 'Instagram' },
        linkedin:  { type: 'url', label: 'LinkedIn' },
      },
    },
    forms: {
      label: 'Forms',
      fields: {
        formsUrl: { type: 'url', label: 'Form responses link', help: 'Where your form tool shows new audit requests.' },
      },
    },
  },
};

export const typeKeys = Object.keys(types);

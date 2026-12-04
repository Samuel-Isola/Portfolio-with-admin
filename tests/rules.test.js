import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRules } from '../scripts/rules.js';
import { typeKeys, pages } from '../shared/schema.js';

const rules = buildRules();

test('rules: braces and brackets balance', () => {
  const count = (c) => rules.split(c).length - 1;
  assert.equal(count('{'), count('}'));
  assert.equal(count('('), count(')'));
  assert.equal(count('['), count(']'));
});

test('rules: every content type and page has a validator', () => {
  for (const t of typeKeys) assert.match(rules, new RegExp(`function valid_${t}\\(d\\)`));
  for (const k of Object.keys(pages)) assert.match(rules, new RegExp(`function validPage_${k}\\(d\\)`));
});

test('rules: types after the first need the allTypes feature', () => {
  const [first, ...rest] = typeKeys;
  assert.doesNotMatch(rules.split(`match /${first}/{id}`)[1].split('match /')[0], /has\('allTypes'\)/);
  for (const t of rest) assert.match(rules.split(`match /${t}/{id}`)[1].split('match /')[0], /has\('allTypes'\)/);
});

test('rules: server-only collections have no client writes', () => {
  assert.match(rules, /match \/publishes\/\{id\} \{ allow read: if isStaff\(\); \}/);
  assert.match(rules, /match \/insights\/\{day\} \{ allow read: if isStaff\(\) && has\('insights'\); \}/);
  assert.match(rules, /match \/config\/plan \{\s+allow read: if isStaff\(\);\s+allow write: if isSuper\(\);/);
  assert.match(rules, /affectedKeys\(\)\.hasAny\(\['_live'\]\)/);
});

// tests/scaffold.test.js: M0 smoke tests (namespace, i18n keys in sync between languages).
'use strict';
const assert = require('assert');
const path = require('path');

test('MM namespace and version exist', () => {
  assert.strictEqual(typeof globalThis.MM, 'object');
  assert.match(MM.version, /^\d+\.\d+\.\d+$/);
});

test('every language has the same keys as English', () => {
  const L = path.join(__dirname, '..', 'src', 'ui', 'lang');
  require(path.join(L, 'en.js')); require(path.join(L, 'pl.js'));
  const en = Object.keys(MM.lang.en).sort();
  for (const code of Object.keys(MM.lang)) assert.deepStrictEqual(Object.keys(MM.lang[code]).sort(), en, code);
});

test('i18n falls back to English, then to the key', () => {
  require(path.join(__dirname, '..', 'src', 'ui', 'i18n.js'));
  MM.lang.xx = {}; MM.i18n.setLang('xx');
  assert.strictEqual(MM.i18n.t('roundN', { n: '9' }) === 'Round 9', true);
  assert.strictEqual(MM.i18n.t('noSuchKey'), 'noSuchKey');
  delete MM.lang.xx; MM.i18n.setLang('en');
});

test('i18n.error translates core messages (numbers kept, "file: " prefix kept); unknown ones pass through', () => {
  require(path.join(__dirname, '..', 'src', 'ui', 'i18n.js'));
  MM.i18n.setLang('pl');
  assert.strictEqual(MM.i18n.error('not enough players for round 3'), 'Za mało graczy na rundę 3.');
  assert.strictEqual(MM.i18n.error('x.zip: not a zip file'), 'x.zip: To nie jest plik zip.');
  assert.strictEqual(MM.i18n.error('something new'), 'something new');
  MM.i18n.setLang('en');
  assert.strictEqual(MM.i18n.error('not enough players for round 3'), 'not enough players for round 3');
});

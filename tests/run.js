// tests/run.js: tiny test runner. Loads src/core/*.js (mm.js first), then runs tests/*.test.js. Exports: global test(name, fn).
'use strict';
const fs = require('fs');
const path = require('path');

const CORE = path.join(__dirname, '..', 'src', 'core');
const coreFiles = fs.readdirSync(CORE).filter(f => f.endsWith('.js')).sort((a, b) =>
  (a === 'mm.js' ? -1 : b === 'mm.js' ? 1 : a.localeCompare(b)));
coreFiles.forEach(f => require(path.join(CORE, f)));

const tests = [];
globalThis.test = (name, fn) => tests.push({ name, fn });
fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort()
  .forEach(f => require(path.join(__dirname, f)));

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); }
    catch (e) { failed++; console.log('FAIL', t.name, '\n  ', e && e.stack || e); }
  }
  console.log(`tests: ${tests.length - failed}/${tests.length} passed`);
  process.exitCode = failed ? 1 : 0;
})();

// tools/check.js: the one check command: tests, build, lint (header line, size warning, index.html loads every src script).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { build, scriptList } = require('./build');

const ROOT = path.join(__dirname, '..');
const MAX_LINES = 250;
let errors = 0, warnings = 0;
const err = m => { errors++; console.log('ERROR', m); };
const warn = m => { warnings++; console.log('warn ', m); };

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'fixtures') walk(p, out); }
    else if (/\.(js|css|html)$/.test(e.name)) out.push(p);
  }
  return out;
}

// 1. Tests
const t = spawnSync(process.execPath, [path.join(ROOT, 'tests', 'run.js')], { encoding: 'utf8' });
process.stdout.write(t.stdout + t.stderr);
if (t.status !== 0) err('tests failed');

// 2. Build
try { const r = build(); console.log('build: ok,', r.bytes, 'bytes'); } catch (e) { err(e.message); }

// 3. Lint
const files = ['src', 'tools', 'tests'].flatMap(d => walk(path.join(ROOT, d)));
for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  if (!/^(\/\/|\/\*|<!--)\s*\S+.*\S/.test(lines[0])) err(rel + ': first line must be a header comment (purpose + exports)');
  if (lines.length > MAX_LINES) warn(rel + ': ' + lines.length + ' lines (guideline ~' + MAX_LINES + ')');
}
const loaded = new Set(scriptList());
for (const f of walk(path.join(ROOT, 'src')).filter(f => f.endsWith('.js'))) {
  const rel = path.relative(path.join(ROOT, 'src'), f).split(path.sep).join('/');
  if (!loaded.has(rel)) err('src/' + rel + ' is not loaded by src/index.html');
}

console.log(`check: ${errors} error(s), ${warnings} warning(s)`);
process.exitCode = errors ? 1 : 0;

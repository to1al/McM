// tools/build.js: inlines src/index.html's CSS and scripts into dist/McM.html; copies dev test pages. Exports: build() → {out, bytes}.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

function read(rel) {
  const p = path.join(SRC, rel);
  if (!fs.existsSync(p)) throw new Error('build: index.html references missing file ' + rel);
  return fs.readFileSync(p, 'utf8');
}

function build() {
  let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g,
    (m, href) => '<style>\n' + read(href) + '</style>');
  // Escape "</script" inside inlined code so it cannot close the tag early.
  html = html.replace(/<script src="([^"]+)"><\/script>/g,
    (m, src) => '<script>\n' + read(src).replace(/<\/script/gi, '<\\/script') + '</script>');
  if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('build: unrecognised external reference left in dist');
  // The single-file app is what people share: it carries the licence and credits with it (MIT requires the notice).
  const notice = ['LICENSE', 'NOTICE'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/--/g, '- -')).join('\n');
  html = html.replace(/^(<!-- [^\n]*-->\n)?/, m => m + '<!--\n' + notice + '-->\n');
  fs.mkdirSync(DIST, { recursive: true });
  const out = path.join(DIST, 'McM.html');
  fs.writeFileSync(out, html);
  // The app used to be built as macmahon.html: remove that stale copy so nobody opens an old version.
  fs.rmSync(path.join(DIST, 'macmahon.html'), { force: true });
  // Second copy of the storage test page at another path, to test IndexedDB sharing between files.
  fs.copyFileSync(path.join(ROOT, 'tools', 'storage-test.html'), path.join(DIST, 'storage-test.html'));
  return { out, bytes: Buffer.byteLength(html) };
}

/** Script paths referenced by src/index.html, in load order. */
function scriptList() {
  const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
}

module.exports = { build, scriptList };
if (require.main === module) { const r = build(); console.log('built', r.out, r.bytes, 'bytes'); }

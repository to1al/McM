// core/xml.js: tiny XML reader for imports (no DOM, works in Node): elements, attributes, text, entities, CDATA, comments. Exports: MM.xml.{parse, child, all, text}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

  function decode(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, function (m, e) {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1));
      return ENT[e] !== undefined ? ENT[e] : m;
    });
  }

  /**
   * @returns {{name:string, attrs:Object, children:Object[], text:string}} root element.
   * text = the element's own text (trimmed); children = child elements in order. Throws on broken XML.
   */
  function parse(src) {
    var i = 0, n = src.length, stack = [], root = null;
    var fail = function (msg) { throw new Error('XML: ' + msg + ' near character ' + i); };
    while (i < n) {
      var lt = src.indexOf('<', i);
      if (lt < 0) lt = n;
      if (lt > i && stack.length) stack[stack.length - 1].raw += src.slice(i, lt);
      if (lt >= n) break;
      i = lt;
      if (src.startsWith('<!--', i)) { var c = src.indexOf('-->', i); if (c < 0) fail('comment not closed'); i = c + 3; continue; }
      if (src.startsWith('<![CDATA[', i)) {
        var e = src.indexOf(']]>', i); if (e < 0) fail('CDATA not closed');
        if (stack.length) stack[stack.length - 1].cdata += src.slice(i + 9, e);
        i = e + 3; continue;
      }
      if (src.startsWith('<?', i) || src.startsWith('<!', i)) { var q = src.indexOf('>', i); if (q < 0) fail('declaration not closed'); i = q + 1; continue; }
      var gt = src.indexOf('>', i);
      if (gt < 0) fail('tag not closed');
      var tag = src.slice(i + 1, gt);
      i = gt + 1;
      if (tag[0] === '/') {
        var name = tag.slice(1).trim(), el = stack.pop();
        if (!el || el.name !== name) fail('</' + name + '> does not match <' + (el ? el.name : '') + '>');
        finish(el);
        continue;
      }
      var selfClose = tag[tag.length - 1] === '/';
      if (selfClose) tag = tag.slice(0, -1);
      var m = tag.match(/^([^\s]+)\s*([\s\S]*)$/);
      if (!m) fail('empty tag');
      var node = { name: m[1], attrs: {}, children: [], text: '', raw: '', cdata: '' };
      m[2].replace(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, function (x, k, v, a, b) { node.attrs[k] = decode(a !== undefined ? a : b); });
      if (stack.length) stack[stack.length - 1].children.push(node);
      else if (!root) root = node;
      else fail('more than one root element');
      if (selfClose) finish(node); else stack.push(node);
    }
    if (stack.length) fail('<' + stack[stack.length - 1].name + '> not closed');
    if (!root) fail('no element found');
    return root;
  }
  function finish(el) { el.text = (decode(el.raw) + el.cdata).trim(); delete el.raw; delete el.cdata; }

  /** First child element with this name (direct children only), or null. */
  function child(el, name) {
    if (!el) return null;
    for (var i = 0; i < el.children.length; i++) if (el.children[i].name === name) return el.children[i];
    return null;
  }
  function all(el, name) { return el ? el.children.filter(function (c) { return c.name === name; }) : []; }
  /** Text of the named child, or def when missing/empty. */
  function text(el, name, def) { var c = child(el, name); return c && c.text !== '' ? c.text : def; }

  MM.xml = { parse: parse, child: child, all: all, text: text };
})();

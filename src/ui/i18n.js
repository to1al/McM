// ui/i18n.js: translation lookup; messages thrown by core/ (English) translated via lang.errors. Exports: MM.i18n.t(key, params), MM.i18n.error(text), MM.i18n.setLang(code), MM.i18n.lang.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var i18n = MM.i18n = { lang: 'en' };
  i18n.setLang = function (code) { if (MM.lang[code]) i18n.lang = code; };
  // Falls back to English, then to the key itself, so a missing string is visible but not fatal.
  i18n.t = function (key, params) {
    var s = (MM.lang[i18n.lang] || {})[key];
    if (s == null) s = MM.lang.en[key];
    if (s == null) return key;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return params && k in params ? params[k] : m; });
  };
  /**
   * core/ throws plain English messages. lang.errors maps them (numbers written as {n}) to translations;
   * a 'file name: message' prefix is kept. Unknown messages are shown as they are.
   */
  i18n.error = function (text) {
    var map = (MM.lang[i18n.lang] || {}).errors || {};
    var one = function (msg) {
      var n = (msg.match(/\d+/) || [])[0], tr = map[msg.replace(/\d+/g, '{n}')];
      return tr == null ? null : tr.replace('{n}', n);
    };
    var whole = one(String(text)), i = String(text).indexOf(': ');
    if (whole != null) return whole;
    if (i > 0) { var tail = one(String(text).slice(i + 2)); if (tail != null) return String(text).slice(0, i + 2) + tail; }
    return text;
  };
})();

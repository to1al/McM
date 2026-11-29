// core/import-reg.js: import a go-tournaments.eu registration list (saved HTML page), match rows to the EGD list, flag problems. Exports: MM.importReg.{isFormat, parse(html) → rows, resolve(rows, egdIndex, state) → rows, country}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  // English country names (as the site writes them) → EGD codes. EGD uses UK for the United Kingdom.
  var COUNTRIES = {
    'austria': 'AT', 'belarus': 'BY', 'belgium': 'BE', 'bosnia and herzegovina': 'BA', 'bulgaria': 'BG', 'croatia': 'HR',
    'cyprus': 'CY', 'czech republic': 'CZ', 'czechia': 'CZ', 'denmark': 'DK', 'estonia': 'EE', 'finland': 'FI', 'france': 'FR',
    'germany': 'DE', 'greece': 'GR', 'hungary': 'HU', 'iceland': 'IS', 'ireland': 'IE', 'israel': 'IL', 'italy': 'IT',
    'latvia': 'LV', 'lithuania': 'LT', 'luxembourg': 'LU', 'malta': 'MT', 'moldova': 'MD', 'netherlands': 'NL',
    'north macedonia': 'MK', 'norway': 'NO', 'poland': 'PL', 'portugal': 'PT', 'romania': 'RO', 'russia': 'RU',
    'serbia': 'RS', 'slovakia': 'SK', 'slovenia': 'SI', 'spain': 'ES', 'sweden': 'SE', 'switzerland': 'CH', 'turkey': 'TR',
    'ukraine': 'UA', 'united kingdom': 'UK', 'great britain': 'UK', 'armenia': 'AM', 'georgia': 'GE', 'azerbaijan': 'AZ',
    'china': 'CN', 'japan': 'JP', 'korea': 'KR', 'south korea': 'KR', 'republic of korea': 'KR', 'taiwan': 'TW',
    'united states': 'US', 'usa': 'US', 'canada': 'CA', 'australia': 'AU', 'new zealand': 'NZ', 'mongolia': 'MN',
    'vietnam': 'VN', 'singapore': 'SG', 'brazil': 'BR', 'argentina': 'AR', 'mexico': 'MX', 'kazakhstan': 'KZ'
  };
  function country(s) {
    var t = String(s || '').trim();
    if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
    return COUNTRIES[t.toLowerCase()] || '';
  }

  // Raw line breaks in the HTML are just spaces; only <br> separates parts of a cell.
  var strip = function (h) {
    return String(h).replace(/\s+/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, function (m, n) { return String.fromCodePoint(+n); });
  };
  var clean = function (s) { return s.replace(/[ \t]+/g, ' ').trim(); };
  var tagText = function (h, tag) { var m = h.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')); return m ? clean(strip(m[1])) : ''; };

  function isFormat(text) { return /reg_spielerliste|registered participants/i.test(text) && /<tr/i.test(text); }

  /**
   * @returns {{nr, last, first, rank, rating, pin, country, club}[]} one per player row (header skipped).
   * Name: the native spelling (<div>) when given, else the ASCII one (<b>); assumed "Surname Firstname".
   */
  function parse(html) {
    var rows = [];
    String(html).replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, function (m, tr) {
      var cells = []; tr.replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, function (x, c) { cells.push(c); return x; });
      if (cells.length < 5 || !/^\s*\d+\s*$/.test(strip(cells[0]))) return m;
      var name = tagText(cells[1], 'div') || tagText(cells[1], 'b') || clean(strip(cells[1]));
      var parts = name.split(' ');
      var gp = strip(cells[3]).split('\n').map(clean), cc = strip(cells[4]).split('\n').map(clean);
      var pin = (gp[1] || '').match(/\d{8}/);
      rows.push({
        nr: +clean(strip(cells[0])), last: parts[0] || '', first: parts.slice(1).join(' '),
        rank: clean(strip(cells[2])).toLowerCase(), rating: /^-?\d+$/.test(gp[0] || '') ? +gp[0] : null,
        pin: pin ? pin[0] : '', country: country(cc[0]), countryText: cc[0] || '', club: cc[1] || ''
      });
      return m;
    });
    if (!rows.length) throw new Error('no players found: is this a go-tournaments.eu participants page?');
    return rows;
  }

  /**
   * Match each row to the EGD list (by PIN, else by name in either order), fill missing data, flag problems.
   * Adds: fields {last, first, rank, club, country, egd, rating} ready for addPlayer, match ('pin'|'name'|'possible'|null),
   * problems [codes], take (import by default?). Codes: placeholder, duplicate, already, noEgd, several, possible,
   * nameDiffers, rankDiffers, noRank, badRank, noCountry.
   */
  function resolve(rows, ix, state) {
    var N = MM.egdList.norm, seen = {}, have = {};
    (state ? state.players : []).forEach(function (p) { if (p.egd) have['pin:' + p.egd] = 1; have['name:' + N(p.last) + '|' + N(p.first)] = 1; });
    return rows.map(function (r) {
      var out = { nr: r.nr, problems: [], match: null, take: true, src: r };
      var f = out.fields = { last: r.last, first: r.first, rank: r.rank, club: r.club, country: r.country, egd: r.pin, rating: r.rating };
      var flag = function (c) { out.problems.push(c); };
      if (!r.last || /^n\.?\s*n\.?$/i.test((r.last + ' ' + r.first).trim())) { flag('placeholder'); out.take = false; return out; }
      var e = null;
      if (ix && r.pin) {
        e = MM.egdList.findPin(ix, r.pin);
        if (e) { out.match = 'pin'; var m = MM.egdList.matchName(ix, r.last, r.first); if (m.exact.indexOf(e) < 0) flag('nameDiffers'); }
      }
      if (ix && !e) {
        var c = MM.egdList.matchName(ix, r.last, r.first);
        if (c.exact.length === 1) { e = c.exact[0]; out.match = 'name'; }
        else if (c.exact.length > 1) { flag('several'); out.candidates = c.exact; }
        else if (c.possible.length === 1) { e = c.possible[0]; out.match = 'possible'; flag('possible'); }
        else if (c.possible.length > 1) { flag('several'); out.candidates = c.possible; }
      }
      if (e) {
        if (out.match !== 'pin') { f.last = e.last; f.first = e.first; } // EGD fixes the name order
        f.egd = e.pin; f.rating = e.gor;
        if (!f.rank) f.rank = e.rank; else if (e.rank && f.rank !== e.rank) flag('rankDiffers');
        if (!f.club) f.club = e.club;
        if (!f.country) f.country = e.country;
      } else if (ix && out.problems.indexOf('several') < 0) flag('noEgd');
      if (!f.rank) flag('noRank'); else if (!MM.rank.valid(f.rank)) flag('badRank');
      if (!f.country && r.countryText) flag('noCountry');
      var key = 'name:' + N(f.last) + '|' + N(f.first);
      if ((f.egd && have['pin:' + f.egd]) || have[key]) { flag('already'); out.take = false; }
      else if (seen[key] || (f.egd && seen['pin:' + f.egd])) { flag('duplicate'); out.take = false; }
      seen[key] = 1; if (f.egd) seen['pin:' + f.egd] = 1;
      return out;
    });
  }

  MM.importReg = { isFormat: isFormat, parse: parse, resolve: resolve, country: country };
})();

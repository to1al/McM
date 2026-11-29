// tests/egd-results.js: test helper: parse an EGD results file (as uploaded to EGD) into players + rounds. Exports: parse(text) → {header, players, rounds}.
'use strict';

const RANK = /^\d{1,2}[kdp]$/;
const GAME = /^(\d+)([+\-=])(?:\/([bw])(\d*))?$/;

/**
 * players[i]: {place, last, first, rank, country, club, egd, nums:[…], games:[{opp, res, colour, hcp}|null], zero:[res|undefined]}
 *   (opp = opponent place, res '+'|'-'|'=', colour 'b'|'w' = this player's colour; null game = '0=' / '0+' / '0-',
 *   no game: zero[r] holds its result, '+' = a bye counted as a win, '=' = ½ point as MacMahon 3.10 gives)
 * rounds[r]: {pairs:[{black, white, winner:'b'|'w'|null, hcp}], absent:[place]}
 */
function parse(text) {
  const header = {}, players = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith(';')) { const m = line.match(/^;\s*([A-Z]{2})\[(.*)\]/); if (m) header[m[1]] = m[2].trim(); continue; }
    const body = line.split(';')[0];
    const [main, pin] = body.split('|');
    const tok = main.trim().split(/\s+/);
    const place = +tok[0];
    const ri = tok.findIndex((t, i) => i > 1 && RANK.test(t));
    if (!(place > 0) || ri < 0) throw new Error('bad line: ' + line);
    const names = tok.slice(1, ri), p = { place, last: names[0], first: names.slice(1).join(' '), rank: tok[ri], country: tok[ri + 1], club: tok[ri + 2], egd: (pin || '').trim(), nums: [], games: [], zero: [] };
    for (const t of tok.slice(ri + 3)) {
      if (/^\d+(\.\d+)?$/.test(t)) { if (p.games.length) throw new Error('number after games: ' + line); p.nums.push(+t); continue; }
      const g = t.match(GAME);
      if (!g) throw new Error('bad game token ' + t + ': ' + line);
      if (+g[1] === 0) p.zero[p.games.length] = g[2];
      p.games.push(+g[1] === 0 ? null : { opp: +g[1], res: g[2], colour: g[3] || null, hcp: g[4] ? +g[4] : 0 });
    }
    players.push(p);
  }
  const nRounds = players[0].games.length;
  const byPlace = new Map(players.map(p => [p.place, p]));
  const rounds = [];
  for (let r = 0; r < nRounds; r++) {
    const pairs = [], absent = [];
    for (const p of players) {
      if (p.games.length !== nRounds) throw new Error('player ' + p.place + ': wrong number of rounds');
      const g = p.games[r];
      if (!g) { absent.push(p.place); continue; }
      const o = byPlace.get(g.opp), og = o && o.games[r];
      if (!og || og.opp !== p.place) throw new Error(`round ${r + 1}: ${p.place} vs ${g.opp} is not mutual`);
      if (p.place > g.opp) continue; // each game once
      if (!g.colour || !og.colour || g.colour === og.colour) throw new Error(`round ${r + 1}: colours of ${p.place}-${g.opp}`);
      const black = g.colour === 'b' ? p.place : g.opp, white = g.colour === 'b' ? g.opp : p.place;
      const winner = g.res === '=' ? null : (g.res === '+') === (g.colour === 'b') ? 'b' : 'w';
      pairs.push({ black, white, winner, hcp: g.hcp || og.hcp });
    }
    rounds.push({ pairs, absent });
  }
  return { header, players, rounds };
}

module.exports = { parse };

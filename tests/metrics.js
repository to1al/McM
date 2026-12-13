// tests/metrics.js: pairing quality numbers for one round, to compare our pairings with real ones. Exports: metrics(pairs, ctx) → {rematches, mmsDiffSum, mmsDiffSq, mmsDiffMax, unequal, sameClub, sameCountry, colourBad, colourRepeat}.
'use strict';

/**
 * pairs: [[blackId, whiteId], …]
 * ctx: {byId: Map id → {mms2, club, country, colourBal, lastColour}, played: Set 'a|b'}
 * mmsDiff* are in full points. colourBad = players whose |blacks − whites| is ≥ 2 after this round.
 * colourRepeat = players given the same colour as in their previous game.
 */
function metrics(pairs, ctx) {
  const m = { rematches: 0, mmsDiffSum: 0, mmsDiffSq: 0, mmsDiffMax: 0, unequal: 0, sameClub: 0, sameCountry: 0, colourBad: 0, colourRepeat: 0 };
  for (const [b, w] of pairs) {
    const pb = ctx.byId.get(b), pw = ctx.byId.get(w), d = Math.abs(pb.mms2 - pw.mms2) / 2;
    if (ctx.played.has(b + '|' + w)) m.rematches++;
    m.mmsDiffSum += d; m.mmsDiffSq += d * d; if (d > m.mmsDiffMax) m.mmsDiffMax = d; if (d) m.unequal++;
    if (pb.club && pb.club === pw.club) m.sameClub++;
    if (pb.country === pw.country) m.sameCountry++;
    if (Math.abs(pb.colourBal + 1) >= 2) m.colourBad++;
    if (Math.abs(pw.colourBal - 1) >= 2) m.colourBad++;
    if (pb.lastColour === 'B') m.colourRepeat++;
    if (pw.lastColour === 'W') m.colourRepeat++;
  }
  return m;
}

module.exports = { metrics };

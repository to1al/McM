// tests/matching.test.js: core/matching.js against van Rantwijk's original test cases, brute force on random graphs, and a 300-player size test.
'use strict';
const assert = require('assert');
const M = (n, e, mc) => MM.matching.maxWeightMatching(n, e, !!mc);
const nOf = e => e.reduce((m, x) => Math.max(m, x[0] + 1, x[1] + 1), 0);

// [edges, maxCardinality, expected mate] from mwmatching.py's test suite (via edmonds-blossom's spec).
const CASES = [
  [[[1, 2, 5], [2, 3, 11], [3, 4, 5]], true, [-1, 2, 1, 4, 3]],
  [[[1, 2, 2], [1, 3, -2], [2, 3, 1], [2, 4, -1], [3, 4, -6]], false, [-1, 2, 1, -1, -1]],
  [[[1, 2, 2], [1, 3, -2], [2, 3, 1], [2, 4, -1], [3, 4, -6]], true, [-1, 3, 4, 1, 2]],
  [[[1, 2, 8], [1, 3, 9], [2, 3, 10], [3, 4, 7]], false, [-1, 2, 1, 4, 3]],
  [[[1, 2, 8], [1, 3, 9], [2, 3, 10], [3, 4, 7], [1, 6, 5], [4, 5, 6]], false, [-1, 6, 3, 2, 5, 4, 1]],
  [[[1, 2, 9], [1, 3, 8], [2, 3, 10], [1, 4, 5], [4, 5, 4], [1, 6, 3]], false, [-1, 6, 3, 2, 5, 4, 1]],
  [[[1, 2, 9], [1, 3, 8], [2, 3, 10], [1, 4, 5], [4, 5, 3], [1, 6, 4]], false, [-1, 6, 3, 2, 5, 4, 1]],
  [[[1, 2, 9], [1, 3, 8], [2, 3, 10], [1, 4, 5], [4, 5, 3], [3, 6, 4]], false, [-1, 2, 1, 6, 5, 4, 3]],
  [[[1, 2, 9], [1, 3, 9], [2, 3, 10], [2, 4, 8], [3, 5, 8], [4, 5, 10], [5, 6, 6]], false, [-1, 3, 4, 1, 2, 6, 5]],
  [[[1, 2, 10], [1, 7, 10], [2, 3, 12], [3, 4, 20], [3, 5, 20], [4, 5, 25], [5, 6, 10], [6, 7, 10], [7, 8, 8]], false, [-1, 2, 1, 4, 3, 6, 5, 8, 7]],
  [[[1, 2, 8], [1, 3, 8], [2, 3, 10], [2, 4, 12], [3, 5, 12], [4, 5, 14], [4, 6, 12], [5, 7, 12], [6, 7, 14], [7, 8, 12]], false, [-1, 2, 1, 5, 6, 3, 4, 8, 7]],
  [[[1, 2, 23], [1, 5, 22], [1, 6, 15], [2, 3, 25], [3, 4, 22], [4, 5, 25], [4, 8, 14], [5, 7, 13]], false, [-1, 6, 3, 2, 8, 7, 1, 5, 4]],
  [[[1, 2, 19], [1, 3, 20], [1, 8, 8], [2, 3, 25], [2, 4, 18], [3, 5, 18], [4, 5, 13], [4, 7, 7], [5, 6, 7]], false, [-1, 8, 3, 2, 7, 6, 5, 4, 1]],
  [[[1, 2, 45], [1, 5, 45], [2, 3, 50], [3, 4, 45], [4, 5, 50], [1, 6, 30], [3, 9, 35], [4, 8, 35], [5, 7, 26], [9, 10, 5]], false, [-1, 6, 3, 2, 8, 7, 1, 5, 4, 10, 9]],
  [[[1, 2, 45], [1, 5, 45], [2, 3, 50], [3, 4, 45], [4, 5, 50], [1, 6, 30], [3, 9, 35], [4, 8, 26], [5, 7, 40], [9, 10, 5]], false, [-1, 6, 3, 2, 8, 7, 1, 5, 4, 10, 9]],
  [[[1, 2, 45], [1, 5, 45], [2, 3, 50], [3, 4, 45], [4, 5, 50], [1, 6, 30], [3, 9, 35], [4, 8, 28], [5, 7, 26], [9, 10, 5]], false, [-1, 6, 3, 2, 8, 7, 1, 5, 4, 10, 9]],
  [[[1, 2, 45], [1, 7, 45], [2, 3, 50], [3, 4, 45], [4, 5, 95], [4, 6, 94], [5, 6, 94], [6, 7, 50], [1, 8, 30], [3, 11, 35], [5, 9, 36], [7, 10, 26], [11, 12, 5]], false, [-1, 8, 3, 2, 6, 9, 4, 10, 1, 5, 7, 12, 11]],
  [[[1, 2, 40], [1, 3, 40], [2, 3, 60], [2, 4, 55], [3, 5, 55], [4, 5, 50], [1, 8, 15], [5, 7, 30], [7, 6, 10], [8, 10, 10], [4, 9, 30]], false, [-1, 2, 1, 5, 9, 3, 7, 6, 10, 4, 8]],
];

test('matching: original mwmatching test cases (blossoms: create, nest, relabel, expand)', () => {
  CASES.forEach(([e, mc, want], i) => assert.deepStrictEqual(M(nOf(e), e, mc), want, 'case ' + i));
  assert.deepStrictEqual(M(0, []), []);
  assert.deepStrictEqual(M(3, []), [-1, -1, -1]);
  assert.deepStrictEqual(M(2, [[0, 1, 1]]), [1, 0]);
});

// Exhaustive best (cardinality first if mc, then weight).
function brute(n, edges, mc) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach(([i, j, w]) => { adj[i].push([j, w]); adj[j].push([i, w]); });
  const used = new Array(n).fill(false);
  let best = [-1, -Infinity];
  (function go(v, card, wt) {
    while (v < n && used[v]) v++;
    if (v >= n) { const s = mc ? [card, wt] : [0, wt]; if (s[0] > best[0] || (s[0] === best[0] && s[1] > best[1])) best = s; return; }
    used[v] = true;
    go(v + 1, card, wt);
    for (const [j, w] of adj[v]) if (!used[j]) { used[j] = true; go(v + 1, card + 1, wt + w); used[j] = false; }
    used[v] = false;
  })(0, 0, 0);
  return best;
}
function score(mate, edges, mc) {
  const w = new Map(edges.map(([i, j, x]) => [Math.min(i, j) + ',' + Math.max(i, j), x]));
  let card = 0, wt = 0;
  mate.forEach((m, v) => {
    if (m > v) { card++; const x = w.get(v + ',' + m); assert.ok(x !== undefined, 'matched a non-edge'); wt += x; }
    if (m >= 0) assert.strictEqual(mate[m], v, 'mate not symmetric');
  });
  return mc ? [card, wt] : [0, wt];
}

test('matching: equals brute force on 3000 random graphs (n ≤ 10, with and without max cardinality)', () => {
  let seed = 12345;
  const rnd = k => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };
  for (let t = 0; t < 3000; t++) {
    const n = 2 + rnd(9), edges = [], density = 30 + rnd(70), maxW = [3, 20, 1000][t % 3];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rnd(100) < density) edges.push([i, j, rnd(maxW) - (t % 7 === 0 ? maxW / 4 | 0 : 0)]);
    const mc = t % 2 === 1;
    assert.deepStrictEqual(score(M(n, edges, mc), edges, mc), brute(n, edges, mc), `graph ${t}: ${JSON.stringify(edges)} mc=${mc}`);
  }
});

test('matching: 300 players, complete graph, large integer weights, under 3 s', () => {
  const n = 300, edges = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([i, j, 1e12 + rnd() * 1000]);
  const t0 = Date.now(), mate = M(n, edges, true), ms = Date.now() - t0;
  assert.ok(mate.every(m => m >= 0), 'perfect matching');
  assert.ok(ms < 3000, 'took ' + ms + ' ms');
});

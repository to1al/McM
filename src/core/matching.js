// core/matching.js: maximum-weight (optionally maximum-cardinality) matching on a general graph, Edmonds' blossom O(n³). Exports: MM.matching.maxWeightMatching(n, edges, maxCardinality) → mate[].
/*
 * Port of Joris van Rantwijk's mwmatching.py (http://jorisvr.nl/maximummatching.html), via the JS
 * version "edmonds-blossom" by Matt Krick, used under the MIT License:
 *
 *   The MIT License (MIT)
 *   Copyright (c) 2015 mattkrick
 *   Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 *   and associated documentation files (the "Software"), to deal in the Software without
 *   restriction, including without limitation the rights to use, copy, modify, merge, publish,
 *   distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
 *   Software is furnished to do so, subject to the following conditions:
 *   The above copyright notice and this permission notice shall be included in all copies or
 *   substantial portions of the Software.
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 *   BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 *   NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 *   DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * Changes in McM: closure style, explicit vertex count, strict mode, and the JS port's deviations
 * from the Python original put back to the original (found by reading, not by a failing run):
 * blossomLeaves used <= n, augmentBlossom used > n, implicit globals, empty best-edge list
 * treated as "none". This version is tested against brute force (tests/matching.test.js).
 * Weights must be integers (exact arithmetic); pairing.js keeps them below 2^53 / (2n).
 */
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /**
   * @param {number} n  vertex count (vertices 0..n-1)
   * @param {Array<[number, number, number]>} edges  [i, j, weight], i ≠ j, integer weights
   * @param {boolean} maxCardinality  true: among maximum-cardinality matchings, take max weight
   * @returns {number[]} mate[v] = matched vertex or -1
   */
  function maxWeightMatching(n, edges, maxCardinality) {
    var nE = edges.length;
    if (!nE || n < 2) return fill(n, -1);
    var maxW = 0, k, i, j, v, w, b, p, d;
    for (k = 0; k < nE; k++) if (edges[k][2] > maxW) maxW = edges[k][2];
    // endpoint[p]: vertex at endpoint p; edge k has endpoints 2k (edges[k][0]) and 2k+1 (edges[k][1]).
    var endpoint = new Array(2 * nE);
    for (p = 0; p < 2 * nE; p++) endpoint[p] = edges[p >> 1][p & 1];
    var neighbend = arrArr(n);
    for (k = 0; k < nE; k++) { neighbend[edges[k][0]].push(2 * k + 1); neighbend[edges[k][1]].push(2 * k); }

    var mate = fill(n, -1);                  // mate[v] = remote endpoint (p) of v's matched edge, or -1
    var label = fill(2 * n, 0);              // 0 free, 1 S, 2 T (5 = temp mark in scanBlossom)
    var labelEnd = fill(2 * n, -1);
    var inBlossom = range(n);
    var blossomParent = fill(2 * n, -1);
    var blossomChilds = fill(2 * n, null);
    var blossomBase = range(n).concat(fill(n, -1));
    var blossomEndPs = fill(2 * n, null);
    var bestEdge = fill(2 * n, -1);
    var blossomBestEdges = fill(2 * n, null);
    var unused = []; for (b = n; b < 2 * n; b++) unused.push(b);
    var dualVar = fill(n, maxW).concat(fill(n, 0));
    var allowEdge = fill(nE, false);
    var queue = [];

    function slack(k) { var e = edges[k]; return dualVar[e[0]] + dualVar[e[1]] - 2 * e[2]; }
    function at(arr, idx) { return idx < 0 ? arr[arr.length + idx] : arr[idx]; }

    function blossomLeaves(b, out) {
      out = out || [];
      if (b < n) { out.push(b); return out; }
      var c = blossomChilds[b];
      for (var t = 0; t < c.length; t++) { if (c[t] < n) out.push(c[t]); else blossomLeaves(c[t], out); }
      return out;
    }

    function assignLabel(w, t, p) {
      var b = inBlossom[w];
      label[w] = label[b] = t;
      labelEnd[w] = labelEnd[b] = p;
      bestEdge[w] = bestEdge[b] = -1;
      if (t === 1) blossomLeaves(b, queue);
      else if (t === 2) { var base = blossomBase[b]; assignLabel(endpoint[mate[base]], 1, mate[base] ^ 1); }
    }

    // Trace back from v and w to find a new blossom's base, or -1 for an augmenting path.
    function scanBlossom(v, w) {
      var path = [], base = -1, b, tmp;
      while (v !== -1 || w !== -1) {
        b = inBlossom[v];
        if (label[b] & 4) { base = blossomBase[b]; break; }
        path.push(b); label[b] = 5;
        if (labelEnd[b] === -1) v = -1;
        else { v = endpoint[labelEnd[b]]; b = inBlossom[v]; v = endpoint[labelEnd[b]]; }
        if (w !== -1) { tmp = v; v = w; w = tmp; }
      }
      for (var i = 0; i < path.length; i++) label[path[i]] = 1;
      return base;
    }

    function addBlossom(base, k) {
      var v = edges[k][0], w = edges[k][1];
      var bb = inBlossom[base], bv = inBlossom[v], bw = inBlossom[w];
      var b = unused.pop(), i, j, x, y, kk, leaves;
      blossomBase[b] = base; blossomParent[b] = -1; blossomParent[bb] = b;
      var path = blossomChilds[b] = [], endPs = blossomEndPs[b] = [];
      while (bv !== bb) {
        blossomParent[bv] = b; path.push(bv); endPs.push(labelEnd[bv]);
        v = endpoint[labelEnd[bv]]; bv = inBlossom[v];
      }
      path.push(bb); path.reverse(); endPs.reverse(); endPs.push(2 * k);
      while (bw !== bb) {
        blossomParent[bw] = b; path.push(bw); endPs.push(labelEnd[bw] ^ 1);
        w = endpoint[labelEnd[bw]]; bw = inBlossom[w];
      }
      label[b] = 1; labelEnd[b] = labelEnd[bb]; dualVar[b] = 0;
      leaves = blossomLeaves(b);
      for (i = 0; i < leaves.length; i++) {
        v = leaves[i];
        if (label[inBlossom[v]] === 2) queue.push(v);
        inBlossom[v] = b;
      }
      var bestEdgeTo = fill(2 * n, -1);
      for (i = 0; i < path.length; i++) {
        bv = path[i];
        var nbLists;
        if (blossomBestEdges[bv] === null) {
          nbLists = blossomLeaves(bv).map(function (v) { return neighbend[v].map(function (p) { return p >> 1; }); });
        } else nbLists = [blossomBestEdges[bv]];
        for (x = 0; x < nbLists.length; x++) {
          for (y = 0; y < nbLists[x].length; y++) {
            kk = nbLists[x][y];
            j = edges[kk][1];
            if (inBlossom[j] === b) j = edges[kk][0];
            var bj = inBlossom[j];
            if (bj !== b && label[bj] === 1 && (bestEdgeTo[bj] === -1 || slack(kk) < slack(bestEdgeTo[bj]))) bestEdgeTo[bj] = kk;
          }
        }
        blossomBestEdges[bv] = null; bestEdge[bv] = -1;
      }
      blossomBestEdges[b] = bestEdgeTo.filter(function (k) { return k !== -1; });
      bestEdge[b] = -1;
      blossomBestEdges[b].forEach(function (k) { if (bestEdge[b] === -1 || slack(k) < slack(bestEdge[b])) bestEdge[b] = k; });
    }

    function expandBlossom(b, endStage) {
      var c = blossomChilds[b], i, s, v, leaves;
      for (i = 0; i < c.length; i++) {
        s = c[i]; blossomParent[s] = -1;
        if (s < n) inBlossom[s] = s;
        else if (endStage && dualVar[s] === 0) expandBlossom(s, endStage);
        else { leaves = blossomLeaves(s); for (var q = 0; q < leaves.length; q++) inBlossom[leaves[q]] = s; }
      }
      if (!endStage && label[b] === 2) {
        var entryChild = inBlossom[endpoint[labelEnd[b] ^ 1]];
        var j = c.indexOf(entryChild), jStep, endpTrick;
        if (j & 1) { j -= c.length; jStep = 1; endpTrick = 0; } else { jStep = -1; endpTrick = 1; }
        var p = labelEnd[b], ends = blossomEndPs[b];
        while (j !== 0) {
          label[endpoint[p ^ 1]] = 0;
          label[endpoint[at(ends, j - endpTrick) ^ endpTrick ^ 1]] = 0;
          assignLabel(endpoint[p ^ 1], 2, p);
          allowEdge[at(ends, j - endpTrick) >> 1] = true;
          j += jStep;
          p = at(ends, j - endpTrick) ^ endpTrick;
          allowEdge[p >> 1] = true;
          j += jStep;
        }
        var bv = at(c, j);
        label[endpoint[p ^ 1]] = label[bv] = 2;
        labelEnd[endpoint[p ^ 1]] = labelEnd[bv] = p;
        bestEdge[bv] = -1;
        j += jStep;
        while (at(c, j) !== entryChild) {
          bv = at(c, j);
          if (label[bv] === 1) { j += jStep; continue; }
          leaves = blossomLeaves(bv);
          for (i = 0; i < leaves.length; i++) { v = leaves[i]; if (label[v] !== 0) break; }
          if (label[v] !== 0) {
            label[v] = 0;
            label[endpoint[mate[blossomBase[bv]]]] = 0;
            assignLabel(v, 2, labelEnd[v]);
          }
          j += jStep;
        }
      }
      label[b] = labelEnd[b] = -1;
      blossomChilds[b] = blossomEndPs[b] = null;
      blossomBase[b] = -1; blossomBestEdges[b] = null; bestEdge[b] = -1;
      unused.push(b);
    }

    // Swap matched/unmatched edges along the alternating path inside blossom b, from vertex v to the base.
    function augmentBlossom(b, v) {
      var t = v, i, j, jStep, endpTrick, p;
      while (blossomParent[t] !== b) t = blossomParent[t];
      if (t >= n) augmentBlossom(t, v);
      var c = blossomChilds[b], ends = blossomEndPs[b];
      i = j = c.indexOf(t);
      if (i & 1) { j -= c.length; jStep = 1; endpTrick = 0; } else { jStep = -1; endpTrick = 1; }
      while (j !== 0) {
        j += jStep;
        t = at(c, j);
        p = at(ends, j - endpTrick) ^ endpTrick;
        if (t >= n) augmentBlossom(t, endpoint[p]);
        j += jStep;
        t = at(c, j);
        if (t >= n) augmentBlossom(t, endpoint[p ^ 1]);
        mate[endpoint[p]] = p ^ 1;
        mate[endpoint[p ^ 1]] = p;
      }
      blossomChilds[b] = c.slice(i).concat(c.slice(0, i));
      blossomEndPs[b] = ends.slice(i).concat(ends.slice(0, i));
      blossomBase[b] = blossomBase[blossomChilds[b][0]];
    }

    function augmentMatching(k) {
      var v = edges[k][0], w = edges[k][1];
      for (var side = 0; side < 2; side++) {
        var s = side ? w : v, p = side ? 2 * k : 2 * k + 1;
        for (;;) {
          var bs = inBlossom[s];
          if (bs >= n) augmentBlossom(bs, s);
          mate[s] = p;
          if (labelEnd[bs] === -1) break;
          var t = endpoint[labelEnd[bs]], bt = inBlossom[t];
          s = endpoint[labelEnd[bt]];
          var jv = endpoint[labelEnd[bt] ^ 1];
          if (bt >= n) augmentBlossom(bt, jv);
          mate[jv] = labelEnd[bt];
          p = labelEnd[bt] ^ 1;
        }
      }
    }

    // Main loop: each stage finds one augmenting path (at most n stages).
    for (var stage = 0; stage < n; stage++) {
      label = fill(2 * n, 0); bestEdge = fill(2 * n, -1); blossomBestEdges = fill(2 * n, null);
      allowEdge = fill(nE, false); queue = [];
      for (v = 0; v < n; v++) if (mate[v] === -1 && label[inBlossom[v]] === 0) assignLabel(v, 1, -1);
      var augmented = false;
      for (;;) {
        while (queue.length && !augmented) {
          v = queue.pop();
          for (var ii = 0; ii < neighbend[v].length; ii++) {
            p = neighbend[v][ii]; k = p >> 1; w = endpoint[p];
            if (inBlossom[v] === inBlossom[w]) continue;
            var kSlack;
            if (!allowEdge[k]) { kSlack = slack(k); if (kSlack <= 0) allowEdge[k] = true; }
            if (allowEdge[k]) {
              if (label[inBlossom[w]] === 0) assignLabel(w, 2, p ^ 1);
              else if (label[inBlossom[w]] === 1) {
                var base = scanBlossom(v, w);
                if (base >= 0) addBlossom(base, k);
                else { augmentMatching(k); augmented = true; break; }
              } else if (label[w] === 0) { label[w] = 2; labelEnd[w] = p ^ 1; }
            } else if (label[inBlossom[w]] === 1) {
              b = inBlossom[v];
              if (bestEdge[b] === -1 || kSlack < slack(bestEdge[b])) bestEdge[b] = k;
            } else if (label[w] === 0) {
              if (bestEdge[w] === -1 || kSlack < slack(bestEdge[w])) bestEdge[w] = k;
            }
          }
        }
        if (augmented) break;
        // No augmenting path with tight edges: update duals by the smallest allowed delta.
        var deltaType = -1, delta = 0, deltaEdge = -1, deltaBlossom = -1;
        if (!maxCardinality) { deltaType = 1; delta = minOf(dualVar, n); }
        for (v = 0; v < n; v++) {
          if (label[inBlossom[v]] === 0 && bestEdge[v] !== -1) {
            d = slack(bestEdge[v]);
            if (deltaType === -1 || d < delta) { delta = d; deltaType = 2; deltaEdge = bestEdge[v]; }
          }
        }
        for (b = 0; b < 2 * n; b++) {
          if (blossomParent[b] === -1 && label[b] === 1 && bestEdge[b] !== -1) {
            d = slack(bestEdge[b]) / 2; // even for integer weights
            if (deltaType === -1 || d < delta) { delta = d; deltaType = 3; deltaEdge = bestEdge[b]; }
          }
        }
        for (b = n; b < 2 * n; b++) {
          if (blossomBase[b] >= 0 && blossomParent[b] === -1 && label[b] === 2 && (deltaType === -1 || dualVar[b] < delta)) {
            delta = dualVar[b]; deltaType = 4; deltaBlossom = b;
          }
        }
        if (deltaType === -1) { deltaType = 1; delta = Math.max(0, minOf(dualVar, n)); }
        for (v = 0; v < n; v++) {
          var lb = label[inBlossom[v]];
          if (lb === 1) dualVar[v] -= delta; else if (lb === 2) dualVar[v] += delta;
        }
        for (b = n; b < 2 * n; b++) {
          if (blossomBase[b] >= 0 && blossomParent[b] === -1) {
            if (label[b] === 1) dualVar[b] += delta; else if (label[b] === 2) dualVar[b] -= delta;
          }
        }
        if (deltaType === 1) break;
        if (deltaType === 2) {
          allowEdge[deltaEdge] = true;
          i = edges[deltaEdge][0]; j = edges[deltaEdge][1];
          if (label[inBlossom[i]] === 0) i = j;
          queue.push(i);
        } else if (deltaType === 3) {
          allowEdge[deltaEdge] = true;
          queue.push(edges[deltaEdge][0]);
        } else expandBlossom(deltaBlossom, false);
      }
      if (!augmented) break;
      for (b = n; b < 2 * n; b++) {
        if (blossomParent[b] === -1 && blossomBase[b] >= 0 && label[b] === 1 && dualVar[b] === 0) expandBlossom(b, true);
      }
    }
    for (v = 0; v < n; v++) if (mate[v] >= 0) mate[v] = endpoint[mate[v]];
    return mate;
  }

  function fill(len, x) { var a = new Array(len); for (var i = 0; i < len; i++) a[i] = x; return a; }
  function arrArr(len) { var a = new Array(len); for (var i = 0; i < len; i++) a[i] = []; return a; }
  function range(len) { var a = new Array(len); for (var i = 0; i < len; i++) a[i] = i; return a; }
  function minOf(a, len) { var m = Infinity; for (var i = 0; i < len; i++) if (a[i] < m) m = a[i]; return m; }

  MM.matching = { maxWeightMatching: maxWeightMatching };
})();

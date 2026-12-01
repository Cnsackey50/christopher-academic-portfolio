/* Mathematical Research Lab — browser/Node engine (v0.9.0; multigraphs via {n, E, multi: true}).
 * Drop-in successor of the website engines v7-graph.js (window.V7) and
 * v8-research.js (window.V8): same function names and result shapes, plus
 *  - no 72-vertex limit (graph6 short and long size fields),
 *  - canonical graph6 checks (padding bits, size field),
 *  - linear-time bridges (iterative Tarjan),
 *  - triangle expansion of any cubic graph,
 *  - loading results exported by the Python package (website bundle).
 * Exposed as window.MathLab, and also as window.V7 / window.V8 for compatibility.
 */
(function (root) {
  'use strict';

  function validate(g, maxN) {
    maxN = maxN || 100000;
    if (!g || !Number.isInteger(g.n) || g.n < 0 || g.n > maxN || !Array.isArray(g.E))
      throw Error('Expected n (0–' + maxN + ') and E edge pairs');
    const seen = new Set();
    for (const e of g.E) {
      if (!Array.isArray(e) || e.length !== 2 || e.some(v => !Number.isInteger(v) || v < 0 || v >= g.n) || e[0] === e[1])
        throw Error('Invalid simple graph edge');
      const k = Math.min(e[0], e[1]) * g.n + Math.max(e[0], e[1]);
      if (seen.has(k) && !g.multi) throw Error('Duplicate edge (set multi: true for multigraphs)');
      seen.add(k);
    }
    return g;
  }

  function parse(s) {
    s = String(s).trim().replace(/^>>graph6<</, '');
    if (s.startsWith('{')) {
      let g = JSON.parse(s);
      if (g.vertices) {
        const m = new Map(g.vertices.map((v, i) => [v, i]));
        if (m.size !== g.vertices.length) throw Error('Duplicate vertex labels');
        g = { n: m.size, E: g.edges.map(e => e.map(v => { if (!m.has(v)) throw Error('Unknown vertex ' + v); return m.get(v); })) };
      }
      return validate(g);
    }
    const a = [...s].map(c => c.charCodeAt(0) - 63);
    if (!a.length || a.some(x => x < 0 || x > 63)) throw Error('Invalid graph6');
    let n, i = 0;
    if (a[0] < 63) { n = a[0]; i = 1; }
    else if (a[1] === 63) {
      if (a.length < 8) throw Error('Truncated graph6 size field');
      n = 0; for (let k = 2; k < 8; k++) n = n * 64 + a[k];
      if (n < 258048) throw Error('Non-canonical graph6 size field');
      i = 8;
    } else {
      if (a.length < 4) throw Error('Truncated graph6 size field');
      n = a[1] * 4096 + a[2] * 64 + a[3];
      if (n < 63) throw Error('Non-canonical graph6 size field');
      i = 4;
    }
    const nbits = n * (n - 1) / 2, data = a.slice(i);
    if (data.length !== Math.ceil(nbits / 6)) throw Error('Invalid graph6 length or size');
    const E = [];
    let k = 0;
    for (let j = 1; j < n; j++) for (let q = 0; q < j; q++, k++) if (data[(k / 6) | 0] & (1 << (5 - (k % 6)))) E.push([q, j]);
    if (nbits % 6 && (data[data.length - 1] & ((1 << (6 - (nbits % 6))) - 1))) throw Error('graph6 padding bits are not zero');
    return validate({ n, E });
  }

  function toGraph6(g) {
    const n = g.n, out = [];
    if (n < 63) out.push(n);
    else if (n < 258048) out.push(63, (n >> 12) & 63, (n >> 6) & 63, n & 63);
    else throw Error('Graph too large');
    const adj = new Set(g.E.map(([u, v]) => Math.min(u, v) * n + Math.max(u, v)));
    let cur = 0, cnt = 0;
    for (let j = 1; j < n; j++) for (let i = 0; i < j; i++) {
      cur = (cur << 1) | (adj.has(i * n + j) ? 1 : 0);
      if (++cnt === 6) { out.push(cur); cur = 0; cnt = 0; }
    }
    if (cnt) out.push(cur << (6 - cnt));
    return String.fromCharCode(...out.map(x => x + 63));
  }

  function incidence(g) {
    const inc = Array.from({ length: g.n }, () => []);
    g.E.forEach(([u, v], i) => { inc[u].push(i); inc[v].push(i); });
    return inc;
  }

  function bridges(g) {
    const inc = incidence(g), disc = new Array(g.n).fill(-1), low = new Array(g.n).fill(0), out = [];
    let t = 0;
    for (let r = 0; r < g.n; r++) {
      if (disc[r] !== -1) continue;
      disc[r] = low[r] = t++;
      const st = [[r, -1, 0]];
      while (st.length) {
        const top = st[st.length - 1], v = top[0];
        if (top[2] < inc[v].length) {
          const e = inc[v][top[2]++];
          if (e === top[1]) continue;
          const [a, b] = g.E[e], w = a === v ? b : a;
          if (disc[w] === -1) { disc[w] = low[w] = t++; st.push([w, e, 0]); }
          else low[v] = Math.min(low[v], disc[w]);
        } else {
          st.pop();
          if (st.length) {
            const u = st[st.length - 1][0];
            low[u] = Math.min(low[u], low[v]);
            if (low[v] > disc[u]) out.push(top[1]);
          }
        }
      }
    }
    return out.sort((x, y) => x - y);
  }

  function componentCount(g) {
    const parent = Array.from({ length: g.n }, (_, i) => i);
    const find = x => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
    let c = g.n;
    for (const [u, v] of g.E) { const a = find(u), b = find(v); if (a !== b) { parent[a] = b; c--; } }
    return c;
  }

  function inspect(g) {
    const deg = new Array(g.n).fill(0);
    g.E.forEach(([u, v]) => { deg[u]++; deg[v]++; });
    const res = { degrees: deg, components: componentCount(g), bridges: bridges(g).map(i => g.E[i]) };
    if (g.n <= 400) { // adjacency matrix kept for the website's drawing code
      res.A = Array.from({ length: g.n }, () => new Array(g.n).fill(0));
      g.E.forEach(([u, v]) => { res.A[u][v] = res.A[v][u] = 1; });
    }
    return res;
  }

  function isCubic(g) { return g.n > 0 && inspect(g).degrees.every(d => d === 3); }

  function expand(g) {
    if (!isCubic(g)) throw Error('Triangle expansion requires a cubic graph');
    const inc = incidence(g), E = [];
    for (let v = 0; v < g.n; v++) E.push([3 * v, 3 * v + 1], [3 * v + 1, 3 * v + 2], [3 * v + 2, 3 * v]);
    g.E.forEach(([u, v], e) => E.push([3 * u + inc[u].indexOf(e), 3 * v + inc[v].indexOf(e)]));
    return validate({ n: 3 * g.n, E });
  }

  function verify(G, H, m) {
    const hs = new Set(incidence(H).map(s => s.slice().sort((a, b) => a - b).join(',')));
    const inc = incidence(G), good = [], bad = [];
    for (let v = 0; v < G.n; v++) {
      const a = inc[v].map(i => m[i]);
      const ok = a.length === 3 && a.every(x => Number.isInteger(x) && x >= 0 && x < H.E.length) && hs.has(a.sort((x, y) => x - y).join(','));
      (ok ? good : bad).push(v);
    }
    return { good, bad, proportion: G.n ? good.length / G.n : null, valid: bad.length === 0 };
  }

  function permutations3([a, b, c]) { return [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]; }

  function solve(G, H, limit, ms) {
    limit = limit || 100000; ms = ms || 500;
    if (!isCubic(G) || !isCubic(H)) throw Error('Both graphs must be nonempty cubic graphs');
    const start = Date.now(), gs = incidence(G), tuples = incidence(H).flatMap(permutations3);
    const m = new Array(G.E.length).fill(-1), done = new Array(G.n).fill(false);
    let calls = 0, stopped = false;
    function dfs(depth) {
      if (++calls > limit || Date.now() - start >= ms) { stopped = true; return false; }
      if (depth === G.n) return true;
      let v = -1, best = null;
      for (let i = 0; i < G.n; i++) if (!done[i]) {
        const opts = tuples.filter(t => gs[i].every((e, j) => m[e] === -1 || m[e] === t[j]));
        if (!opts.length) return false;
        if (best === null || opts.length < best.length) { v = i; best = opts; if (opts.length === 1) break; }
      }
      done[v] = true;
      for (const t of best) {
        const fresh = [];
        gs[v].forEach((e, j) => { if (m[e] === -1) { m[e] = t[j]; fresh.push(e); } });
        if (dfs(depth + 1)) return true;
        fresh.forEach(e => { m[e] = -1; });
        if (stopped) break;
      }
      done[v] = false;
      return false;
    }
    const ok = dfs(0);
    if (ok && !verify(G, H, m).valid) throw Error('Mapping verification failed');
    return { status: ok ? 'SAT' : stopped ? 'UNKNOWN' : 'UNSAT', calls: Math.min(calls, limit), ms: Date.now() - start, mapping: ok ? m : null };
  }

  function batch(text, maxGraphs) {
    const s = String(text).trim();
    if (!s) throw Error('Enter a dataset');
    const a = s.startsWith('[') ? JSON.parse(s) : s.startsWith('{') ? [JSON.parse(s)]
      : s.split(/\r?\n/).map(x => x.trim()).filter(x => x && x !== '>>graph6<<');
    if (!Array.isArray(a) || a.length > (maxGraphs || 1000)) throw Error('Too many graphs');
    return a.map(x => typeof x === 'string' ? parse(x) : validate(x));
  }

  function experiment(G, H, mode, limit) {
    const p = inspect(G), r = { graph: G, vertices: G.n, edges: G.E.length, components: p.components, bridges: p.bridges.length, cubic: p.degrees.every(d => d === 3) && G.n > 0 };
    if (mode === 'structure') return Object.assign(r, { status: 'ANALYZED' });
    if (!r.cubic) return Object.assign(r, { status: 'SKIPPED' });
    if (mode === 'color') return Object.assign(r, solve(G, H, limit));
    const a = solve(G, H, limit), b = solve(expand(G), expand(H), limit);
    return Object.assign(r, { original: a, expanded: b, status: [a.status, b.status].includes('UNKNOWN') ? 'UNKNOWN' : a.status === b.status ? 'AGREEMENT' : 'COUNTEREXAMPLE' });
  }

  /** Check every SAT witness in a website bundle produced by `python -m mathlab reproduce --website`. */
  function checkBundle(bundle) {
    if (!bundle || bundle.format !== 'mathlab-website/1') throw Error('Unknown bundle format');
    return bundle.results.filter(r => r.task === 'hcolor' && r.status === 'SAT').map(r => {
      const H = r.H || bundle.graphs[r.target];
      return { graph: r.graph, target: r.target, valid: !!H && verify(r.G, H, r.witness).valid };
    });
  }

  const K4 = { n: 4, E: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] };
  const P = { n: 10, E: [...Array.from({ length: 5 }, (_, i) => [i, (i + 1) % 5]), ...Array.from({ length: 5 }, (_, i) => [i, i + 5]), ...Array.from({ length: 5 }, (_, i) => [i + 5, (i + 2) % 5 + 5])] };

  const api = { version: '0.10.0-beta.1', parse, validate, toGraph6, inspect, bridges, expand, verify, solve, batch, experiment, checkBundle, K4, P };
  root.MathLab = api;
  root.V7 = root.V7 || { parse, validate, inspect, expand, verify };
  root.V8 = root.V8 || { K4, P, solve, batch, experiment };
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);

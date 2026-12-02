(function(root) {
  'use strict';

  function normalize(g) {
    if (!g || !Number.isInteger(g.n) ||
        g.n < 1 || g.n > 72 ||
        !Array.isArray(g.E) ||
        g.E.length > 2000) {
      throw new Error('Expected a graph with 1–72 vertices');
    }

    if (g.multi !== undefined &&
        typeof g.multi !== 'boolean') {
      throw new Error('Invalid multigraph flag');
    }

    const seen = new Set();

    const E = g.E.map(e => {
      if (!Array.isArray(e) || e.length !== 2 ||
          e.some(v => !Number.isInteger(v) ||
            v < 0 || v >= g.n) ||
          e[0] === e[1]) {
        throw new Error('Invalid graph edge');
      }

      const k = [...e].sort((a,b) => a-b).join(',');

      if (seen.has(k) && g.multi !== true) {
        throw new Error('Parallel edges require multi=true');
      }

      seen.add(k);
      return [...e];
    });

    return {n:g.n, E, multi:g.multi === true};
  }

  function verifyColoring(g, colors) {
    if (!Array.isArray(colors) ||
        colors.length !== g.E.length ||
        colors.some(c => !Number.isInteger(c) ||
          c < 0 || c > 2)) return false;

    const used = Array.from(
      {length:g.n}, () => new Set()
    );

    for (let i = 0; i < g.E.length; i++) {
      const [u,v] = g.E[i];
      const c = colors[i];

      if (used[u].has(c) || used[v].has(c)) {
        return false;
      }

      used[u].add(c);
      used[v].add(c);
    }

    return true;
  }

  async function classify(g, artifacts, code) {
    const graph = normalize(g);

    const result = await root.MathLabCloud.classifySnark(
      graph, artifacts, code
    );

    const statuses = [
      'CONFIRMED_SNARK',
      'NOT_SNARK',
      'UNDETERMINED'
    ];

    if (!result ||
        !statuses.includes(result.broad) ||
        !statuses.includes(result.strict)) {
      throw new Error('Invalid classification response');
    }

    const c = result.coloring;

    if (c?.status === 'SAT') {
      if (!c.witness_verified ||
          !verifyColoring(graph, c.colors)) {
        throw new Error('Coloring witness verification failed');
      }
    }

    if (result.broad === 'CONFIRMED_SNARK') {
      if (c?.status !== 'UNSAT' ||
          c.unsat_certified !== true ||
          !c.certificate) {
        throw new Error('Missing certified UNSAT result');
      }
    }

    if (result.strict === 'CONFIRMED_SNARK') {
      if (result.broad !== 'CONFIRMED_SNARK' ||
          result.cyclic_connectivity?.at_least_four !== true ||
          result.cyclic_connectivity?.complete !== true ||
          result.properties?.girth < 5 ||
          !Number.isFinite(result.properties?.girth)) {
        throw new Error('Incomplete strict classification');
      }
    }

    return {
      format:'mathlab-snark-classification/1',
      created:new Date().toISOString(),
      graph,
      result
    };
  }

  function fingerprint(g) {
    const E = g.E.map(e =>
      [...e].sort((a,b) => a-b).join(',')
    ).sort();

    return JSON.stringify([g.n,E]);
  }

  function dataset(records) {
    const seen = new Set();
    const graphs = [];

    for (const record of records) {
      if (record.result?.broad !== 'CONFIRMED_SNARK') {
        continue;
      }

      const graph = normalize(record.graph);
      const key = fingerprint(graph);

      if (seen.has(key)) continue;
      seen.add(key);

      graphs.push({
        name:record.name || 'Snark-' + (graphs.length+1),
        ...graph
      });
    }

    return graphs;
  }

  root.MathLabSnarks = {
    normalize,
    verifyColoring,
    classify,
    fingerprint,
    dataset
  };

})(typeof window !== 'undefined' ? window : globalThis);

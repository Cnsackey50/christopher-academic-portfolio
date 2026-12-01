(function(root) {
  'use strict';

  async function request(operation, payload = {}, accessCode = '') {
    if (!accessCode.trim()) {
      throw new Error('Enter your cloud access code');
    }

    const response = await fetch('/api/mathlab-graphs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lab-Access': accessCode.trim()
      },
      body: JSON.stringify({...payload, operation}),
      signal: AbortSignal.timeout(100000)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof data.detail === 'string'
          ? data.detail
          : JSON.stringify(data.detail || data)
      );
    }

    return data;
  }

  root.MathLabCloud = {
    request,
    registry: code => request('registry', {}, code),
    named: (name, code) => request('named', {name}, code),
    analyze: (graph, code) => request('analyze', {graph}, code),
    expand: (graph, code) => request('expand', {graph}, code),
    random: (n, seed, code) =>
      request('random', {n, seed}, code),
    solve: (G, H, code) =>
      request('hcolor-solve', {G,H}, code),
    verify: (G, H, mapping, code) =>
      request('hcolor-verify', {G,H,mapping}, code),
    threshold: (G, H, k, include_artifacts, code) =>
      request(
        'hcolor-threshold',
        {G,H,k,include_artifacts},
        code
      ),

    certify: (G, H, include_artifacts, code) =>
      request('hcolor-certify', {G,H,include_artifacts}, code)
  };
})(window);

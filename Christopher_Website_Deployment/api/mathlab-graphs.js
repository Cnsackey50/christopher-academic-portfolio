const { timingSafeEqual } = require('node:crypto');

const BASE = 'https://mathlab-api-staging.onrender.com/api/v1';

function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a.trim());
  const y = Buffer.from(b.trim());
  return x.length > 0 &&
    x.length === y.length &&
    timingSafeEqual(x, y);
}

function graph(g) {
  if (!g || !Number.isInteger(g.n) ||
      g.n < 0 || g.n > 72 ||
      !Array.isArray(g.E) || g.E.length > 2556) {
    throw new Error('Invalid graph or size limit exceeded');
  }

  if (g.multi !== undefined && typeof g.multi !== 'boolean') {
    throw new Error('Invalid multigraph flag');
  }

  const seen = new Set();

  for (const e of g.E) {
    if (!Array.isArray(e) || e.length !== 2 ||
        e.some(v => !Number.isInteger(v) || v < 0 || v >= g.n) ||
        e[0] === e[1]) {
      throw new Error('Invalid graph edge');
    }

    const k = [...e].sort((a,b) => a-b).join(',');

    if (seen.has(k) && g.multi !== true) {
      throw new Error('Parallel edges require multi=true');
    }

    seen.add(k);
  }

  return { n: g.n, E: g.E, multi: g.multi === true };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({detail:'Method not allowed'});
  }

  const key = process.env.MATHLAB_API_KEY;
  const access = process.env.MATHLAB_ACCESS_CODE;

  if (!key || !access || !access.trim()) {
    return res.status(503).json({
      detail:'Cloud laboratory is not configured'
    });
  }

  if (!equal(req.headers['x-lab-access'], access)) {
    return res.status(401).json({
      detail:'Invalid laboratory access code'
    });
  }

  let path, payload, method = 'POST';

  try {
    const b = typeof req.body === 'string'
      ? JSON.parse(req.body) : req.body;

    if (!b || Buffer.byteLength(JSON.stringify(b)) > 200000) {
      throw new Error('Invalid request size');
    }

    switch (b.operation) {
      case 'registry':
        path = '/graphs/registry';
        method = 'GET';
        break;

      case 'named':
        if (typeof b.name !== 'string' ||
            !/^[A-Za-z0-9]{1,40}$/.test(b.name)) {
          throw new Error('Invalid graph name');
        }
        path = '/graphs/named/' + b.name;
        method = 'GET';
        break;

      case 'analyze':
        path = '/graphs/analyze';
        payload = graph(b.graph);
        break;

      case 'expand':
        path = '/graphs/expand';
        payload = graph(b.graph);
        if (payload.n > 24) {
          throw new Error('Expansion limited to 24 vertices');
        }
        break;

      case 'random':
        if (!Number.isInteger(b.n) ||
            b.n < 4 || b.n > 72 || b.n % 2 ||
            !Number.isSafeInteger(b.seed)) {
          throw new Error('Invalid order or seed');
        }
        path = '/graphs/random';
        payload = {n:b.n, seed:b.seed, kind:'cubic'};
        break;

      case 'hcolor-solve':
        path = '/hcoloring/solve';
        payload = {G:graph(b.G), H:graph(b.H), time_limit:5};
        break;

      case 'hcolor-verify':
        path = '/hcoloring/verify';
        payload = {G:graph(b.G), H:graph(b.H), mapping:b.mapping};

        if (!Array.isArray(payload.mapping) ||
            payload.mapping.length !== payload.G.E.length ||
            !payload.mapping.every(x =>
              Number.isInteger(x) && x >= 0 &&
              x < payload.H.E.length)) {
          throw new Error('Invalid edge mapping');
        }
        break;

      case 'hcolor-threshold': {
        path = '/hcoloring/threshold';

        const G = graph(b.G);
        const H = graph(b.H);

        if (!Number.isInteger(b.k) ||
            b.k < 0 || b.k > G.n) {
          throw new Error('Invalid good-vertex threshold');
        }

        if (G.n > 72 || H.n > 72) {
          throw new Error('Threshold graph limit: 72 vertices');
        }

        payload = {
          G,
          H,
          k:b.k,
          time_limit:20,
          include_artifacts:b.include_artifacts === true
        };

        break;
      }

      case 'snark-classify':
        path = '/snarks/classify';
        payload = {
          graph:graph(b.graph),
          time_limit:20,
          include_artifacts:b.include_artifacts === true
        };
        break;

      case 'hcolor-certify':
        path = '/hcoloring/certify';
        payload = {
          G:graph(b.G),
          H:graph(b.H),
          time_limit:20,
          include_artifacts:b.include_artifacts === true
        };
        break;

      default:
        throw new Error('Unsupported operation');
    }
  } catch (error) {
    return res.status(400).json({detail:error.message});
  }

  try {
    const options = {
      method,
      headers:{
        'Content-Type':'application/json',
        'X-API-Key':key
      },
      signal:AbortSignal.timeout(90000)
    };

    if (method === 'POST') {
      options.body = JSON.stringify(payload);
    }

    const response = await fetch(BASE + path, options);

    const retryAfter = response.headers.get('retry-after');

    if (retryAfter) {
      res.setHeader('Retry-After', retryAfter);
    }

    const data = await response.json();

    return res.status(response.status).json(data);
  } catch {
    return res.status(502).json({
      detail:'Cloud computation unavailable. Please retry.'
    });
  }
};

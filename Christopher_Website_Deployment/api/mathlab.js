const { timingSafeEqual } = require('node:crypto');

function equal(a, b) {
  const x = Buffer.from(String(a || '').trim());
  const y = Buffer.from(String(b || '').trim());
  return x.length === y.length && timingSafeEqual(x, y);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      detail: 'Method not allowed'
    });
  }

  const key = process.env.MATHLAB_API_KEY;
  const access = process.env.MATHLAB_ACCESS_CODE;

  if (!key || !access) {
    return res.status(503).json({
      detail: 'Cloud laboratory is not configured'
    });
  }

  if (!equal(req.headers['x-lab-access'], access)) {
    return res.status(401).json({
      detail: 'Invalid laboratory access code'
    });
  }

  try {
    const body = typeof req.body === 'string'
      ? JSON.parse(req.body) : req.body;

    if (!body || typeof body !== 'object') {
      return res.status(400).json({
        detail: 'Invalid request'
      });
    }

    const n = body.num_vars;
    const clauses = body.clauses;

    if (
      !Number.isInteger(n) || n < 0 || n > 150 ||
      !Array.isArray(clauses) || clauses.length > 2000 ||
      !clauses.every(c =>
        Array.isArray(c) && c.every(l =>
          Number.isInteger(l) && l !== 0 &&
          Math.abs(l) <= n
        )
      ) ||
      Buffer.byteLength(JSON.stringify(body)) > 200000
    ) {
      return res.status(400).json({
        detail: 'Invalid formula or laboratory limit exceeded'
      });
    }

    const certify = body.certify === true;

    const response = await fetch(
      'https://mathlab-api-staging.onrender.com/api/v1/sat/solve',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': key
        },
        body: JSON.stringify({
          num_vars: n,
          clauses,
          method: 'cdcl',
          time_limit: 5,
          certify,
          certificate_time_limit: 10,
          include_proof: certify
        }),
        signal: AbortSignal.timeout(90000)
      }
    );

    const data = await response.json();
    return res.status(response.status).json(data);

  } catch (error) {
    return res.status(502).json({
      detail: 'Cloud computation unavailable. Please retry.'
    });
  }
};

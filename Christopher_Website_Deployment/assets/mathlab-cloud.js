(function(root) {
  'use strict';

  const MAX_RETRIES = 3;
  const MAX_WAIT_MS = 120000;

  class CloudError extends Error {
    constructor(message, status, retryAfterMs = null) {
      super(message);
      this.name = 'CloudError';
      this.status = status;
      this.retryAfterMs = retryAfterMs;
    }
  }

  function retryDelay(value) {
    if (!value) return null;

    const seconds = Number(value);

    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }

    const date = Date.parse(value);

    return Number.isFinite(date)
      ? Math.max(0, date - Date.now())
      : null;
  }

  const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  let retryObserver = null;
  let stopRequested = () => false;

  function setRetryObserver(observer, shouldStop) {
    retryObserver = typeof observer === 'function'
      ? observer : null;

    stopRequested = typeof shouldStop === 'function'
      ? shouldStop : () => false;
  }

  async function waitForRetry(ms, status, attempt) {
    const deadline = Date.now() + ms;

    while (Date.now() < deadline) {
      if (stopRequested()) {
        throw new CloudError('Batch stopped during retry wait', 0);
      }

      const remaining = deadline - Date.now();

      if (retryObserver) {
        retryObserver({
          status,
          attempt,
          maxRetries: MAX_RETRIES,
          remainingMs: remaining
        });
      }

      await sleep(Math.min(1000, remaining));
    }
  }

  async function request(operation, payload = {}, accessCode = '') {
    if (!accessCode.trim()) {
      throw new Error('Enter your cloud access code');
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (stopRequested()) {
        throw new CloudError('Batch stopped', 0);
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

      const data = await response.json().catch(() => null);

      if (response.ok) {
        if (data === null) {
          throw new CloudError('Invalid cloud response', 502);
        }

        return data;
      }

      const message = typeof data?.detail === 'string'
        ? data.detail
        : data
        ? JSON.stringify(data.detail || data)
        : 'Cloud HTTP error ' + response.status;

      const serverDelay = retryDelay(
        response.headers.get('Retry-After')
      );

      const error = new CloudError(
        message,
        response.status,
        serverDelay
      );

      const retryable =
        response.status === 429 ||
        (response.status === 503 && serverDelay !== null);

      if (!retryable || attempt === MAX_RETRIES) {
        throw error;
      }

      const delay = serverDelay !== null
        ? Math.max(1000, serverDelay + 500)
        : response.status === 429
        ? 61000
        : 5000 * Math.pow(2, attempt);

      if (delay > MAX_WAIT_MS) {
        throw error;
      }

      await waitForRetry(
        delay,
        response.status,
        attempt + 1
      );
    }
  }

  root.MathLabCloud = {
    request,
    CloudError,
    setRetryObserver,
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

    classifySnark: (graph, include_artifacts, code) =>
      request(
        'snark-classify',
        {graph,include_artifacts},
        code
      ),

    certify: (G, H, include_artifacts, code) =>
      request('hcolor-certify', {G,H,include_artifacts}, code)
  };
})(window);

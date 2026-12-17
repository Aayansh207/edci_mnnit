import assert from 'node:assert/strict';

export async function checkPortal(origin, request = fetch) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Remote smoke tests require HTTPS');
  }
  for (const [path, status] of /** @type {const} */ ([
    ['/api/health', 200], ['/api/auth/me', 401], ['/sign-in', 200], ['/', 200]
  ])) {
    const response = await request(new URL(path, url), {
      redirect: 'manual', signal: AbortSignal.timeout(10000)
    });
    assert.equal(response.status, status, path);
    if (path === '/api/health') {
      assert.match(response.headers.get('cache-control') || '', /no-store/);
      const body = await response.json();
      assert.equal(body.status, 'healthy');
      assert.equal(body.services?.database, 'connected');
    } else if (path === '/api/auth/me') {
      assert.equal((await response.json()).success, false);
    } else {
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      await response.body?.cancel();
    }
  }
}

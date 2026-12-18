import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPortal } from '../scripts/checks.mjs';

const origin = 'https://portal.example';
const healthy = { status: 'healthy', services: { database: 'connected' } };

function portal({ health = healthy, cache = 'no-store', auth = 401 } = {}) {
  return async (url) => {
    switch (url.pathname) {
      case '/api/health':
        return Response.json(health, { headers: { 'Cache-Control': cache } });
      case '/api/auth/me':
        return Response.json({ success: false }, { status: auth });
      default:
        return new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } });
    }
  };
}

test('accepts a healthy portal', () => checkPortal(origin, portal()));
test('rejects cached readiness', () =>
  assert.rejects(checkPortal(origin, portal({ cache: 'public' })), /no-store/));
test('rejects disconnected database even on HTTP 200', () =>
  assert.rejects(checkPortal(origin, portal({
    health: { ...healthy, services: { database: 'disconnected' } }
  })), /disconnected/));
test('rejects anonymous access and redirects', async () => {
  for (const auth of [200, 302]) {
    await assert.rejects(checkPortal(origin, portal({ auth })), /api\/auth/);
  }
});
test('requires HTTPS on shared hosts', () =>
  assert.rejects(checkPortal('http://portal.example', portal()), /HTTPS/));

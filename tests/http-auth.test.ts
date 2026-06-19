import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'net';
import { AgentRegistry } from '../src/registry.js';
import { createHttpServer } from '../src/http-server.js';

const TOKEN = 'test-secret-token';

describe('HTTP control-plane auth', () => {
  let registry: AgentRegistry;
  let server: ReturnType<typeof createHttpServer>;
  let base: string;

  beforeAll(async () => {
    registry = new AgentRegistry(':memory:');
    // port 0 → OS assigns a free port; corsOrigin set to a concrete (non-wildcard) origin.
    server = createHttpServer(registry, 0, { token: TOKEN, corsOrigin: 'http://localhost:5173' });
    await new Promise<void>(r => {
      const check = () => {
        const addr = (server as any).address?.() as AddressInfo | null;
        if (addr && typeof addr === 'object' && addr.port) { base = `http://127.0.0.1:${addr.port}`; r(); }
        else setTimeout(check, 10);
      };
      check();
    });
  });

  afterAll(() => {
    server.close();
    registry.close();
  });

  it('rejects /v1/* without a token (401)', async () => {
    const res = await fetch(`${base}/v1/agents`);
    expect(res.status).toBe(401);
  });

  it('rejects /v1/* with a wrong token (401)', async () => {
    const res = await fetch(`${base}/v1/agents`, {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(res.status).toBe(401);
  });

  it('allows /v1/* with the correct token (200)', async () => {
    const res = await fetch(`${base}/v1/agents`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  it('leaves /health open (no auth required)', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
  });

  it('uses a non-wildcard CORS origin', async () => {
    const res = await fetch(`${base}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });
});

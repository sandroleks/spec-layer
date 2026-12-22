import { describe, it, expect, vi } from 'vitest';
import { sha256 } from 'js-sha256';
import { route, MAX_INSTANCE_NAME_LENGTH } from '../src/handlers';
import { LS_STORE_ID, type KVLike } from '../src/license';
import { memQuota } from './quotaHarness';
import { SlidingWindowLimiter } from '../src/ratelimit';
import { hashFigmaId } from '../src/identity';

const UUID_KEY = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

class MemKV {
  map = new Map<string, string>();
  async get(k: string) { return this.map.get(k) ?? null; }
  async put(k: string, v: string, _opts?: { expirationTtl?: number }) { this.map.set(k, v); }
  async delete(k: string) { this.map.delete(k); }
  async list(opts: { prefix: string }) {
    return { keys: [...this.map.keys()].filter((k) => k.startsWith(opts.prefix)).map((name) => ({ name })) };
  }
  async getStream(k: string): Promise<ReadableStream | null> {
    const v = this.map.get(k);
    return v === undefined ? null : new Response(v).body;
  }
}

const baseDeps = () => ({
  salt: 'salt',
  anthropicKey: 'sk',
  fetcher: vi.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
  // The interface, not the class: the activation test at the bottom swaps in
  // a three-method stub whose `put` throws.
  licenseCache: new MemKV() as KVLike,
  now: () => Date.parse('2026-07-01T00:00:00Z'),
  quotaFor: memQuota(() => Date.parse('2026-07-01T00:00:00Z')),
  log: vi.fn(),
  licenseLimiter: new SlidingWindowLimiter(20, 60_000),
  requestLimiter: new SlidingWindowLimiter(60, 60_000),
  libraryStore: new MemKV(),
  metrics: { write: vi.fn() },
  events: { write: vi.fn() },
});

/** The `n`th data point the route wrote. */
const point = (d: ReturnType<typeof baseDeps>, n = 0) =>
  (d.metrics.write as ReturnType<typeof vi.fn>).mock.calls[n][0] as { indexes: string[]; blobs: string[]; doubles: number[] };

describe('route', () => {
  it('GET /v1/quota returns the snapshot for a free identity', async () => {
    const res = await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), baseDeps());
    expect(res.status).toBe(200);
    const body = await res.json() as { tier: string; used: number; limit: number; remaining: number; resetsAt: string; publish: { tier: string; used: number; limit: number; remaining: number; resetsAt: string } };
    expect(body.tier).toBe('free');
    expect(body.used).toBe(0);
    expect(body.limit).toBe(20);
    expect(body.remaining).toBe(20);
    expect(body.publish.tier).toBe('free');
    expect(body.publish.used).toBe(0);
    expect(body.publish.limit).toBe(10);
    expect(body.publish.remaining).toBe(10);
  });

  it('GET /v1/quota carries the publish snapshot for a free identity', async () => {
    const res = await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), baseDeps());
    const body = await res.json() as { tier: string; limit: number; publish: { tier: string; used: number; limit: number | null; resetsAt: string } };
    expect(body.limit).toBe(20);
    expect(body.publish).toEqual({ tier: 'free', used: 0, limit: 10, remaining: 10, resetsAt: '2026-08-01T00:00:00.000Z' });
  });

  it('GET /v1/quota reports an unlimited publish snapshot for pro', async () => {
    const d = baseDeps();
    await d.licenseCache.put(`lic:${sha256(UUID_KEY)}`, JSON.stringify({ status: 'active', validatedAt: d.now() }));
    const res = await route(new Request('https://p.test/v1/quota', { headers: { Authorization: `Bearer ${UUID_KEY}` } }), d);
    const body = await res.json() as { publish: { tier: string; limit: number | null } };
    expect(body.publish.tier).toBe('pro');
    expect(body.publish.limit).toBeNull();
  });

  it('GET /v1/quota meters publishing under the Figma identity when a key is not active', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => new Response(
      JSON.stringify({ valid: false, license_key: { status: 'expired' }, meta: { store_id: LS_STORE_ID } }), { status: 200 },
    )) as unknown as typeof fetch;
    await d.quotaFor(`free:${hashFigmaId('u1', 'salt')}`, 'publish').commit('free', 'seed', '{}');
    const res = await route(new Request('https://p.test/v1/quota', {
      headers: { Authorization: `Bearer ${UUID_KEY}`, 'X-Figma-User': 'u1' },
    }), d);
    const body = await res.json() as { tier: string; publish: { used: number } };
    expect(body.tier).toBe('free');
    expect(body.publish.used).toBe(1);
  });

  it('GET /v1/quota is 401 without identity', async () => {
    const res = await route(new Request('https://p.test/v1/quota'), baseDeps());
    expect(res.status).toBe(401);
  });

  it('POST /v1/license/activate proxies to Lemon Squeezy', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => new Response(JSON.stringify({
      activated: true, instance: { id: 'i1' }, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID },
    }), { status: 200 })) as unknown as typeof fetch;
    const res = await route(new Request('https://p.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY, instanceName: 'Figma plugin' }),
    }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ valid: true, status: 'active', instanceId: 'i1' });
  });

  it('forwards at most 64 characters of instanceName to Lemon Squeezy', async () => {
    const d = baseDeps();
    const sent: string[] = [];
    d.fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(String(init.body));
      return new Response(JSON.stringify({ activated: true, instance: { id: 'i1' }, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID } }), { status: 200 });
    }) as unknown as typeof fetch;
    await route(new Request('https://p.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY, instanceName: `  ${'x'.repeat(500)}  ` }),
    }), d);
    const forwarded = JSON.parse(sent[0]) as { instance_name: string };
    expect(forwarded.instance_name).toBe('x'.repeat(MAX_INSTANCE_NAME_LENGTH));
  });

  it('POST /v1/license/activate with an instanceId validates instead of re-activating', async () => {
    const d = baseDeps();
    const activateCalls: string[] = [];
    d.fetcher = vi.fn(async (url: string) => {
      activateCalls.push(url);
      return new Response(JSON.stringify({ valid: true, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID } }), { status: 200 });
    }) as unknown as typeof fetch;
    const res = await route(new Request('https://p.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY, instanceId: 'inst-1' }),
    }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ valid: true, status: 'active', instanceId: 'inst-1' });
    expect(activateCalls).toEqual(['https://api.lemonsqueezy.com/v1/licenses/validate']);
  });

  it('429s /v1/license/activate after 20 calls from one IP inside a minute', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => new Response(JSON.stringify({
      activated: true, instance: { id: 'i1' }, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID },
    }), { status: 200 })) as unknown as typeof fetch;
    const req = () => new Request('https://proxy.test/v1/license/activate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
      body: JSON.stringify({ key: UUID_KEY }),
    });
    for (let i = 0; i < 20; i++) await route(req(), d);
    const res = await route(req(), d);
    expect(res.status).toBe(429);
  });

  it('returns 200 {valid:false,status:invalid} for a malformed key on activate', async () => {
    const d = baseDeps();
    const res = await route(new Request('https://proxy.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'hunter2' }),
    }), d);
    expect(res.status).toBe(200); // contract with old plugins: body carries the verdict
    expect(await res.json()).toEqual({ valid: false, status: 'invalid' });
  });

  it('POST /v1/license/deactivate proxies to LS and returns the outcome', async () => {
    const ls = vi.fn(async () => new Response(JSON.stringify({ deactivated: true }), { status: 200 }));
    const d = { ...baseDeps(), fetcher: ls as unknown as typeof fetch };
    const res = await route(new Request('https://proxy.test/v1/license/deactivate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', instanceId: 'inst-1' }),
    }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deactivated: true });
  });

  it('400s a malformed key on /v1/license/deactivate', async () => {
    const d = baseDeps();
    const res = await route(new Request('https://proxy.test/v1/license/deactivate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: 'not-a-uuid', instanceId: 'inst-1' }),
    }), d);
    expect(res.status).toBe(400);
  });

  it('400s /v1/license/deactivate when instanceId is missing', async () => {
    const d = baseDeps();
    const res = await route(new Request('https://proxy.test/v1/license/deactivate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY }),
    }), d);
    expect(res.status).toBe(400);
  });

  it('502s deactivation cleanly when LS is unreachable (with CORS)', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => { throw new Error('ls down'); }) as unknown as typeof fetch;
    const res = await route(new Request('https://proxy.test/v1/license/deactivate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY, instanceId: 'inst-1' }),
    }), d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'ls_unreachable' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('404s unknown paths', async () => {
    const res = await route(new Request('https://p.test/nope'), baseDeps());
    expect(res.status).toBe(404);
  });

  it('routes POST /v1/libraries to publish', async () => {
    const res = await route(new Request('https://p.test/v1/libraries', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bundle: {} }),
    }), baseDeps());
    // Unauthenticated -> 401, NOT 404: proves the route matched handlePublish.
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthenticated' });
  });

  it('routes GET /v1/libraries/lib_<24hex> to pull', async () => {
    const libraryId = `lib_${'0'.repeat(24)}`;
    const res = await route(new Request(`https://p.test/v1/libraries/${libraryId}`, {
      headers: { Authorization: 'Bearer nope' },
    }), baseDeps());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'invalid_key' });
  });

  it('routes POST /v1/libraries/lib_<24hex>/rotate to rotate', async () => {
    const libraryId = `lib_${'0'.repeat(24)}`;
    const res = await route(new Request(`https://p.test/v1/libraries/${libraryId}/rotate`, {
      method: 'POST',
    }), baseDeps());
    // Unauthenticated -> 401, NOT 404: proves the route matched handleRotate.
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthenticated' });
  });

  it('routes GET /v1/libraries/lib_<24hex>/versions to versions', async () => {
    const libraryId = `lib_${'0'.repeat(24)}`;
    const res = await route(new Request(`https://p.test/v1/libraries/${libraryId}/versions`, {
      headers: { Authorization: 'Bearer nope' },
    }), baseDeps());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'invalid_key' });
  });

  it('404s a malformed library id path', async () => {
    const res = await route(new Request('https://p.test/v1/libraries/nope'), baseDeps());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('502s activation cleanly when LS is unreachable (with CORS)', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => { throw new Error('ls down'); }) as unknown as typeof fetch;
    const res = await route(new Request('https://proxy.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY }),
    }), d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'ls_unreachable' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('includes licenseReason in the quota body when a key is not granting pro', async () => {
    const d = baseDeps();
    d.fetcher = vi.fn(async () => new Response(
      JSON.stringify({ valid: false, license_key: { status: 'expired' }, meta: { store_id: LS_STORE_ID } }), { status: 200 },
    )) as unknown as typeof fetch;
    const res = await route(new Request('https://proxy.test/v1/quota', {
      headers: { Authorization: `Bearer ${UUID_KEY}` },
    }), d);
    const body = await res.json() as { tier: string; licenseReason?: string };
    expect(body.tier).toBe('free');
    expect(body.licenseReason).toBe('expired');
  });

  it('omits licenseReason from the quota body for an active (pro) license', async () => {
    const d = baseDeps();
    await d.licenseCache.put(`lic:${sha256(UUID_KEY)}`, JSON.stringify({ status: 'active', validatedAt: d.now() }));
    const res = await route(new Request('https://proxy.test/v1/quota', {
      headers: { Authorization: `Bearer ${UUID_KEY}` },
    }), d);
    const body = await res.json() as Record<string, unknown>;
    expect(body.tier).toBe('pro');
    expect('licenseReason' in body).toBe(false);
  });

  it('turns a non-LsUnreachable error raised during activation into a 500, not a 502', async () => {
    // callLs funnels every fetch-level failure (thrown errors, non-2xx, missing verdict
    // field) into the LsUnreachable/502 path, so a fetch throw alone can't reach the
    // `throw err` branch in handleActivate's catch. Force a *different* failure past
    // the transient check: let LS report a successful activation, then make the cache
    // write (which only runs after a definitive verdict) throw a plain Error.
    // `route`'s own catch-all (see "500s and logs a handler throw" below) now
    // turns that rethrow into a 500 instead of letting it escape as a rejection.
    const d = baseDeps();
    d.fetcher = vi.fn(async () => new Response(JSON.stringify({
      activated: true, instance: { id: 'i1' }, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID },
    }), { status: 200 })) as unknown as typeof fetch;
    d.licenseCache = {
      get: async () => null,
      put: async () => { throw new Error('boom'); },
      delete: async () => {},
    };
    const res = await route(new Request('https://proxy.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: UUID_KEY }),
    }), d);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal' });
    // The catch-all still runs `withCors`, so a caller never sees an opaque
    // network failure in place of a real (if generic) status.
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(d.log).toHaveBeenCalledWith('internal_error', { message: 'boom', stack: expect.stringContaining('Error: boom') });
  });

  it('caps the logged stack', async () => {
    const d = baseDeps();
    const deep = new Error('deep');
    deep.stack = `Error: deep\n${'    at frame (file.ts:1:1)\n'.repeat(500)}`;
    d.licenseCache = { get: async () => null, put: async () => { throw deep; }, delete: async () => {} };
    d.fetcher = vi.fn(async () => new Response(JSON.stringify({
      activated: true, instance: { id: 'i1' }, license_key: { status: 'active' }, meta: { store_id: LS_STORE_ID },
    }), { status: 200 })) as unknown as typeof fetch;
    await route(new Request('https://proxy.test/v1/license/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: UUID_KEY }),
    }), d);
    const [, fields] = (d.log as ReturnType<typeof vi.fn>).mock.calls.find(([event]) => event === 'internal_error') as [string, { stack: string }];
    expect(fields.stack.length).toBe(2000);
  });

  it('sends nosniff on every response, the preflight and errors included', async () => {
    const d = baseDeps();
    const preflight = await route(new Request('https://proxy.test/v1/prose', { method: 'OPTIONS' }), d);
    const missing = await route(new Request('https://proxy.test/nope'), d);
    const ok = await route(new Request('https://proxy.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), d);
    for (const res of [preflight, missing, ok]) expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  describe('license routes read a capped body', () => {
    it.each(['/v1/license/activate', '/v1/license/deactivate'])('%s refuses a body over 4 KB with 413', async (path) => {
      const res = await route(new Request(`https://proxy.test${path}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: UUID_KEY, instanceName: 'x'.repeat(5000) }),
      }), baseDeps());
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: 'request_too_large' });
    });

    it.each(['/v1/license/activate', '/v1/license/deactivate'])('%s answers a JSON null body as a missing key, not a 500', async (path) => {
      const res = await route(new Request(`https://proxy.test${path}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null',
      }), baseDeps());
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'missing key' });
    });

    it('still answers malformed JSON with 400 invalid json', async () => {
      const res = await route(new Request('https://proxy.test/v1/license/activate', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{ nope',
      }), baseDeps());
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid json' });
    });
  });
});

describe('CORS', () => {
  it('answers OPTIONS preflight with 204 and CORS headers', async () => {
    const res = await route(new Request('https://p.test/v1/prose', { method: 'OPTIONS' }), baseDeps());
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Figma-User');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    // The plugin stamps its build on every request; without this the browser refuses to send it.
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Plugin-Version');
  });

  it('adds CORS + exposed quota headers to normal responses', async () => {
    const res = await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), baseDeps());
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Expose-Headers')).toContain('X-Quota-Remaining');
  });

  it('adds CORS headers to error responses too', async () => {
    const res = await route(new Request('https://p.test/nope'), baseDeps());
    expect(res.status).toBe(404);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('exposes ETag and X-Published-At through CORS', async () => {
    // Any routed response carries the same CORS envelope; a 404 is enough
    // to prove the exposed-headers list includes the library pull headers.
    const res = await route(new Request('https://p.test/nope'), baseDeps());
    const exposed = res.headers.get('Access-Control-Expose-Headers');
    expect(exposed).toContain('ETag');
    expect(exposed).toContain('X-Published-At');
  });

  it('exposes X-Library-Version through CORS', async () => {
    const res = await route(new Request('https://p.test/v1/prose', { method: 'OPTIONS' }), baseDeps());
    expect(res.headers.get('Access-Control-Expose-Headers')).toContain('X-Library-Version');
  });
});

describe('usage metrics', () => {
  it('writes one point per request, the preflight and the 404 included', async () => {
    const d = baseDeps();
    await route(new Request('https://p.test/v1/prose', { method: 'OPTIONS' }), d);
    await route(new Request('https://p.test/nope'), d);
    await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), d);
    expect(d.metrics.write).toHaveBeenCalledTimes(3);
    expect(point(d, 0).blobs.slice(0, 2)).toEqual(['preflight', 'ok']);
    expect(point(d, 0).doubles[0]).toBe(204);
    expect(point(d, 1).blobs.slice(0, 2)).toEqual(['unmatched', 'not_found']);
    expect(point(d, 1).indexes).toEqual([]);
    expect(point(d, 2).blobs.slice(0, 3)).toEqual(['quota', 'ok', 'free']);
    expect(point(d, 2).indexes).toEqual([`free:${hashFigmaId('u1', 'salt')}`]);
    expect(point(d, 2).doubles[0]).toBe(200);
  });

  it('names the client from the plugin header', async () => {
    const d = baseDeps();
    await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1', 'X-Plugin-Version': '7.0.0' } }), d);
    expect(point(d).blobs[3]).toBe('plugin/7.0.0');
  });

  it('records the 500 of an uncaught throw as internal', async () => {
    const d = baseDeps();
    d.quotaFor = () => { throw new Error('boom'); };
    const res = await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), d);
    expect(res.status).toBe(500);
    expect(point(d).blobs.slice(0, 2)).toEqual(['quota', 'internal']);
    expect(point(d).doubles[0]).toBe(500);
  });

  it('answers the request unchanged when the sink throws, and logs it', async () => {
    const d = baseDeps();
    d.metrics.write = vi.fn(() => { throw new Error('dataset gone'); });
    const res = await route(new Request('https://p.test/v1/quota', { headers: { 'X-Figma-User': 'u1' } }), d);
    expect(res.status).toBe(200);
    expect((await res.json() as { tier: string }).tier).toBe('free');
    expect(d.log).toHaveBeenCalledWith('metrics_write_failed', { message: 'dataset gone' });
  });
});

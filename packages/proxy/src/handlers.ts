import {
  FOUNDATION_SYSTEM_PROMPT,
  PROSE_SYSTEM_PROMPT, PROSE_MAX_TOKENS, proseFewShot,
  LEGACY_PROSE_SYSTEM_PROMPT, LEGACY_PROSE_MAX_TOKENS, LEGACY_GROUP_MAX_TOKENS, legacyProseFewShot,
  LEGACY_FOUNDATION_SYSTEM_PROMPT,
  GROUP_MAX_TOKENS,
  DESCRIPTION_SYSTEM_PROMPT, DESCRIPTION_MAX_TOKENS,
  PLUGIN_VERSION_HEADER,
} from '@spec-layer/extractor';
import { identityFromHeaders, licenseIdentityId, callerProofs } from './identity';
import { handlePublish, handlePull, handleRotate, handleVersions, truncateUtf16 } from './libraries';
import { activateLicense, checkLicense, deactivateLicense, validateLicense, LICENSE_KEY_RE, LsUnreachable, type KVLike, type LicenseResult, type LibraryStore } from './license';
import { quotaHeaders } from './quota';
import type { CommitOptions, QuotaProfile, QuotaSnapshot, ReleaseOptions, ReserveOptions, ReserveResult, Tier } from './quota';
import type { RateLimiter } from './ratelimit';
import { readBodyCapped } from './body';
import { handleEvents } from './events';
import { factsCollector, recordRequest, type MetricsSink, type RequestFacts, type RouteName } from './metrics';

export { licenseIdentityId };
export type { QuotaProfile };

export interface QuotaClient {
  reserve(tier: Tier, cacheKey: string, opts?: ReserveOptions): Promise<ReserveResult>;
  /** Returns the snapshot too, so the success path costs one Durable Object hop. */
  commit(tier: Tier, cacheKey: string, body: string, opts?: CommitOptions): Promise<QuotaSnapshot>;
  /** Frees the reservation uncounted; `opts.head` records a head as `commit` would. */
  release(cacheKey: string, opts?: ReleaseOptions): Promise<void>;
  snapshot(tier: Tier): Promise<QuotaSnapshot>;
}

export interface HandlerDeps {
  salt: string;
  anthropicKey: string;
  fetcher: typeof fetch;
  licenseCache: KVLike;
  now(): number;
  /** One engine per identity and profile; `profile` defaults to 'ai'. */
  quotaFor(identityId: string, profile?: QuotaProfile): QuotaClient;
  log(event: string, fields: Record<string, unknown>): void;
  licenseLimiter: RateLimiter;
  requestLimiter: RateLimiter;
  /** Separate from licenseCache so a dedicated namespace stays a one-line change. */
  libraryStore: LibraryStore;
  /**
   * Facts for this request's usage data point (metrics.ts): what the handler
   * learns and route() cannot see. A later write wins. Counters, codes and
   * hashed ids only, never content.
   */
  record(facts: Partial<RequestFacts>): void;
  /** Where the plugin's usage events go (events.ts): its own dataset, beside the per-request points. */
  events: MetricsSink;
}

/** What the Worker adapter supplies: a handler's deps without the per-request
 *  recorder, which route() makes, plus where the data point goes. */
export type RouteDeps = Omit<HandlerDeps, 'record'> & { metrics: MetricsSink };

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

interface ProseRequest {
  model?: unknown;
  max_tokens?: unknown;
  system?: unknown;
  messages?: unknown;
}

interface ProseBody {
  cacheKey?: unknown;
  request?: ProseRequest;
}

/** UTF-8 bytes of the request body; the base64 image is the bulk of it. */
const MAX_PROXY_BODY_BYTES = 7_000_000;
/** A license body is a key, an instance id and a short name; 4 KB is generous. */
const MAX_LICENSE_BODY_BYTES = 4096;
/** Upstream statuses that mean "busy, retry later" rather than "broken". */
const UPSTREAM_BUSY_STATUSES = new Set([429, 503, 529]);

/**
 * A JSON body read through the byte cap: the parsed value, or the error
 * response. Every route that reads a body goes through a cap, so none holds
 * an arbitrarily large one whole.
 */
async function readJsonCapped<T>(req: Request, maxBytes: number): Promise<T | Response> {
  const read = await readBodyCapped(req, maxBytes);
  if (read.kind === 'too_large') return json(413, { error: 'request_too_large' });
  if (read.kind === 'unreadable') return json(400, { error: 'invalid body' });
  try { return JSON.parse(new TextDecoder().decode(read.bytes)) as T; } catch { return json(400, { error: 'invalid json' }); }
}
const MAX_IMAGE_BASE64_CHARS = 6_500_000;
const MAX_PROMPT_CHARS = 100_000;
const BODY_FIELDS = new Set(['cacheKey', 'request']);
const REQUEST_FIELDS = new Set(['model', 'max_tokens', 'system', 'messages']);

/** The model each proved tier writes with. The plugin never names one. */
export const MODEL_BY_TIER: Record<Tier, string> = { pro: 'claude-sonnet-5-6', free: 'claude-haiku-5-5' };
/** Both think before they answer and bill it as output; low effort keeps it small. */
export const OUTPUT_CONFIG = { effort: 'low' } as const;
/** Added to the client's `max_tokens`, which thinking counts against. A draft
 *  cut off by it is lost whole; tokens nobody uses cost nothing. */
export const THINKING_ROOM = 2_000;
/** Haiku 5.5 tends to skip the state axis in `properties`, or to list its values
 *  there, which the plugin's validator drops. Measured on 2026-12-22: 9 of 15
 *  drafts lost a row without this line in the system prompt, 4 of 30 with it. */
export const FREE_COMPONENT_NOTE = 'In "properties", write one entry for every axis under Options, one for the axis under State axis, and one for every line under Properties. Name each entry after the axis itself, such as State, never after one of its values.';

/** Below `RESERVATION_TTL_MS`: a call outliving its reservation would let a retry be charged twice. */
export const UPSTREAM_TIMEOUT_MS = 150_000;

/** Code units of a device name forwarded to Lemon Squeezy as `instance_name`. */
export const MAX_INSTANCE_NAME_LENGTH = 64;

/**
 * A `log` that stamps every line with the ray id and route, to find it beside
 * its invocation in the dashboard. Nothing from a header that could carry a
 * key is ever included.
 */
export function requestLog(req: Request, sink: (line: string) => void): HandlerDeps['log'] {
  const ray = req.headers.get('CF-Ray');
  const route = `${req.method} ${new URL(req.url).pathname}`;
  return (event, fields) => sink(JSON.stringify({ event, ray, route, ...fields }));
}

export interface ProseKeyInfo { version: number; kind: 'component' | 'groups' | 'descriptions'; tier: Tier | null }

/**
 * `prose:v9:pro:<hash>...`, `prose:v3:groups:free:<hash>...`,
 * `prose:v1:descriptions:free:<hash>...`, or the shipped v8 / groups v1 shapes
 * with no tier. Null for anything else.
 */
export function parseProseCacheKey(key: string): ProseKeyInfo | null {
  const m = /^prose:v(\d+):(groups:|descriptions:)?(?:(pro|free):)?[^:]/.exec(key);
  if (!m) return null;
  const version = Number(m[1]);
  const kind = m[2] === 'groups:' ? 'groups' : m[2] === 'descriptions:' ? 'descriptions' : 'component';
  const tier = (m[3] as Tier | undefined) ?? null;
  // The v2 groups key never shipped; refusing it keeps its cache entries from
  // ever answering a v3 request.
  if (kind === 'groups' && version === 2) return null;
  // No client ever sent a descriptions key without a tier.
  if (kind === 'descriptions' && tier === null) return null;
  const legacy = (kind === 'component' && version <= 8) || (kind === 'groups' && version <= 1);
  if (legacy && tier !== null) return null;
  if (!legacy && tier === null) return null;
  return { version, kind, tier };
}

/** The client's request plus what only the server decides. A legacy request
 *  names its own model and keeps it: 5.1.0 reads the first content block, where
 *  a newer model puts its thinking. */
export function upstreamRequest(request: Record<string, unknown>, tier: Tier, legacy: boolean): Record<string, unknown> {
  if (legacy) return request;
  const noted = tier === 'free' && request.system === PROSE_SYSTEM_PROMPT;
  return {
    ...request, model: MODEL_BY_TIER[tier], output_config: OUTPUT_CONFIG,
    max_tokens: (request.max_tokens as number) + THINKING_ROOM,
    ...(noted ? { system: `${PROSE_SYSTEM_PROMPT}\n\n${FREE_COMPONENT_NOTE}` } : {}),
  };
}

/** Why an Anthropic answer ended: `end_turn` is a whole one. A cut-off or
 *  declined one is a 200 as well. */
function stopReason(text: string): string {
  try {
    const reason = (JSON.parse(text) as { stop_reason?: unknown } | null)?.stop_reason;
    return typeof reason === 'string' ? reason : 'none';
  } catch { return 'unreadable'; }
}

function hasOnlyFields(value: Record<string, unknown>, fields: Set<string>): boolean {
  return Object.keys(value).every((key) => fields.has(key));
}

function componentPrompt(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content) || content.length !== 2) return null;
  const [image, text] = content;
  if (!image || typeof image !== 'object' || Array.isArray(image)) return null;
  if (!text || typeof text !== 'object' || Array.isArray(text)) return null;

  const imageBlock = image as Record<string, unknown>;
  const textBlock = text as Record<string, unknown>;
  if (!hasOnlyFields(imageBlock, new Set(['type', 'source']))) return null;
  if (!hasOnlyFields(textBlock, new Set(['type', 'text']))) return null;
  if (imageBlock.type !== 'image' || textBlock.type !== 'text' || typeof textBlock.text !== 'string') {
    return null;
  }

  const source = imageBlock.source;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const sourceRecord = source as Record<string, unknown>;
  if (!hasOnlyFields(sourceRecord, new Set(['type', 'media_type', 'data']))) return null;
  if (
    sourceRecord.type !== 'base64' ||
    !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(String(sourceRecord.media_type)) ||
    typeof sourceRecord.data !== 'string' ||
    sourceRecord.data.length === 0 ||
    sourceRecord.data.length > MAX_IMAGE_BASE64_CHARS
  ) {
    return null;
  }
  return textBlock.text;
}

/**
 * The proxy must not be usable as a generic Anthropic relay. Exported so a
 * client is tested against the real rules, the cacheKey prefix included.
 */
export function validateProseBody(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'invalid body';
  const record = body as Record<string, unknown>;
  if (!hasOnlyFields(record, BODY_FIELDS)) return 'unexpected body field';
  const typed = body as ProseBody;
  if (typeof typed.cacheKey !== 'string') return 'bad cacheKey';
  const info = parseProseCacheKey(typed.cacheKey);
  if (!info) return 'bad cacheKey';
  const r = typed.request;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'missing request';
  if (!hasOnlyFields(r as Record<string, unknown>, REQUEST_FIELDS)) return 'unexpected request field';
  const legacy = info.tier === null;
  if (legacy) {
    if (r.model !== 'claude-haiku-4-5') return 'model not allowed';
  } else if ('model' in (r as Record<string, unknown>)) {
    return 'model not allowed';
  }
  if (!Number.isInteger(r.max_tokens) || (r.max_tokens as number) <= 0) return 'invalid max_tokens';
  if (!Array.isArray(r.messages)) return 'missing messages';

  if (info.kind === 'descriptions') {
    if (r.system !== DESCRIPTION_SYSTEM_PROMPT) return 'system not allowed';
    if (r.max_tokens !== DESCRIPTION_MAX_TOKENS) return 'max_tokens not allowed';
    if (r.messages.length !== 1) return 'invalid messages';
    const message = r.messages[0] as Record<string, unknown> | null;
    if (
      !message || typeof message !== 'object' || Array.isArray(message) ||
      !hasOnlyFields(message, new Set(['role', 'content'])) ||
      message.role !== 'user' || typeof message.content !== 'string' ||
      message.content.length > MAX_PROMPT_CHARS ||
      !message.content.startsWith('Items to describe:\n') ||
      !message.content.includes('\nReturn JSON: ')
    ) return 'invalid messages';
    return null;
  }

  if (info.kind === 'groups') {
    // The foundation prompt versions separately (GROUP_PROMPT_VERSION). A 5.1.0
    // client still sends the shipped bytes under a groups v1 key, so the legacy
    // branch compares against frozen copies, or its builds lose AI descriptions.
    if (r.system !== (legacy ? LEGACY_FOUNDATION_SYSTEM_PROMPT : FOUNDATION_SYSTEM_PROMPT)) return 'system not allowed';
    if (r.max_tokens !== (legacy ? LEGACY_GROUP_MAX_TOKENS : GROUP_MAX_TOKENS)) return 'max_tokens not allowed';
    if (r.messages.length !== 1) return 'invalid messages';
    const message = r.messages[0] as Record<string, unknown> | null;
    if (
      !message || typeof message !== 'object' || Array.isArray(message) ||
      !hasOnlyFields(message, new Set(['role', 'content'])) ||
      message.role !== 'user' || typeof message.content !== 'string' ||
      message.content.length > MAX_PROMPT_CHARS ||
      !message.content.startsWith('Collection: ') ||
      // Not `:\n`: a collection with no groups writes `Groups to describe: none`
      // on one line, and a build can be nothing but such collections.
      !message.content.includes('\nGroups to describe:') ||
      !message.content.includes('\nReturn JSON: ')
    ) return 'invalid messages';
    return null;
  }

  if (r.system !== (legacy ? LEGACY_PROSE_SYSTEM_PROMPT : PROSE_SYSTEM_PROMPT)) return 'system not allowed';
  if (r.max_tokens !== (legacy ? LEGACY_PROSE_MAX_TOKENS : PROSE_MAX_TOKENS)) return 'max_tokens not allowed';
  if (r.messages.length !== 3) return 'invalid messages';
  const [expectedUser, expectedAssistant] = legacy ? legacyProseFewShot() : proseFewShot();
  const [user, assistant, final] = r.messages as Array<Record<string, unknown> | null>;
  if (
    !user || !assistant || !final ||
    !hasOnlyFields(user, new Set(['role', 'content'])) ||
    !hasOnlyFields(assistant, new Set(['role', 'content'])) ||
    !hasOnlyFields(final, new Set(['role', 'content'])) ||
    user.role !== expectedUser.role ||
    !sameContent(user.content, expectedUser.content) ||
    assistant.role !== expectedAssistant.role ||
    !sameContent(assistant.content, expectedAssistant.content) ||
    final.role !== 'user'
  ) return 'invalid messages';
  const prompt = componentPrompt(final.content);
  if (
    !prompt || prompt.length > MAX_PROMPT_CHARS ||
    !prompt.startsWith('Component: ') ||
    !prompt.includes('\nReturn ONLY a JSON object with these keys: ')
  ) return 'invalid messages';
  return null;
}

/**
 * Byte-for-byte equality with the shipped content. JSON.stringify is stable
 * for the extractor's literal shapes, and this also pins the one allowed
 * `cache_control` to its position.
 */
function sameContent(actual: unknown, expected: unknown): boolean {
  return JSON.stringify(actual) === JSON.stringify(expected);
}

export async function handleProse(req: Request, deps: HandlerDeps): Promise<Response> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await deps.requestLimiter.allow(`prose:${ip}`, deps.now()))) {
    return json(429, { error: 'rate_limited' });
  }
  const identity = identityFromHeaders(req.headers, deps.salt);
  if (!identity) return json(401, { error: 'unauthenticated' });

  const parsed = await readJsonCapped<ProseBody>(req, MAX_PROXY_BODY_BYTES);
  if (parsed instanceof Response) return parsed;
  const body = parsed;
  const invalid = validateProseBody(body);
  if (invalid) return json(400, { error: invalid });
  const cacheKey = body.cacheKey as string;

  // Recorded before the license check, so a refused request still says which
  // contract asked.
  const keyInfo = parseProseCacheKey(cacheKey)!; // validated above
  deps.record({ kind: keyInfo.kind, detail: `v${keyInfo.version}` });

  let tier: Tier = 'free';
  let identityId: string;
  if (identity.kind === 'license') {
    identityId = licenseIdentityId(identity.key);
    deps.record({ identity: identityId });
    const lic = await checkLicense(identity.key, identity.instanceId, { fetcher: deps.fetcher, cache: deps.licenseCache, now: deps.now });
    if (lic.tier !== 'pro') return json(401, { error: 'license_not_active', reason: lic.reason });
    tier = 'pro';
  } else {
    identityId = `free:${identity.id}`;
  }
  deps.record({ identity: identityId, tier });

  // The answer is cached under the key's tier. A key disagreeing with the proof
  // would serve a Pro user a Haiku draft (or the reverse), so refuse it before
  // reserving any quota.
  if (keyInfo.tier !== null && keyInfo.tier !== tier) return json(400, { error: 'tier mismatch' });

  const quota = deps.quotaFor(identityId);
  const reserved = await quota.reserve(tier, cacheKey);

  switch (reserved.kind) {
    case 'cached': {
      const s = await quota.snapshot(tier);
      return new Response(reserved.body, { status: 200, headers: { 'content-type': 'application/json', ...quotaHeaders(s) } });
    }
    case 'pending':
      return json(409, { error: 'generation_pending' });
    case 'exhausted':
      return json(402, { error: 'quota_exhausted', resetsAt: reserved.resetsAt });
    case 'rate_limited':
      return json(429, { error: 'rate_limited', retryAfterMs: reserved.retryAfterMs });
    case 'proceed':
      break;
    default:
      // Fail closed: an unknown variant must never reach the upstream call.
      return json(500, { error: 'internal' });
  }
  if (reserved.kind === 'proceed' && reserved.flagged) {
    deps.log('fair_use_flag', { identityId, tier }); // counters only, never content
  }

  let upstream: Response;
  try {
    upstream = await deps.fetcher('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': deps.anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(upstreamRequest(body.request as Record<string, unknown>, tier, keyInfo.tier === null)),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    await quota.release(cacheKey);
    if (err instanceof Error && err.name === 'TimeoutError') {
      deps.log('upstream_timeout', { timeoutMs: UPSTREAM_TIMEOUT_MS });
      return json(502, { error: 'upstream_timeout' });
    }
    return json(502, { error: 'upstream_unreachable' });
  }

  if (!upstream.ok) {
    await quota.release(cacheKey);
    deps.log('upstream_error', { status: upstream.status, requestId: upstream.headers.get('request-id') });
    if (UPSTREAM_BUSY_STATUSES.has(upstream.status)) {
      // Overloaded or rate limited upstream: say "back off" rather than
      // "broken", and pass on how long to wait when Anthropic says.
      const retryAfter = upstream.headers.get('retry-after');
      const headers: Record<string, string> = retryAfter && /^\d{1,6}$/.test(retryAfter.trim()) ? { 'Retry-After': retryAfter.trim() } : {};
      return json(503, { error: 'upstream_busy', status: upstream.status }, headers);
    }
    return json(502, { error: 'upstream_error', status: upstream.status });
  }

  // The timeout also aborts a body still streaming. Any other read error is
  // route()'s 500, uncounted, after freeing the reservation so a retry runs
  // instead of answering 409 until it expires.
  let text: string;
  try {
    text = await upstream.text();
  } catch (err) {
    await quota.release(cacheKey);
    if (err instanceof Error && err.name === 'TimeoutError') {
      deps.log('upstream_timeout', { timeoutMs: UPSTREAM_TIMEOUT_MS });
      return json(502, { error: 'upstream_timeout' });
    }
    throw err;
  }
  // Anthropic has answered: one billed generation, whatever the commit does.
  deps.record({ count: 1 });
  // Only a whole answer is worth replaying. The client cannot use any other, so
  // its retry has to reach the model, not the same failure for 24 hours.
  const reason = stopReason(text);
  const whole = reason === 'end_turn';
  if (!whole) deps.log('upstream_incomplete', { tier, stopReason: reason });
  // Anthropic has answered and billed, so a failed commit must not turn the
  // answer into a 500 and leave the reservation answering 409 for its whole
  // lifetime. The answer goes back uncounted and without quota headers (the
  // plugin keeps its last meter), the reservation is freed, and the failure
  // is logged for the review queue.
  let s: QuotaSnapshot;
  try {
    s = await quota.commit(tier, cacheKey, text, whole ? {} : { replay: false });
  } catch (err) {
    deps.log('quota_commit_failed', { tier, message: err instanceof Error ? err.message : String(err) });
    try {
      await quota.release(cacheKey);
    } catch (releaseErr) {
      deps.log('quota_release_failed', { message: releaseErr instanceof Error ? releaseErr.message : String(releaseErr) });
    }
    return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return new Response(text, { status: 200, headers: { 'content-type': 'application/json', ...quotaHeaders(s) } });
}

export async function handleQuota(req: Request, deps: HandlerDeps): Promise<Response> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await deps.requestLimiter.allow(`quota:${ip}`, deps.now()))) {
    return json(429, { error: 'rate_limited' });
  }
  const identity = identityFromHeaders(req.headers, deps.salt);
  if (!identity) return json(401, { error: 'unauthenticated' });
  let tier: Tier = 'free';
  let identityId: string;
  let licResult: LicenseResult | null = null;
  if (identity.kind === 'license') {
    licResult = await checkLicense(identity.key, identity.instanceId, { fetcher: deps.fetcher, cache: deps.licenseCache, now: deps.now });
    tier = licResult.tier === 'pro' ? 'pro' : 'free';
    identityId = licenseIdentityId(identity.key);
  } else {
    identityId = `free:${identity.id}`;
  }
  deps.record({ identity: identityId, tier });
  const proofs = callerProofs(req.headers, deps.salt);
  const figmaId = proofs.figmaHash ? `free:${proofs.figmaHash}` : null;
  // Must match `tierIdentity` in libraries.ts, or this meter reports a
  // different bucket than a publish spends from.
  const publishIdentity = tier === 'pro' ? identityId : (figmaId ?? identityId);
  const publish = await deps.quotaFor(publishIdentity, 'publish').snapshot(tier);
  const s = await deps.quotaFor(identityId).snapshot(tier);
  if (identity.kind === 'license' && tier === 'free') {
    // licResult is non-null here; the guard only satisfies TS control flow.
    return json(200, { ...s, publish, licenseReason: licResult && licResult.tier === 'free' ? licResult.reason : undefined });
  }
  return json(200, { ...s, publish });
}

export async function handleActivate(req: Request, deps: HandlerDeps): Promise<Response> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await deps.licenseLimiter.allow(ip, deps.now()))) {
    return json(429, { error: 'rate_limited' });
  }
  const parsed = await readJsonCapped<{ key?: unknown; instanceName?: unknown; instanceId?: unknown } | null>(req, MAX_LICENSE_BODY_BYTES);
  if (parsed instanceof Response) return parsed;
  const body = parsed ?? {};
  if (typeof body.key !== 'string' || !body.key) return json(400, { error: 'missing key' });
  if (!LICENSE_KEY_RE.test(body.key)) {
    deps.record({ kind: 'invalid' });
    return json(200, { valid: false, status: 'invalid' });
  }
  deps.record({ identity: licenseIdentityId(body.key) });
  const licenseDeps = { fetcher: deps.fetcher, cache: deps.licenseCache, now: deps.now };
  try {
    // A known device validates its instance; activate would consume another slot.
    if (typeof body.instanceId === 'string' && body.instanceId) {
      const v = await validateLicense(body.key, body.instanceId, licenseDeps);
      deps.record({ kind: v.status, detail: 'validate' });
      return json(200, { valid: v.valid, status: v.status, instanceId: body.instanceId });
    }
    const requested = typeof body.instanceName === 'string' ? truncateUtf16(body.instanceName.trim(), MAX_INSTANCE_NAME_LENGTH) : '';
    const out = await activateLicense(body.key, requested || 'Figma plugin', licenseDeps);
    deps.record({ kind: out.status, detail: 'activate' });
    return json(200, out);
  } catch (err) {
    if (err instanceof LsUnreachable) return json(502, { error: 'ls_unreachable' });
    throw err;
  }
}

export async function handleDeactivate(req: Request, deps: HandlerDeps): Promise<Response> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await deps.licenseLimiter.allow(ip, deps.now()))) return json(429, { error: 'rate_limited' });
  const parsed = await readJsonCapped<{ key?: unknown; instanceId?: unknown } | null>(req, MAX_LICENSE_BODY_BYTES);
  if (parsed instanceof Response) return parsed;
  const body = parsed ?? {};
  if (typeof body.key !== 'string' || !LICENSE_KEY_RE.test(body.key)) return json(400, { error: 'missing key' });
  if (typeof body.instanceId !== 'string' || !body.instanceId) return json(400, { error: 'missing instanceId' });
  deps.record({ identity: licenseIdentityId(body.key) });
  try {
    const out = await deactivateLicense(body.key, body.instanceId, { fetcher: deps.fetcher, cache: deps.licenseCache, now: deps.now });
    deps.record({ kind: out.deactivated ? 'deactivated' : 'kept' });
    return json(200, out);
  } catch (err) {
    if (err instanceof LsUnreachable) return json(502, { error: 'ls_unreachable' });
    throw err;
  }
}

const CORS_HEADERS: Record<string, string> = {
  // Figma plugin iframes send Origin: null; with header auth and no cookies,
  // '*' is safe.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': `Authorization, Content-Type, X-Figma-User, X-Pull-Key, If-None-Match, ${PLUGIN_VERSION_HEADER}`,
  // Without this the plugin iframe cannot read the quota headers.
  'Access-Control-Expose-Headers':
    'X-Tier, X-Quota-Used, X-Quota-Limit, X-Quota-Remaining, X-Quota-Resets-At, ETag, X-Published-At, X-Library-Version',
  'Access-Control-Max-Age': '86400',
};

/** Sent on every response, the preflight included. Every body here is JSON. */
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
};

/** Enough of a stack to find the throw, never enough to flood the log line. */
const MAX_LOGGED_STACK_CHARS = 2000;

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

type Handler = (req: Request, deps: HandlerDeps) => Promise<Response>;

/** The handler for a request and the name its data point carries. One table,
 *  so a point can never name a route the router did not take. */
function matchRoute(req: Request): { name: RouteName; handle: Handler } {
  const { pathname } = new URL(req.url);
  if (req.method === 'POST' && pathname === '/v1/prose') return { name: 'prose', handle: handleProse };
  if (req.method === 'GET' && pathname === '/v1/quota') return { name: 'quota', handle: handleQuota };
  if (req.method === 'POST' && pathname === '/v1/license/activate') return { name: 'activate', handle: handleActivate };
  if (req.method === 'POST' && pathname === '/v1/license/deactivate') return { name: 'deactivate', handle: handleDeactivate };
  if (req.method === 'POST' && pathname === '/v1/libraries') return { name: 'publish', handle: handlePublish };
  const pull = /^\/v1\/libraries\/(lib_[0-9a-f]{24})$/.exec(pathname);
  if (req.method === 'GET' && pull) return { name: 'pull', handle: (r, d) => handlePull(r, d, pull[1]) };
  const rotate = /^\/v1\/libraries\/(lib_[0-9a-f]{24})\/rotate$/.exec(pathname);
  if (req.method === 'POST' && rotate) return { name: 'rotate', handle: (r, d) => handleRotate(r, d, rotate[1]) };
  const versions = /^\/v1\/libraries\/(lib_[0-9a-f]{24})\/versions$/.exec(pathname);
  if (req.method === 'GET' && versions) return { name: 'versions', handle: (r, d) => handleVersions(r, d, versions[1]) };
  if (req.method === 'POST' && pathname === '/v1/events') return { name: 'events', handle: handleEvents };
  return { name: 'unmatched', handle: async () => json(404, { error: 'not_found' }) };
}

export async function route(req: Request, deps: RouteDeps): Promise<Response> {
  const started = deps.now();
  const facts = factsCollector();
  let name: RouteName;
  let res: Response;
  if (req.method === 'OPTIONS') {
    name = 'preflight';
    res = new Response(null, { status: 204, headers: { ...CORS_HEADERS, ...SECURITY_HEADERS } });
  } else {
    const match = matchRoute(req);
    name = match.name;
    try {
      res = withCors(await match.handle(req, { ...deps, record: facts.record }));
    } catch (err) {
      // An uncaught throw must still carry CORS headers, or the plugin sees an
      // opaque network failure instead of a real status.
      // The response stays generic; the log carries the stack for triage.
      deps.log('internal_error', {
        message: err instanceof Error ? err.message : String(err),
        ...(err instanceof Error && err.stack ? { stack: err.stack.slice(0, MAX_LOGGED_STACK_CHARS) } : {}),
      });
      res = withCors(json(500, { error: 'internal' }));
    }
  }
  // Once the answer is final, so the point carries its status and outcome. A
  // metrics failure is logged inside and never changes the answer.
  await recordRequest(deps.metrics, deps.log, {
    headers: req.headers, res, route: name, facts: facts.snapshot(), durationMs: deps.now() - started,
  });
  return res;
}

# @spec-layer/proxy

The license + AI proxy for the Spec Layer Figma plugin. A Cloudflare Worker
that sits between the plugin and the Anthropic API: it
validates Lemon Squeezy licenses, enforces free/pro quotas server-side, and
holds the Anthropic key so the plugin never sees it.

## API

Auth on every endpoint: `Authorization: Bearer <license-key>` (Pro, or a
lapsed key proving ownership) and/or `X-Figma-User: <figma-user-id>` (free;
stored only as a salted SHA-256 hash). AI writing meters against the license
when a bearer is present. Library endpoints read both headers: the tier comes
from the license when it is active, and a library is owned by any identity the
caller proves. The plugin also sends `X-Plugin-Version: <build>` on every
request, and the CLI a `spec-layer/<version>` user agent; both are optional
and only name the client in the usage metrics below.

### `POST /v1/prose`

Body: `{ "cacheKey": "prose:v9:<tier>:<hash>...", "request": <shipped prose request> }`

The proxy accepts only the three request contracts built by the extractor:
component prose (`prose:v9:`), Foundation group descriptions
(`prose:v3:groups:<tier>:`) and one-sentence descriptions for blank fields
(`prose:v1:descriptions:<tier>:`, one request per batch of up to 60 items).
Each carries the exact system prompt the extractor ships, the fixed output
limit and a bounded generated prompt. The component contract alone also
carries the shipped few-shot messages, one `cache_control` breakpoint on the
exemplar answer, and supported base64 image blocks; the group and
description contracts are one user message with no image. The request names
no model: the proxy assigns
`claude-sonnet-5-6` to a proved Pro license and `claude-haiku-5-5` to a Figma
identity, both with `output_config.effort: low` and 2,000 more `max_tokens`
than the client asked for, because thinking counts against that limit. The free
component request also gets one more line in its system prompt
(`FREE_COMPONENT_NOTE`), because Haiku 5.5 otherwise tends to leave the state
axis out of `properties`. It rejects a body that names a model. The cache key names the tier the client believes it has (`pro` or `free`); a key
whose tier disagrees with the proof is rejected with `400 tier mismatch` before
any quota is reserved, so a Haiku draft is never replayed to a Pro user.

The 5.1.0 plugin's contract (`prose:v8:` and `prose:v1:groups:` keys naming
`claude-haiku-4-5`, the v8 prompt bytes) stays accepted after the 6.0.0
release, because installed 5.1.0 plugins keep sending it until their users
update. It keeps Haiku 4.5 too: 5.1.0 reads the first content block, where a
newer model puts its thinking. Remove that branch only once 5.1.0 traffic has stopped.

Caller-defined Anthropic options, remote image URLs, extra fields, and bodies
above 7 MB are rejected. The `cacheKey` doubles as the idempotency key: a retry
replays the stored response without a second upstream call or quota decrement.
Only a whole answer (`stop_reason: end_turn`) is stored. One that was cut off or
declined is returned and counted, logged as `upstream_incomplete` with its stop
reason, and a retry asks the model again.

Success: the Anthropic response JSON plus headers `X-Tier`,
`X-Quota-Used`, `X-Quota-Limit` (`unlimited` for pro), `X-Quota-Remaining`,
`X-Quota-Resets-At`.

Errors: `400` bad request/allowlist, `400 {"error":"tier mismatch"}`, `401`
unauthenticated or license not active,
`402 {"error":"quota_exhausted","resetsAt":…}`,
`409 {"error":"generation_pending"}` (another window is generating the same
component), `413 {"error":"request_too_large"}` (body over 7 MB),
`429 {"error":"rate_limited"}`, with `retryAfterMs` when the per-identity
limit refused it, `502 {"error":"upstream_error","status":…}` upstream
failure (quota not decremented), `503 {"error":"upstream_busy","status":…}`
when Anthropic answers 429, 503 or 529, with Anthropic's `Retry-After` passed
on when it is a number of seconds (quota not decremented),
`502 {"error":"upstream_timeout"}` when Anthropic does not answer within
150 s (quota not decremented). If Anthropic has answered and only the quota
commit fails, the answer is still returned, `200` without the `X-Quota-*`
headers, uncounted, and the reservation is released; `quota_commit_failed`
is logged.

Every response, the preflight included, carries
`X-Content-Type-Options: nosniff`.

### `GET /v1/quota`

→ `{ tier, used, limit, remaining, resetsAt, publish: { tier, used, limit, remaining, resetsAt } }`.
The top-level fields are the AI writing allowance; `publish` is the library
publish allowance, metered under the license identity on Pro and the Figma
identity otherwise.

### `POST /v1/license/activate`

Body: `{ "key": "...", "instanceName": "Figma plugin" }` →
`{ valid, status, instanceId? }` (proxies Lemon Squeezy's public activate
endpoint and caches the status). `instanceName` is trimmed and cut to 64
characters before it is forwarded. Both license routes refuse a body over
4 KB with `413 {"error":"request_too_large"}`.

### `POST /v1/license/deactivate`

Body: `{ "key": "...", "instanceId": "..." }` → `{ deactivated: boolean }`
(proxies Lemon Squeezy's deactivate endpoint and frees the device slot the
plugin's Remove key action releases). 400 on a missing key or instanceId,
429 under the license rate limit, 502 when Lemon Squeezy is unreachable.

### `POST /v1/libraries`

Body: `{ "libraryId"?: "lib_...", "bundle": <library bundle> }`. The bundle
must carry `schema: "spec-layer-library-bundle"`, a string `version`, and a
`components` array; the proxy validates that shape and nothing else. It never
derives, re-validates, or re-projects v5 output. The bundle's `fileName` is
recorded in the library's meta cut to 256 characters; the bundle itself is
stored as sent.

The body also accepts `dryRun: true`, `bump: "major" | "minor" | "patch"`,
`note` (up to 500 characters), and `initialVersion` (a `major.minor.patch`
semver, first publish only). Every one is optional and a plugin build that
sends none of them keeps working.

**Versions.** Every changed publish assigns a semantic version. The proxy
loads the stored bundle, runs `libraryDiff` from the extractor over Figma
facts only (component properties, variant axes and options, states, anatomy
parts, token bindings, layout and effect values, collections, modes, tokens
and their per-mode values, styles), and derives the minimum bump: a removal
or rename of a structural entity is `major`, an addition is `minor`,
everything else is `patch`. A Figma slot's constraints are bumped by
direction: narrowing what may go in the slot (only preferred turned on, a
raised minimum, a lowered or new maximum, a preferred component removed while
only preferred is on) is `major`, widening is `minor`, and its default
content and display settings are `patch`. A bundle whose content hash moved without any
property change (a description edit) is a `patch`. The client may raise the
bump and never lower it; a `bump` below the minimum answers
`400 {"error":"bump_below_minimum","minimumBump":…,"proposedVersion":…}` with
no write. A first versioned publish is `1.0.0`, or `initialVersion` when it is
a valid semver (`400 {"error":"invalid_initial_version"}` otherwise), with
`bump: "initial"`. A library published before versioning gets its first
version on its next changed publish. The response carries `version`, `bump`,
and `minimumBump`, plus the header `X-Library-Version`.

**Dry run.** `dryRun: true` authenticates and authorises exactly like a
publish, then answers `200` with
`{ currentVersion, unchanged, minimumBump, proposedVersion, counts, changes, changesTruncated }`
and writes nothing, spends no quota, and takes no publish reservation. When
the content hash matches the stored one, `unchanged` is true and the bump
fields are null. The client's dry-run result is never trusted: the publish
recomputes the diff. For a library with no version yet, a dry run validates
and proposes `initialVersion` exactly as the publish would.

Omitting `libraryId` creates a library (201) and returns
`{ libraryId, pullKey, publishedAt }`. That response is the only copy of the
pull key the server ever hands back; only its SHA-256 is stored. A new library
is owned by the license identity on Pro and by the Figma identity on free.

Passing an owned `libraryId` overwrites the bundle in place (200) and returns
`{ libraryId, publishedAt }`. Ownership passes when any identity in the
request owns the library, so a library created on a free plan stays writable
after upgrading, and a library created on Pro stays writable after the license
lapses as long as the key is still sent. A library owned by a Figma identity
must also carry its current pull key as `X-Pull-Key`: the Figma user id is not
a secret, so on its own it proves nothing about a particular library, and
without the key the answer is `403 {"error":"not_owner"}`.

The same Figma-identity-plus-pull-key pair also recovers a Pro-created
library once the license key that made it is gone (removed in Settings, or a
device that never had it): every `LibraryMeta` records the Figma identity
present at creation as `figmaOwnerHash`, alongside `licenseId` rather than
instead of it, and `ownedMeta` accepts either proof. The license key is
otherwise a Pro library's *only* proof of ownership, and it lives in
per-device storage with no server-side recovery once it's gone; the Figma
identity carries no extra privilege on its own, so this costs nothing beyond
what a free-plan library already accepts. A library published before this
field existed gets it backfilled the next time its real owner publishes with
a Figma identity present, so no migration was needed.

Limits per tier: free 1 library and 10 changed publishes per UTC month; Pro 10
libraries and no fixed publish cap (`fair_use_flag` at the soft threshold).
A publish is counted only when its KV write commits. "Changed" is decided on a
content identity (`libraryBundleContentHash`), which ignores each artifact's
export id and timestamp, so a rebuild of unchanged sources matches even though
its bytes differ; `bundleHash`, the sha256 of the stored bytes, is kept only
for the pull `ETag`. Republishing content equal to the stored one returns
`200 { libraryId, publishedAt, unchanged: true, version }` (plus
`X-Library-Version` when the library has one) with no write and no count.
The quota engine's 24-hour response cache still protects retries of a changed
publish, keyed by the stored publish time and the new content hash, so every
committed write starts a new key and a revert inside that window is a fresh
reservation rather than a replay.
Successful publishes, the `unchanged` reply, and the quota refusals (402, 409, 429) carry `X-Tier` and the `X-Quota-*` headers for the publish allowance; other errors do not.

Errors: `400` invalid JSON or bundle shape, `400
{"error":"unsupported bundle version","version":"2.0.0"}`, `400` for an
`invalid libraryId`, `invalid_note`, `invalid_bump`, or
`invalid_initial_version`, `401` no identity, a lapsed key with no Figma
identity, or a license check that could not reach Lemon Squeezy, `402
{"error":"quota_exhausted","resetsAt":…}`, `403 {"error":"not_owner"}`,
`403 {"error":"library_limit","limit":1,"owned":…,"existing":{"libraryId":…,"fileName":…}}`
on free (`fileName` may be null, and `existing` is null when the library the
count refers to has not reached the KV listing yet; Pro gets `limit: 10` and
no `existing`), `404` unknown `libraryId`, `409 {"error":"publish_pending"}`
(this same publish is still writing, another changed publish to the library
holds its lock, or the identity's other creates still in flight fill the
library limit, which is not reported as `library_limit` because they may yet
fail), `413
{"error":"bundle_too_large","size":…,"limit":5000000}` (`size` is the declared
`Content-Length` when there is one, else the byte count at which the streamed read
was cut, which is over the limit and at most the body's length), `429` rate limited.

### `GET /v1/libraries/:libraryId`

Pull key required: `Authorization: Bearer sl_...`. Returns the stored bundle
verbatim with `ETag: "<bundleHash>"` and `X-Published-At`. An `If-None-Match`
naming the current hash, alone, in a list, or as a weak tag, gets a bare
`304`, which is how `spec-layer status` decides whether a local pull is
behind, and every answer carries `Cache-Control: private, no-store`, so
nothing between the CLI and the Worker keeps a copy of a keyed pull. The
response also carries `X-Library-Version` when the library has one; a
library published before versioning omits it.

Errors: `401 {"error":"invalid_key"}` (malformed key or digest mismatch),
`404 {"error":"not_found"}`, `429`.

### `POST /v1/libraries/:libraryId/rotate`

The caller must own the library; there is no tier check. A free-plan owner
sends the current key as `X-Pull-Key` beside the Figma header. Returns
`{ pullKey }`. The previous key stops working once the KV write propagates,
up to about a minute. Errors: `401`,
`403 {"error":"not_owner"}`, `404`, `429`.

### `GET /v1/libraries/:libraryId/versions`

Pull key required, as for pull. Returns the version log
`{ "v": 1, "records": [ … ] }`, newest first. Each record carries `version`,
`publishedAt`, `bump` (`major`, `minor`, `patch`, or `initial`),
`minimumBump`, `note`, `contentHash`, `bundleHash`, `extractorVersion`,
`pluginVersion`, `counts`, `changes`, and `changesTruncated`. `changes` is
capped at 64 KB of JSON per record, cut after the last change that fits in
sorted order; `counts` always reflects the full diff. `ETag` is the sha256 of
the log bytes and a matching `If-None-Match` gets a bare `304`, with the same
list and weak-tag handling and the same `Cache-Control`. A library that
predates versioning answers an empty log. Errors: `401`, `404`, `429`.

### `POST /v1/events`

Body: `{ "install": "inst_<32 hex>", "tier": "free" | "pro", "events": [ … ] }`,
up to 50 events, 16 KB. No identity header: the one requirement is a valid
`X-Plugin-Version`, since only a stamped plugin build with the usage data
switch on sends events, and a request without it is refused with
`400 {"error":"client_required"}` before the body is read. Each event is a
name from the catalogue in `packages/extractor/src/usageEvents.ts`, shared
with the plugin, plus `kind`, `outcome` and `detail` tokens from closed
vocabularies and `count`, `count2`, `bytes` and `duration_ms` numbers. The
envelope is validated whole and refused with the reason (`bad install`,
`bad tier`, `missing events`, `too many events`, `unexpected body field`);
inside it an event outside the catalogue, a string that is not a token or a
number that is not a count is dropped and counted, never stored. Each
accepted event is one data point in the `EVENTS` dataset (see "Usage
events" below). Answers `202 { accepted, dropped }`, which the plugin never
reads. Errors: `400`, `413 {"error":"request_too_large"}`,
`429 {"error":"rate_limited"}` from the 60/min per-IP request budget.

## Quota rules

- Free: 20 generations per UTC calendar month. Only uncached, successful
  generations count.
- Pro: no fixed monthly quota for normal individual use; flagged for fair-use
  review at ≥1,000/month (`fair_use_flag` log).
- Publishing: free 10 changed publishes per UTC calendar month, one library; Pro 10 libraries, no fixed cap, flagged at the same
  soft threshold. Every create counts; an update whose content identity equals
  the stored one is a no-op that does not count, where "content identity"
  ignores each artifact's export id and timestamp; a changed update counts
  once, with the 24-hour response cache protecting retries of that same
  transition. Counted in a separate Durable Object per identity
  (`publish:<identity>`). Pull is not metered. A `dryRun` publish never
  reserves or counts.
- Quota engine rate limit: 10 uncached reservations/min per identity and
  profile (AI writing and publishing count separately), both tiers.
- Request edge limiter: 60 requests/min per connecting IP and route family
  (prose, quota, publish dry run, pull), and 20/min for the license routes,
  publish and rotate. Each is two layers (`src/ratelimit.ts`): the isolate's
  own sliding window, then the Workers Rate Limiting binding
  (`REQUEST_RATE_LIMITER`, `LICENSE_RATE_LIMITER` in `wrangler.toml`), whose
  counters every isolate in a Cloudflare location shares. The binding is
  per location and eventually consistent, so it is not a global exact count;
  if it errors, the isolate's window alone decides and `rate_limiter_error`
  is logged.
- License status cached 24h; 5-day grace on Lemon Squeezy outages. A Lemon
  Squeezy call that has not finished in 10 s counts as an outage, so a hang
  reaches the grace window instead of holding the request open. A cache entry
  that does not parse is a miss and is overwritten.

Atomicity: one Durable Object per identity and profile (`QuotaDO`; the bare
identity for AI writing, `publish:<identity>` for publishing) serializes that
profile's quota ops. Apart from published libraries in KV (see the accepted
risks), the only server-side content storage is the 24h idempotency response
cache inside the DO, one storage key per committed response (`resp:<cacheKey>`)
beside a small `engine` counter record, with the newest 500 responses retained
per identity; prompts and prose are never logged. An `engine` value written
before this split is migrated to that layout the first time it is read.

## Usage metrics

Every request writes one data point to Workers Analytics Engine
(`src/metrics.ts`, the `METRICS` binding, dataset `spec_layer_requests_v1`;
staging writes to `spec_layer_requests_v1_staging`). A point is counters,
codes and the hashed identity the logs already carry, never content: no
prompt, prose, bundle, name, description, key or Figma user id reaches it.
Handlers record what only they know through `deps.record`; `route` writes
the point once the answer is final, and a failed write is logged as
`metrics_write_failed` and never changes the answer. Analytics Engine keeps
points for three months and samples under load, so a count is
`SUM(_sample_interval)`, not `COUNT()`.

Columns are positional. The layout is fixed in `dataPoint`; a column that
changes meaning takes a new dataset name, never a reinterpretation of the
rows already written.

| Column | Value |
|---|---|
| `index1` | The hashed quota identity the request proved, `lic:<sha256 of the key>` or `free:<salted sha256 of the Figma id>`, the same string the log lines carry; absent when the request proved none (a pull, a preflight, a 404) |
| `blob1` | Route: `prose`, `quota`, `activate`, `deactivate`, `publish`, `pull`, `rotate`, `versions`, `preflight`, `unmatched` |
| `blob2` | Outcome: `ok` under 400, else the answer's `error` code (`quota_exhausted`, `not_found`, ...), else `http_<status>` |
| `blob3` | The tier the request proved: `pro`, `free`, or empty |
| `blob4` | Client: `plugin/<version>` from `X-Plugin-Version`, `cli/<version>` from the CLI's user agent, or empty |
| `blob5` | Route detail: the prose contract kind (`component`, `groups`, `descriptions`); the publish outcome (`created`, `updated`, `unchanged`, `replayed`, `dry_run`); the license verdict (`active`, `expired`, `invalid`, ...) |
| `blob6` | Route detail: the prose contract version (`v9`, or `v8` from a 5.1.0 plugin); the publish bump (`initial`, `major`, `minor`, `patch`), or a dry run's minimum; `activate` or `validate` on the license route |
| `blob7` | The library id a library route addressed, else empty |
| `double1` | HTTP status |
| `double2` | Duration in milliseconds, from the first line of `route` to the answer |
| `double3` | Bytes: the body a publish or prose request carried, the bundle a pull served, else the request's `Content-Length` |
| `double4` | Count: billed generations on `prose` (1 when Anthropic answered), components in the bundle on `publish` |

Query it through the SQL API: a POST of the query text to
`https://api.cloudflare.com/client/v4/accounts/<account_id>/analytics_engine/sql`
with a bearer API token holding Account Analytics Read (the account id is in
`wrangler.toml`). `SHOW TABLES` lists the datasets that exist so far; a
request such as this one answers the weekly picture:

```sql
SELECT blob1 AS route, blob2 AS outcome, blob4 AS client, SUM(_sample_interval) AS requests
FROM spec_layer_requests_v1
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY route, outcome, client
ORDER BY requests DESC
```

`COUNT(DISTINCT index1)` with `index1 != ''` counts identities, not people.
Plugin builds up to 7.0.0 check the plan once before the saved license key
is read, so each open by a Pro user also writes `free:` rows; use the report
below for people. A legacy 5.1.0 prose request carries `blob6 = 'v8'`, which is how
"has 5.1.0 traffic stopped" is answered before its branch is removed.

The week's questions are one command: `npm run report:analytics`
(`scripts/analytics-report.mjs`) reads the token from
`CLOUDFLARE_ANALYTICS_TOKEN` in the environment, never from a file, and
prints two parts. **People** covers the whole three months: people by week,
new and returning, how far they get (opened, used AI, published, had a
library pulled, hit a limit, used a Pro key), on how many days each was
seen, and whether a Pro key was activated soon after a limit. It counts a
Pro user once, leaves out an identity that never checked its plan (a live
check of the proxy, not a plugin), and leaves out the identities listed in
`docs/analytics/exclude.txt`, a local file git ignores, one per line, for
the maintainer's own accounts. A Pro key, once used, makes its holder Pro in
every week. **Everything** is a table per question over the last few days,
with nobody left out: requests by route and outcome, AI generations per tier, builds on the wire, the
legacy v8 count, publishes, pulls, license verdicts, latency, and once the
events dataset exists, installs, events, copy sizes, Library check
durations, where the error toast fires and the switch changes. `--days 30`
widens the window, `--staging` reads the staging datasets, `--json` gives
the rows. A dataset that nothing has written to yet is reported as such.

`--save` also merges the weekly totals into `docs/analytics/history.json`,
local too, so they outlive the three months Analytics Engine keeps. It holds
counts and never an identity or an install id. A finished week stays as first
saved, because its new and returning split needs the weeks before it;
`--resave` rewrites every week still fully retained, for when the exclude
list changed. Running it once in any three months loses nothing. The exclude
list does not reach the saved event counts: an install id is never linked to
an identity.

### Usage events

What happens inside the plugin without a request of its own (a doc built
without AI, a Copy for AI, a Library check, the error toast) arrives as
events on `POST /v1/events` and is written, one data point per event, to
the `EVENTS` binding (`src/events.ts`, dataset `spec_layer_events_v1`;
staging writes to `spec_layer_events_v1_staging`). The plugin sends them
only while its Settings switch, "Send anonymous usage data", is on; it is
on by default and the manifest's network reasoning says so. The catalogue
of events and their vocabularies is `packages/extractor/src/usageEvents.ts`,
the one definition both sides use, and its validator is the whole contract:
nothing outside it is stored. No event names a node, component, file, token,
collection, person or URL, and no event carries prose or a description.

The index is the plugin's install id: `inst_` and 32 random hex digits,
minted by the plugin when the switch is on and no id is stored, kept in
Figma's per-user client storage, and deleted when the switch goes off, so
turning it on again starts under a new id. It is never derived from a Figma
user id or a license key, and nothing links it to the hashed identity the
request dataset carries.

| Column | Value |
|---|---|
| `index1` | The install id |
| `blob1` | Event: `plugin_opened`, `screen_opened`, `limit_reached`, `doc_build`, `foundation_build`, `copy_for_ai`, `snapshot_download`, `library_check`, `library_update`, `annotate`, `description_draft`, `description_save`, `setting_changed`, `external_link`, `unexpected_error` |
| `blob2` | Client: `plugin/<version>` from `X-Plugin-Version` |
| `blob3` | Kind, the event's own category: `create`, `update` or `rebuild` on `doc_build`; `component`, `foundation`, `setup_command` or `agent_setup` on `copy_for_ai`; the setting on `setting_changed`; `ui` or `main` on `unexpected_error`; the scope on `annotate`; `one` or `all` on `library_update`; the screen on `screen_opened` (`component`, `foundations`, `library`, `writing`, `settings`, `license`, or the Library's `publish` and `history` panes), never the one a launch lands on; `ai`, `library` or `publish`, the plan limit the proxy refused at, on `limit_reached` |
| `blob4` | Outcome: `ok`, `failed`, `manual` (the copy dialog showed the text), `canceled`, `incomplete`, `unreachable`, or the proxy error code an AI call failed with |
| `blob5` | Detail: `ai` or `no_ai` on builds; the format (`md`, `yaml`, `dtcg`, `text`) on copies and downloads; the new value on `setting_changed`; the message type the main thread failed on for `unexpected_error`; `first` or `repeat` on `plugin_opened`, `first` meaning no install id was stored yet, and empty from a build older than the detail |
| `blob6` | The plan the plugin last saw, `free`, `pro`, or empty |
| `double1` | Count: sections drawn, docs created, components in a snapshot, docs checked, docs updated, drafts landed, descriptions written |
| `double2` | Second count: placeholders, docs replaced, docs with an update offered, docs asked, fields asked, descriptions refused |
| `double3` | Bytes: the copied text, the snapshot zip |
| `double4` | Duration in milliseconds: a Library check from the scan to its last row |

The same SQL API answers for this dataset. Installs active in a week, and
what they did:

```sql
SELECT blob1 AS event, blob3 AS kind, blob4 AS outcome, blob5 AS detail,
       SUM(_sample_interval) AS events, COUNT(DISTINCT index1) AS installs
FROM spec_layer_events_v1
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY event, kind, outcome, detail
ORDER BY events DESC
```

`blob1 = 'copy_for_ai' AND blob5 = 'dtcg'` with
`quantileWeighted(0.9)(double3, _sample_interval)` answers how large the
DTCG clipboard really is, and
`blob1 = 'unexpected_error'` grouped by `blob3, blob5` says where the
"Something went wrong" toast fires, two questions the manual pass left open.

## Accepted risks and operational notes

- **License identities are hashed.** License-cache keys, quota Durable Object
  names, and log lines all carry `sha256(key)`, never the raw license key.
- **Usage metrics keep the hashed identity for three months.** Each data
  point's index is the same digest the log lines carry (a license key's
  `sha256`, or the salted `sha256` of a Figma user id), retained by Analytics
  Engine for three months, longer than Workers Logs keep a line. Nothing in a
  point reverses to a key or a Figma id, and no content is recorded; see
  "Usage metrics".
- **Usage events are unauthenticated and keep a random install id for three
  months.** `POST /v1/events` asks for a plugin version header and nothing
  else, so anyone can post catalogued events under an id of their own and
  skew a count; the 60/min per-IP budget bounds it, and the catalogue bounds
  what a row can say. The install id is random, is stored only in the
  plugin's per-user client storage, is deleted when the switch goes off, and
  is never joined to a Figma id or a license key; see "Usage events".
- **A license key counts only when Spec Layer's own store sold it.** Lemon
  Squeezy's License API needs no seller credential and answers for any
  store's key, so every validate and activate answer is checked against
  `LS_STORE_ID` in `src/license.ts`. Another store's key reads `invalid`. An
  answer that says yes and names no store is treated as an outage, not as a
  refusal. A Pro verdict cached before the check shipped lasts out its 24
  hours. Moving Pro to another store means changing that constant first.
- **Device instances are validated per request.** Every call checks the
  `key:instanceId` bearer against Lemon Squeezy; deactivating a device in the
  LS dashboard frees its slot, visible here within the 24h cache TTL.
- **Transient Lemon Squeezy errors are never cached as verdicts.** A 429, a
  5xx, or a response with no verdict body is treated as unknown rather than
  `invalid`, so an LS outage doesn't lock out active subscribers. A 5-day
  grace window honors the last known-good status while LS is down.
- **License verdicts expire after 30 days.** KV verdict-cache entries are
  bounded by TTL, not retained indefinitely.
- **License endpoints are format-gated and rate-limited in-isolate.**
  Non-UUID keys are rejected before they reach Lemon Squeezy, and a per-IP
  limiter caps requests at 20/min. A production Cloudflare rate limiting rule,
  `Protect license endpoints`, is also active: per connecting IP it blocks for
  10 seconds after more than 5 requests in 10 seconds match
  `starts_with(http.request.uri.path, "/v1/license/")`. Reverify this zone-level
  rule after any Cloudflare account or zone migration.
- **Prose, quota and library endpoints are rate-limited per location, not
  globally.** The Rate Limiting binding shares counts across isolates in one
  Cloudflare location; a caller spread across locations gets each location's
  allowance. Only the license routes also sit behind a zone WAF rule. A WAF
  rate rule on `/v1/prose` and `/v1/libraries` would add a global per-IP
  ceiling; it is a zone setting, not something this repository can deploy.
- **Free identities are client-asserted.** `X-Figma-User` isn't
  authenticated; rotating it re-mints a free identity with a fresh monthly
  allowance, bounded per request by the fixed prompt and `max_tokens` checks, with
the model assigned by the proxy for the tier (Haiku on free).
- **Salt rotation resets free identities.** Changing `FIGMA_ID_SALT` renames
  every free identity's Durable Object: every user's quotas reset to a
  full month. Rotate only with that intent.
- **Published libraries live in the license-cache namespace, permanently.**
  `lib:<id>:bundle`, `lib:<id>:meta`, `lib:<id>:key`, `lib:<id>:versions`,
  `lib:<id>:bundle:<version>`, and `libowner:<licenseId>:<id>` are written
  with no `expirationTtl` into the KV namespace bound as `LICENSE_CACHE`.
  Recreating or clearing that namespace to "reset the cache" destroys every
  published library, and the pull keys cannot be recovered: only their
  SHA-256 digests were ever stored. Every affected user has to republish and
  redistribute a new setup command.
- **Version writes are not atomic; writers from one identity are
  serialized.** A changed publish holds a per-library lock in the
  publisher's identity object until its KV writes commit, and its
  reservation carries the library head it read: the older of the meta's
  `publishedAt` and the time of the version log's newest record, because KV
  caches each key separately and a fresh meta can sit beside a stale log.
  That object records the head each commit writes and compares it inside
  the reservation, so a second changed publish that read the library before
  another commit (while it was diffing, or from a KV read that had not
  caught up) answers 409 publish_pending instead of assigning the same
  version and dropping the other record from the log. The diff baseline, the
  current bundle, is a third read that is not checked. A stale one never
  forks the version, but it can make the minimum bump wrong and it writes a
  wrong change count and change list into that version's log record, which
  `versions` then serves. A publish takes its
  `publishedAt` after those reads and at least one millisecond past both
  times it read, so a head never moves backwards, even from a Worker whose
  clock is behind the one that wrote the last publish. A create records its
  head too. A recorded head is held for `HEAD_TTL_MS` (ten minutes) and then
  forgotten, and a library this object has neither created nor committed
  since then has no head to check against. A publish
  still writes the current bundle, the per-version bundle, the version log,
  then the meta, in that order. A stop
  between the log and the meta leaves a log record the meta does not carry;
  publish reads the current version from the log, so the next publish
  continues from the right number and rewrites the meta. Until then `pull`
  and `X-Library-Version` report the meta's older version.
- **The publish lock and the library count are per identity, and they
  expire.** The lock and the create slot live in the publisher's own quota
  object, so two different identities racing on one library at the same
  second (a Pro key on one device and the Figma-id-plus-pull-key proof on
  another) are not serialized against each other; the same person on two
  devices with the same key is. Both last as long as the reservation
  (`RESERVATION_TTL_MS`, three minutes). A create that dies between
  reservation and commit keeps its slot that long, so the identity's next
  create answers `409 publish_pending` until it lapses. A publish whose
  writes outlast it loses the lock and the slot while still writing, so a
  second writer can proceed in that window; its create is still counted
  once it commits; if its head reaches the object out of order, later
  publishes of that library from this identity can answer 409 until the head
  expires. A publish that throws after its meta write (a failed prune, or a
  Durable Object commit that fails) releases its reservation uncounted, and
  that release records the head it wrote, so a publish that still reads the
  older meta is refused as if the commit had landed. When the release fails
  too, nothing records the head: the lock stays held until it expires, which
  outlasts the KV cache of about a minute, and the write is not counted. For a
  create, the library exists but the object never counted it, so a quick
  retry before the listing catches up can create a second library past the
  ceiling. The count only goes up: there is no delete route, and a library
  removed from KV by hand still counts in its creator's object.
  What stays eventually consistent is the KV owner index: it names
  `existing`, and it is the only count for libraries created under another
  of the caller's identities, or before this counter existed.
- **The diff runs inside the Worker.** Measured at 195 ms on a synthetic
  4.2 MB bundle of 300 components with 120 bindings each and 2000 tokens,
  above the 50 ms the design hoped for and far below the paid plan's 30 s
  CPU limit per invocation. A publish is a rare request, so the diff stays
  in the request path; a Durable Object would not lower the CPU cost, only
  move it.
- **Per-version bundles are kept for the newest ten versions.** The eleventh
  publish deletes the oldest per-version bundle, and only that one: a publish
  only ever pushes one record onto the log, so at most one bundle ever falls
  out of the retained window per publish. The log keeps the full change list
  for the newest 50 versions and only the counts, note, and dates for older
  ones, so it stays small; per-version bundles are kept for the newest ten.
  The prune looks at exactly one version per publish, the one that just left
  the window, so a publish never fans out into an unbounded number of
  deletes. The cost is that a delete that fails is not retried: that
  version's bundle stays in KV until the next time something deletes it by
  hand. `lib:<id>:bundle:<version>` keys older than the newest ten are
  therefore safe to remove at any time.
- **KV writes are eventually consistent.** A publish immediately followed by
  a pull from another region can serve the previous bundle for up to about a
  minute. Republish tests should allow for that before treating a stale
  `status` result as a bug.
- **Cancellations propagate within 24h.** A refunded/cancelled subscription
  keeps Pro access until its cache entry (24h TTL) expires — a deliberate
  trade-off for staying available during Lemon Squeezy outages.
- **A bare-key bearer only checks subscription status, not the seat count.**
  `Authorization: Bearer <key>` with no `:instanceId` suffix validates that
  the key's subscription is active, but skips the per-device instance check,
  so a key used this way grants Pro without occupying a device slot. This is
  intentional backward compat for older plugin builds; the current plugin
  always sends `key:instanceId`. Lemon Squeezy still enforces the
  subscription's overall activation limit, so a bare key can't be shared
  past that ceiling. Bare-key bearers can be sunset once no legacy builds
  remain in the wild.
- **Free publishing budgets are per client-supplied identity.** The Figma user
  id is hashed with a server salt, but it is not a secret and nothing
  authenticates it. Each self-asserted identity therefore gets its own budget
  of 1 library and 10 publishes a month (the first publish counts), over up to 5 MB of KV that never
  expires. The ceiling is settled in the identity's publish Durable Object,
  so two concurrent creates from one identity cannot both pass; the KV owner
  index only names what exists. A client that lies about `X-Figma-User` can shop for fresh buckets,
  and a lapsed Pro owner can do the same for its own library, because
  ownership passes on the key while the counter follows the Figma identity.
  What a lied-about header cannot do is write to someone else's library: a
  free-owned library's update and rotate also need its current pull key.
  The per-IP limiter is the only ceiling on that. A per-IP monthly publish
  ceiling is deferred and tracked in CLAUDE.md's open list. Pro libraries are
  owned by the license hash and are as protected as before.
- **Deploy order.** The proxy ships before any plugin build that sends both
  headers. A bearer-only client keeps working: it proves the license identity
  that owns every library published so far.
- **A deploy across the RPC switch can fail requests already in flight.**
  The quota Durable Object has been called over RPC since #86 (deployed
  2026-09-24) and has no `fetch` handler; builds before it called it with
  `fetch`. During that deploy, until every isolate still running the older
  build had finished, its calls to an upgraded object threw and answered 500,
  and a rollback past #86 opens the same window again. Most of those are one failed
  request that a retry fixes, but two are worse. A prose request that
  reserved before the switch can fail at its commit after Anthropic has
  already answered; the answer is still returned, uncounted and not cached,
  and the reservation is released, so the call is billed but not lost (this
  holds for any failed commit, not only this window). A publish can land its KV writes and then fail both its commit
  and its release, so the write is not counted and the library's lock is held
  for its full three minutes. Rolling forward is the remedy: a rollback opens
  the same window in the other direction, because the previous build's object
  has no RPC methods, and it adds the cached-replay breakage described next.
- **Rolling back past the quota storage split breaks cached replays for up
  to 24 hours; prefer rolling forward.** Once a quota Durable Object has been
  read by this build, its `engine` record keeps only `{ at }` for each
  committed response and the body sits under `resp:<cacheKey>`. An older
  build reads the body from `engine`, finds none, and answers a retry of any
  key committed in the last 24 hours with a cached result that has no body:
  prose returns an empty 200 the plugin cannot parse, and a publish replay
  fails with a 500. Monthly counters and reservations are read the same by
  both builds and survive a rollback. A build older than the flat monthly
  quota also reads a first-sight boost window, whose fields this build drops,
  so a rollback that far gives every identity this build has written a new
  30-day window of 20. The `resp:*` keys an older
  build leaves behind are never read by it and are harmless, though a key
  whose index entry that build drops is never deleted afterwards. The breakage
  ends on its own as those entries age past 24 hours, so a fix should roll
  forward rather than back.
- **Every publish request first spends one token of the 60/min per-IP request
  budget before its body is read, so malformed or oversized bodies are
  throttled.** A real publish then spends the 20/min publish budget and a dry
  run a second request token. The body is read in chunks and dropped at the
  first byte over the cap, header or no header, so the cap bounds what one
  request can make the Worker hold in memory.

## Bindings & secrets

| Name | Kind | Purpose |
|---|---|---|
| `LICENSE_CACHE` | KV namespace | Two unrelated datasets. License status cache keyed by a SHA-256 digest (30-day TTL), **and** durable library storage under `lib:` / `libowner:` keys with no expiry (see ARCHITECTURE.md for the record layout). Despite the name, this namespace is not disposable. |
| `QUOTA` | Durable Object → `QuotaDO` | Per-identity quota state |
| `METRICS` | Analytics Engine dataset | One data point per request (`src/metrics.ts`), queried with SQL, kept three months. Staging writes to its own dataset. |
| `EVENTS` | Analytics Engine dataset | One data point per plugin usage event (`src/events.ts`), its own dataset beside `METRICS`, kept three months. Staging writes to its own dataset. |
| `ANTHROPIC_API_KEY` | secret | Upstream auth |
| `FIGMA_ID_SALT` | secret | Salted hashing of Figma user IDs. Rotating it resets all free-tier quotas — don't rotate casually. |

## Deploy

Deploys run from `.github/workflows/deploy-proxy.yml`, not from a laptop.
Every change merged to `main` that touches `packages/proxy/`,
`packages/extractor/` or the lockfile:

1. runs the full `check:ci` gate on that commit;
2. deploys to **staging** (`spec-layer-proxy-staging` at
   `staging-api.spec-layer.com`, its own KV namespace, Durable Object
   storage and secrets) and runs `scripts/smoke-proxy.mjs` against it, four
   probes that call no upstream and write nothing;
3. waits for approval in the GitHub `production` environment, then runs
   `wrangler deploy` and the same smoke test against `api.spec-layer.com`.

The `METRICS` and `EVENTS` bindings need Analytics Engine enabled once on the account,
in the dashboard under Workers & Pages, Analytics Engine
(`https://dash.cloudflare.com/<account_id>/workers/analytics-engine`).
Until it is, `wrangler deploy` of either environment fails with Cloudflare
error 10089, "You need to enable Analytics Engine", and the SQL API answers
every query, `SELECT 1` included, with HTTP 403 "Authorization error", even
for a token that holds Account Analytics Read. The dry run in
`npm run check` never reaches the account, so this shows up only in the
staging deploy. Once enabled, a dataset is created the first time a Worker
writes to it: `spec_layer_requests_v1` exists once production has answered
one request, and the staging dataset once the smoke test's four probes
have run. `spec_layer_events_v1` exists once a plugin build with the usage
data switch on has sent its first batch; the smoke test's events probe is
refused before any point is written, so staging's events dataset appears
only when a plugin is pointed at staging. Reading needs an API token with
Account Analytics Read, kept out of this repository; see "Usage metrics"
for the query.

A run by hand can pick `rollout: upload-only`, which uploads the production
version with `wrangler versions upload` and routes no traffic to it, so a
risky change (an RPC signature change, see the Durable Object note above) can
be split gradually with `wrangler versions deploy <new>@10% <old>@90%` or in
the dashboard. A version upload cannot apply a Durable Object migration; a
change that adds one ships with `rollout: full`. A dispatch from a branch
stops after staging.

One-time setup, outside the repository:

```bash
cd packages/proxy
# Production (done once already):
npx wrangler kv namespace create LICENSE_CACHE                 # id into the top-level kv_namespaces
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put FIGMA_ID_SALT                          # long random string
# Staging:
npx wrangler kv namespace create LICENSE_CACHE --env staging   # id into [env.staging] kv_namespaces
npx wrangler secret put ANTHROPIC_API_KEY --env staging        # a separate, low-limit Anthropic workspace key
npx wrangler secret put FIGMA_ID_SALT --env staging            # different from production's
```

In GitHub, the `staging` and `production` environments each hold a
`CLOUDFLARE_API_TOKEN` secret scoped to this account (Workers Scripts edit,
Workers KV edit, Workers Routes edit on `spec-layer.com`), and `production`
has a required reviewer. The workflow refuses to deploy staging if
`[env.staging]` loses its KV id.

**Emergency path.** If CI is unavailable and production is broken,
`npx wrangler deploy --config wrangler.toml` from a clean checkout of `main`
after `npm run check` still works. Say so in the pull request or commit that
follows, because the deploy record otherwise lives only in the Cloudflare
dashboard.

Ops: set a spend alert on the Anthropic workspace; `fair_use_flag` and
`upstream_error` log events are the abuse/outage review queue. Workers
observability is on with every invocation sampled, so each event is readable
in the dashboard beside its request. Every log line carries the request's
`ray` and `route`, and an `upstream_error` carries Anthropic's `requestId`
for their support.

## Smoke test

`node scripts/smoke-proxy.mjs https://api.spec-layer.com` runs the four
probes the deploy workflow gates on (CORS preflight, an unknown path, a
pull of an unknown library, which reads KV, and a usage events post with no
plugin version, which is refused before the body is read). By hand, the
quota route also proves the Durable Object answers:

```bash
curl -s -D - https://api.spec-layer.com/v1/quota -H 'X-Figma-User: smoke-test-1'
# HTTP/2 200 with access-control-allow-origin: *, then a JSON body with
# "tier":"free", "limit":20 and a "publish" object. This route sends no
# X-Tier or X-Quota-* headers; the numbers are in the body. "remaining" depends
# on how often the smoke identity was used this month. A 5xx is the failure to
# act on, and rolling forward is preferred to rolling back (see the accepted
# risks).

# The workers.dev origin is off (`workers_dev = false`): this must not answer 200.
curl -s -o /dev/null -w '%{http_code}\n' https://spec-layer-proxy.<account>.workers.dev/v1/quota -H 'X-Figma-User: smoke-test-1'

# Exercise POST /v1/prose through the plugin or the contract tests. Hand-written
# generic Anthropic requests are intentionally rejected.
```

## Development

```bash
npx vitest run packages/proxy      # from the repo root
npm run typecheck
npm run check:proxy-dry-run        # bundle and validate without uploading
```

All business logic is in pure, dependency-injected modules
(`src/quota.ts`, `src/quotaStore.ts`, `src/license.ts`, `src/handlers.ts`,
`src/libraries.ts`) tested without miniflare; `src/index.ts` is the thin
Cloudflare adapter, and its `QuotaDO` is four RPC methods over `QuotaStore`
that nothing but the wrangler dry run and `tsc` exercise.

# CLAUDE.md

Orientation for agents working in this repository. Read this first, then the
document it points you at for the area you are touching.

## What this is

Spec Layer is a **Figma plugin** that turns components, variables, and styles
into design-system documentation: connected canvas Sections, and context on the
clipboard for an AI coding agent ("Copy for AI"). A component copies as a
readable Markdown page by default or, when Settings is set to YAML, a compact
YAML brief; a Foundation copies as a DTCG resolver document (JSON). A Pro user can
publish a library and a developer pulls it into a repository with
the `spec-layer` CLI. It ships as a published Community plugin with a free tier
and a $7.99/mo Pro tier.

Extraction, rendering, drift detection, and Copy for AI are **deterministic**.
Only optional AI prose uses a model. That split is the product's core claim, so
do not blur it.

There is no web app. The 1.x Markdown specification and its format package
were deleted in 2026 and are not coming back; Markdown exists today only as a
projection of the Component Context v5 artifact (`v5/markdown.ts`), beside
YAML and DTCG, and never as a contract of its own. The plugin, the extractor,
the proxy, the CLI, the shared brand package, and the site at
`spec-layer.com` are the whole product boundary.

## Layout

```text
packages/plugin/       Figma serializer, canvas renderers, iframe UI (vanilla DOM)
packages/extractor/    pure extraction, v5 context export, YAML, hashes, prompts
packages/proxy/        Cloudflare Worker: Anthropic credential, quotas, licensing, usage metrics
packages/cli/          spec-layer CLI: setup, init, pull, status, list, show, tools, skill; delivery plus pure platform projections, no extraction
packages/brand/        @spec-layer/brand: shared tokens, identity assets, contrast gate
```

npm workspaces cover `packages/*`, which is now the whole tree. Node >= 22,
TypeScript, Vitest, esbuild. No framework.

The marketing site (`apps/website`), the prose tree (`docs/`), the archived
vault (`project-docs/`), and the capture library (`screenshots/`) were removed
from this repository in September 2026 and are maintained privately. This is
the open-source repository: it carries the shipping code, its tests, and the
published JSON Schemas, and nothing that is not meant to be public. Do not
re-add those trees here, and do not write a new pointer to a file this
repository does not contain. Source comments still cite the design documents a
rule came from; those are provenance for the maintainers, left as they were
written, and are not an invitation to add more.

## Commands

```bash
npm run check                        # full local gate
npm test                             # vitest run
npm run typecheck
npm run lint
npm run build:plugin                 # runs the brand build first, so a contrast failure stops it
npm run build:cli
npm run check:site-live              # live spec-layer.com schemas against the committed files
```

`npm run check` is lint, typecheck, NUL scan, secret scan, tests, plugin build, CLI build,
CLI bundle smoke test, sandbox scan, proxy deploy dry run.

CI (`.github/workflows/ci.yml`) runs `npm run check:ci`, which adds coverage
thresholds and a full dependency audit. Its job id is `verify`, a required
status check on `main`; do not rename it. The same workflow runs
`dependency-review`, `workflow-lint` (actionlint, zizmor) and
`cli-portability` (Linux, Windows and macOS on Node 22 and 24). Those are
required too, except the two macOS `cli-portability` checks: advisory since
2026-12-22, because GitHub cancels them when it has no macOS runner free.
Confirm a macOS pass by hand before a CLI release. CodeQL, Scorecard and the
weekly live-schema check are deliberately advisory, not merge gates. Releases and proxy deploys run only from their workflows
(`release-cli.yml`, `release-plugin.yml`, `deploy-proxy.yml`); see "How
releases happen" in `CONTRIBUTING.md`. Every action is pinned to a commit
SHA. Never verify CI or a gate through a pipe that swallows the exit
code; read the status directly.

## Where current truth lives

These all live in this repository:

| Question | Document |
|---|---|
| How the system fits together | `ARCHITECTURE.md` |
| What shipped, in detail | `CHANGELOG.md` |
| Foundation Context v5 contract | `packages/extractor/src/v5/schema/foundation-5.2.0.json` |
| Component Context v5 contract | `packages/extractor/src/v5/schema/component-5.4.0.json` |
| Manual Figma test matrix and release gate | `packages/plugin/TESTING.md` |
| Shared brand and UI design system | `packages/brand/README.md` |
| Proxy behaviour and accepted risks | `packages/proxy/README.md` |

The schemas above are the enforceable v5 contract. The prose that explains
them, along with the plugin knowledge map, the review evidence, the executed
plans, and the voice and copy guides, is in the private repository. When you
need a rule from one of those and it is not here, ask rather than
reconstructing it from memory.

## Invariants

These are load-bearing. Breaking one is a correctness bug, not a style choice.

**Never fabricate.** No invented value, unit, mode, id, publication state, or
completeness claim. Unknown is `null`, absent, or a stated diagnostic. This
applies to extraction output, exported artifacts, and UI copy alike.

**The extractor is Figma-free.** `packages/extractor` must not touch Figma
globals. `packages/plugin/src/serialize.ts` and `serializeFoundation.ts` are the
audit boundary that turns live Figma data into plain JSON.

**The main thread has no browser globals.** Figma's plugin sandbox lacks them,
but Node tests pass anyway, so the failure only shows up in Figma.
`packages/plugin/tsconfig.main.json` compiles the main thread with no DOM
types, so `npm run typecheck` rejects a browser global before the build, and
`npm run check:sandbox` scans `dist/main.js` as the last word. Trust those,
not the test suite. `packages/extractor/tsconfig.src.json` likewise compiles
the extractor's source with no DOM, Node or Figma types.

**Three hashes answer three questions.** `specContentHash` (component canvas
drift), `foundationContentHash` (Foundation canvas drift), `semanticContentHash`
(exported v5 artifact identity). Keep them separate. Do not let v5 identity
fields leak into a canvas hash, or every existing document falsely reports an
update. A fourth, bundle-level hash sits outside those three:
`libraryBundleContentHash` (`packages/extractor/src/libraryBundleHash.ts`)
answers "did this publish change what developers pull", by hashing the bundle
with each artifact's per-export envelope (`export.id`, `export.generated_at`)
removed. It never feeds a canvas hash or an artifact identity, and the proxy
keeps the raw byte hash separately for the pull `ETag`.

**Rendered implies hashed, and hashed implies rendered.** A foundation unit's
hash covers exactly what its frame draws, in both directions. AI-written group
descriptions are the one deliberate exception, covered by `selfHash` instead.

**The diff input is the hash input.** A Library row's change list is computed
from the baseline the drift hash was taken over, so a list can never disagree
with its badge. `diffKeyed` in `packages/extractor/src/diff.ts` is the
shared core, and the piece a future `spec-layer diff` reuses.

**`EXTRACTOR_VERSION` is a rebuild request.** Bump it only when extraction
output can change for unchanged source. A spurious bump asks every user to
regenerate every document. 6.0.0 shipped `'3'` (#66, 97bfed1) and 7.0.0
ships `'4'` for the Figma slots change (#117), so every document built by
6.0.0 reads Rebuild needed once. 7.1.0 keeps `'4'`. The next extraction
change needs `'5'`.

**Do not use `localeCompare` under `src/v5`.** Use `compareCodeUnits` from
`v5/diagnostics.ts`. Locale ordering makes hashes machine-dependent.
`packages/extractor/src/hash.ts` has sorted by code unit since #66, the same
commit that moved `EXTRACTOR_VERSION` to `'3'`.

**The published schema URL must serve the committed bytes.**
`packages/extractor/src/v5/schema/*.json` is the only copy of the schemas now,
and `spec-layer.com/schemas/**` must serve exactly those bytes before a
release. `npm run check:site-live` checks the live site against them. The site
is deployed from the private repository, so a schema change here is not live
until that side is redeployed; the check is what proves it.

**Keep the AI profile downstream.** `v5/aiContext.ts` projects a validated
artifact for prompt size. It never participates in a hash and never justifies
weakening the canonical schema. It now feeds only the Foundation dependency
slice a Component Context v5 copy embeds.

**DTCG is a projection.** `v5/dtcg.ts` reads a validated artifact and never
feeds a hash. What the format cannot express is omitted and written to the
report. Never a plausible default, never a fake reference.

**Markdown is a projection.** `v5/markdown.ts` reads a validated artifact and
never feeds a hash. It drops the per-row machine fields the YAML carries
(`source_id`, `collection_id`, `issue_counts`) and keeps the same `spec_layer`
and `source` envelope, so a page can still be matched to the artifact it came
from. It marks prose a person wrote on the canvas as authored, leaves model
prose unmarked, and never invents a value. Nothing
parses it back, and it has no version of its own.

**Shared brand values are generated, never copied.** `packages/brand/src` is
the one source for shared color, type, shape, and motion. Consumers call
`buildBrand()` and import the generated CSS; the plugin owns its own layout and
density in its adapter. The contrast gate runs inside `npm run build:plugin`, so
a failing pair stops the build. Customer-generated documentation keeps its own
themes and must never pick up the product palette.

**NUL bytes.** Some separator idioms emit raw `0x00` that lint, tests, and
`git diff` all hide. `npm run check:nul` reads every git-tracked file with a
text extension, plus the extensionless files named in `EXTENSIONLESS_TEXT` in
`scripts/check-nul-bytes.mjs` (the hook, `CODEOWNERS`, `.editorconfig`, `.gitattributes`, `.gitignore`, `.nvmrc`,
`LICENSE`), so `.github/` and the root configs are covered. This has bitten
the repo three times, every time in a plan document; those now live privately
and are scanned there.

**No em dashes in plugin UI copy.** Ever. Sentence case, second person, no hype
words, honest about limits, and never a claim the extractor cannot back. The
full voice guide is in the private repository.

**Fixtures must be synthetic or explicitly publishable.** No customer files, no
private Figma URLs, no proprietary component exports, no credentials. A real
design-system artifact needs explicit approval covering ids, names,
descriptions, and diagnostics before it can be committed.

**Usage metrics carry no content.** The proxy writes one data point per
request to Analytics Engine (`packages/proxy/src/metrics.ts`): route,
outcome, tier, client build, status, duration, byte and item counts, and the
hashed identity the log lines already carry. The plugin's own usage events
(`packages/plugin/src/ui/usage.ts`, `POST /v1/events`,
`packages/proxy/src/events.ts`) are the same kind of row under a random
install id, and only while the Settings switch is on. Never a prompt, prose,
bundle, name, description, key, URL or Figma user id, never anything that
changes an answer, and never a column reinterpreted: a changed meaning is a
new dataset name. Every event is in the catalogue
`packages/extractor/src/usageEvents.ts`, shared by plugin and proxy; a new
event or vocabulary value is added there first, with its column meanings,
and the proxy drops anything outside it. `track` never throws, nothing on a
build path awaits a send, and an unstamped build sends nothing.

## Where things stand (2026-12-23)

On `main` at `0979e2c` (#157): the full gate passes and `npm audit` reports
no vulnerabilities. Suite size lives in the test output, not here.

Released: plugin 7.0.0 (tag `v7.0.0` on b57901f, GitHub Release published
2026-10-14, `EXTRACTOR_VERSION` `'4'`), the first cut by
`release-plugin.yml`, and `spec-layer@0.13.0` as npm `latest` (2026-10-12)
through `release-cli.yml`, with provenance. No manual Figma pass is recorded
for 7.0.0, and whether the Figma Community listing serves it cannot be
verified from this repository.

Prepared, not tagged: plugin 7.1.0, everything from #126 to #157. The
version and the dated changelog section are in; the `v7.1.0` tag, the draft
release, the manual Figma pass and the Community listing are not. The proxy
side is live: production runs `0979e2c`, deployed 2026-12-23 through
`deploy-proxy.yml`.

The schemas on `main` are `foundation-5.2.0.json` and
`component-5.4.0.json`, and spec-layer.com serves both:
`npm run check:site-live` passed on 2026-12-23. The site treats a published
schema version as immutable: a contract change after the site has archived a
version takes a new version, even when no release has written the old one.

**`CHANGELOG.md` is the record of what shipped and why.** This section restated
it once and went stale for its trouble. Keep it to what is not yet in the
changelog.

Open, in rough priority order:

1. **The manual Figma matrix in `packages/plugin/TESTING.md` has no recorded
   run.** 5.0.0 shipped without one, so never cite a passing matrix as
   evidence; unit tests cannot reach what it covers. Two questions the
   2026-09-05 review could not answer are still open: how often the
   non-component toast fires, and the real size and paste behaviour of the
   DTCG clipboard. Rows added since 6.0.0 for #95 to #101 (Library checks,
   placeholders, selection cache, support email), the Annotate in Dev
   Mode section (#108, #116), the motion rows (#106) and the Figma slots
   rows (Create 12 and 13, Library 28) are unrun too, and 7.0.0 is the
   first build that carries them. So are the rows for work merged since:
   To do (#131), Doc placement (#136), Usage data (Settings 15, #137),
   packed Foundation docs (Generate Foundation docs 9 to 11, #144), keeping a
   person's work on a rebuild (Create 14 to 19, #154) and the single plan
   check at launch (Settings 16, #157). 7.1.0 is the first build with those.
2. **Component Frame Quality Round 1**, planned; the plan and design are in
   the private repository. #66 (97bfed1, 2026-09-18) landed four of its items
   with `EXTRACTOR_VERSION` `'3'`: `hash.ts` sorts by code unit, the radius
   gap check honours every per-corner binding, the Properties table replaces
   the Configuration section, and the Anatomy legend is trimmed. Only the
   single-wrapper anatomy descent remains, and it takes `'5'` if it changes
   extraction output.
3. **Patterns and nested components**, design only, in the private repository.
4. **Real design-system grading** for v5 criteria 3, 10, and 11. The synthetic
   golden passes; a reviewed real artifact does not exist in-repo, and cannot be
   committed without explicit approval. Criterion 9 (style lifecycle) is
   ungradable from the current Plugin API.
5. **v5 command tooling**: `validate`, `normalize`, and `diff` in
   `packages/cli`, outside the Figma sandbox, reusing the canonical validator,
   hash, and `diffKeyed` rather than writing a second interpretation of v5.
6. **Design system phase 5.** Phases 1 to 4 are done: `packages/brand` is the
   single token source with a contrast gate, and both the plugin and the site
   consume it. Phase 5 is cross-surface checks, native Figma verification,
   release notes, and rollback.
7. **A per-IP monthly publish ceiling is deferred.** Free publishing budgets 1
   library and 10 publishes a month (the first publish counts) per
   self-asserted Figma identity, so a client that
   lies about `X-Figma-User` can shop for fresh buckets and the per-IP rate
   limiter is the only ceiling. See the accepted risks in
   `packages/proxy/README.md`.

Explicitly not doing: remote MCP or agentic vision enrichment, a Markdown
contract, a parser for the Markdown projection, or sections that exist only
in Markdown; and a hosted composition layer. Those were considered and
rejected; the bet is deterministic extraction depth.

## Production workflow

Nothing ships from a laptop in the normal path. Each surface has one GitHub
workflow; `CONTRIBUTING.md` ("How releases happen") is the human version, this
is what an agent does and does not do.

| Surface | Trigger | Workflow | Human gate |
|---|---|---|---|
| Proxy (`api.spec-layer.com`) | merge to `main` touching `packages/proxy/**`, `packages/extractor/**`, `package-lock.json` or the smoke script | `deploy-proxy.yml` | approval in the `production` environment, after staging deploy and `scripts/smoke-proxy.mjs` |
| `spec-layer` CLI on npm | push tag `cli-vX.Y.Z` | `release-cli.yml` | **none after the tag**: the `npm` environment only restricts the ref to `cli-v*` and has no required reviewer, so the tag push is the publish (as of 2026-10-03; the workflow comment and `CONTRIBUTING.md` describe an approval gate that is not configured). Trusted publishing, no stored token, provenance attached |
| Figma plugin | push tag `vX.Y.Z` | `release-plugin.yml` | the release is a **draft**; a person runs the manual Figma pass and updates the Community listing by hand (Figma has no publishing API) |
| Site schemas | deployed from the private repository | `site-live.yml` (weekly, advisory) | `npm run check:site-live` must pass before a release |

**Order when a release spans surfaces:** proxy, then CLI, then plugin listing.
A plugin that needs a newer CLI is not listed until that CLI is `latest` on npm.

**Cutting a release** (only when the user asks for one):

1. On a branch, bump the version (CLI: `packages/cli/package.json`; plugin: the
   root and `packages/plugin/package.json`) and add a dated
   `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`. Merge by squash pull
   request that passes `verify`.
2. Run `node scripts/check-release.mjs cli cli-vX.Y.Z` or
   `node scripts/check-release.mjs plugin vX.Y.Z` against the merged commit.
   It is the same check the workflow runs first: tag, versions, dated
   changelog section, and for the plugin the proxy origin in the manifest and
   `ui/proxy.ts`.
3. Tag the **squash commit on `main`**, then push the tag. Tags are public and
   `v*` tags are ruleset-protected: confirm the exact tag and commit with the
   user before pushing, and never move or delete a pushed tag.
4. Read the workflow run's status directly and report it as it is. Do not
   approve the `production` environment gate (required reviewer: the
   maintainer). A proxy deploy that shows `waiting` is parked there, not
   failed.
5. After the plugin draft exists, hand over its checklist. Do not publish the
   draft, and never claim the Figma listing is updated or that
   `packages/plugin/TESTING.md` passed unless a recorded run says so.

**Never, without the user naming it in this conversation:**

- `npm publish`, or `wrangler deploy` / `wrangler versions deploy`, from a
  laptop. They are emergency paths (`CONTRIBUTING.md`, `packages/proxy/README.md`);
  a laptop CLI publish ships without provenance and must be said so in the
  next changelog entry.
- Pushing to `main`, pushing a release tag, or starting a workflow run.
- Re-running `deploy-proxy.yml` by `workflow_dispatch` from `main`: unlike the
  release workflows, where a manual run is a dry run, this one deploys to
  staging and then queues production for approval. `rollout: upload-only`
  uploads a version without routing traffic to it.
- Touching secrets or environment configuration. `CLOUDFLARE_API_TOKEN`, the
  `production` reviewers, the npm trusted publisher and the staging
  `ANTHROPIC_API_KEY` / `FIGMA_ID_SALT` live on GitHub, Cloudflare and npm,
  not in this repository.

**Facts that save a wrong guess:** the proxy deploys before the plugin that
depends on it, so merge and verify the proxy change first. Staging is
`staging-api.spec-layer.com`. Concurrency groups keep releases and deploys
serial and never cancel one half way. Release and deploy jobs use no
dependency cache, and every action is pinned to a commit SHA.

## Working conventions

- `main` is protected. Work on a branch and merge a squash pull request that
  passes `verify`; do not push to `main`. Linear history and up-to-date
  branches are required, and a ruleset protects `v*` tags. Those GitHub-side
  settings are applied by API and are not version controlled, so they are not
  visible in this repository.
- Conventional commit subject: one line, lowercase, scoped, for example
  `feat(v5): group repeated component bindings`, `fix(proxy): ...`,
  `docs: ...`, `chore(plugin): ...`. Add a body when the change needs
  explaining. Commits carry a `Co-Authored-By` trailer.
- `scripts/check-secrets.mjs` holds the one list of known secret patterns,
  including this product's own `sl_` pull keys. The pre-commit hook
  (`.githooks/pre-commit`) runs it over staged lines, `npm run check` over
  the tracked tree, and CI over every commit in a pull request, so
  `--no-verify` only moves the failure to CI. `npm ci` runs `prepare`,
  which points `core.hooksPath` at the hook; `scripts/check-secrets.test.ts`
  and `scripts/pre-commit.test.ts` pin the shapes.
- Update `CHANGELOG.md` alongside behavior changes and the JSON Schema
  alongside contract changes, in the same commit. `CHANGELOG.md` is the only
  place shipped work is described; do not mirror it into this file.
- Dependabot raises grouped npm updates weekly and GitHub Actions updates
  monthly.
- Dead code hides behind its own tests here. Judge whether plugin code is live
  by reachability from `main.ts` and `ui/ui-vnext.ts`, not by whether tests
  reference it.

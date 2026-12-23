# Changelog

All notable changes to Spec Layer are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.1.0] - 2026-12-23

Plugin 7.1.0 is a minor release: no document needs a rebuild, and
`EXTRACTOR_VERSION` stays `'4'`. It adds the To do screen, keeps what a
person wrote or placed in a doc when it is rebuilt, puts docs beside their
component without covering anything, and packs a large collection into a few
Foundation docs. Markdown is now the default component format. It is the
first plugin build that names its version to the proxy and the first that
sends usage events, which Settings, About turns off. The proxy it needs is in
production, no schema changes, and `spec-layer@0.13.0`, already `latest` on
npm, pulls what it publishes.

### Added

- **Empty descriptions are named in the Foundation Context.** A variable,
  text style or effect style with no description in Figma gets a
  `MISSING_DESCRIPTION` diagnostic, severity info, on the stable id. The code
  was already in the vocabulary and in `foundation-5.2.0.json`, so no schema
  version moves, and diagnostics sit outside `semanticContentHash`, so no
  artifact identity moves. The artifact bytes change for such a file, which
  `EXTRACTOR_VERSION` `'4'` already covers.
- **A descriptions prompt, for the plugin's To do screen.** The
  extractor builds a third `/v1/prose` contract that drafts one sentence for
  a blank variable, style, component or slot description from the facts it
  is given and nothing else, in batches of up to 60 per generation, and the
  proxy allowlists it byte for byte under the same quota and rate limits.
- **To do, what is left to write per doc.** A To do entry in the rail opens
  a screen that, on a first visit, says why these are filled in here: they
  are the description fields on variables, styles and components, not part
  of a doc; Copy for AI uses them right away, and docs and published
  libraries get them on their next update or publish. Canvas sections are
  part of a doc and are written there. **Got it** closes it for
  good, remembered per person, and an info button beside the heading brings
  it back. The subline says what is left ("79 descriptions and 3
  sections left in 2 docs") and when the docs were last checked. Each doc
  is a block with a "12 of 79 written" count. Its open
  description fields come first: an empty component or slot description,
  and for a Foundation doc each variable or style in its scope with no
  description, grouped under their parent path in Figma's order, with a
  swatch for each mode whose colour resolves; a token's full values, alias
  names included, are in its tooltip, and a value that is not a resolved
  colour is spelled out on the row. Every field is typed in place, with no expand step: **Enter**
  saves the row and moves to the next field, **Esc** puts the field back,
  and a bar at the foot offers **Save all** for every unsaved field, one
  write per doc, and **Discard all** behind a confirm; a row's own discard
  shows under the pointer or with focus. A save writes into Figma's own
  field, so Dev Mode and the next extraction see it, and the
  doc then shows Update available. Doc sections still showing their
  placeholder (any of the seven the plugin draws one for, from Overview to
  Content) are listed apart under "On the canvas", each with **Open in
  doc**. A row is done only when the source no longer has the gap: it reads
  "Saved, checking" until the re-check lands, then moves to a folded
  "Written this session" list, and a pass that finds the gap again brings
  it back. A save the check still lists gives its text back as a draft, and
  a refusal shows under its field in Figma's words. A doc with nothing open
  and nothing written this session is not listed. A Foundation save reads
  the Foundation and the list again but keeps every component row's settled
  check, and **Refresh** reads the Foundation again too. While an Update,
  Copy for AI or Annotate run is out, every save, discard, draft and **Open
  in doc** waits; the fields stay typeable.
  **Draft with AI** on a doc fills its open fields without a draft, one
  generation per 60 fields; its tooltip says how many fields and the cost
  in AI writing uses before you press it. Drafts show tinted, with a small
  AI mark on the row, until you edit them. Each field's brief carries only facts the plugin already
  holds: a variable's values in the doc's modes and the token every mode
  aliases, a text style's font, line height and letter spacing and the size
  range of its group, an effect style's layer count, and a
  component's or slot's properties, variant count and preferred components
  from its last source check. A text style's name usually states its size
  and weight already, so a brief of the font alone gave the model nothing
  to add and every text style came back without a draft. A batch that fails, for example when the free
  allowance runs out partway through a doc, stops the run, keeps the drafts
  the batches before it produced, and says why; a retry asks only for the
  fields still open. An answer with no usable draft is never cached, so a
  retry asks the model again instead of replaying the same empty answer. A draft saved unedited has the hash of its text
  recorded in the entry's plugin data; nothing reads that mark yet.
  Component gaps are read in the same pass as the drift check; section gaps
  come from the doc link, which now records which sections were drawn as
  placeholders at the last build, so a doc built before this version lists
  none until it is updated. The screen says "Nothing left to do" only once
  every doc's state is known; until then it says "Not everything is checked
  yet" and gives the reasons. A file with no docs says "No docs yet" and
  offers the Library's two starts. Nothing written or recorded here enters
  a hash or an artifact. Needs the descriptions prose contract in
  production on the proxy.
- **Logo files.** `packages/brand/assets/logo/` holds the variant matrix
  symbol recut on a 48 unit grid (20 unit cells, 8 unit gap, 3.5 unit inside
  strokes so every shape shares its outer bounds), a horizontal lockup and a
  wordmark with Manrope SemiBold converted to outlines, a 16 px favicon on its
  own pixel grid that switches to white under a dark color scheme, and a
  512 px app icon. The symbol and lockups come in black and white. The
  existing `logo.svg` is unchanged, and the plugin still reads it.

- **Usage metrics on the proxy.** Every request to `api.spec-layer.com`
  now writes one data point to Workers Analytics Engine: the route, the
  outcome, the tier, the client build, the status, the duration, byte and
  item counts, and the same hashed identity the log lines already carry.
  Never a prompt, prose, bundle, name, description, key or Figma user id,
  and a failed write is logged and never changes an answer. The columns,
  the three-month retention and the queries that answer "which builds are
  still on the wire" and "how many callers a month" are in
  `packages/proxy/README.md` under "Usage metrics". Production and staging
  write to separate datasets.
- **Usage events from the plugin, behind a switch.** What happens inside
  Figma without a request of its own is now counted: the plugin opened, a
  doc built or updated (with or without AI, how many sections, how many
  placeholders) or failed, Foundation docs built, Copy for AI and the
  snapshot download with their format and size, a Library check with its
  duration and how many rows offered an update, Update all, Annotate in Dev
  Mode, To do drafts and saves, a setting changed, an outbound link, and
  the "Something went wrong" toast in either thread. Each event is a name
  from a catalogue the plugin and the proxy share
  (`packages/extractor/src/usageEvents.ts`), a few tokens from closed
  vocabularies and a few counts, under a random install id; never a name,
  a description, prose, a URL, a key or a Figma user ID, and the proxy
  drops anything outside the catalogue. The new Settings About section
  **Usage data** holds the switch **Send anonymous usage data**, on by
  default; off deletes the id and sends nothing, on mints a new one. Events
  go to the proxy's new `POST /v1/events` in small batches a moment apart,
  with `keepalive` when the plugin closes, and a send that fails is never
  shown. The proxy writes them to their own Analytics Engine dataset,
  `spec_layer_events_v1` (staging has its own), with the columns and
  queries in `packages/proxy/README.md` under "Usage events". The route
  needs the proxy in production before a plugin build that sends events is
  listed. A development build sends nothing.
- **A weekly usage report, one command.** `npm run report:analytics`
  (`scripts/analytics-report.mjs`, no dependencies) asks the Analytics
  Engine SQL API the week's questions over both datasets and prints a
  table per question: requests by route and outcome, active callers, AI
  generations per tier, builds on the wire, whether any 5.1.0 traffic is
  left, publishes, pulls, license verdicts and latency from the request
  dataset; installs, events, Copy for AI and snapshot sizes, Library check
  durations, where the error toast fires and the usage switch changes from
  the events dataset, once a plugin build has written to it. The token is
  read from `CLOUDFLARE_ANALYTICS_TOKEN` in the environment and never from
  a file, every count is sample-weighted, and `--days`, `--staging` and
  `--json` are the options. The secret scan now also rejects a Cloudflare
  `cfat_` or `cfut_` token, so the one this script reads can never be
  committed by mistake.
- **The usage report counts people.** `npm run report:analytics` now opens
  with who is using the plugin over the three months Analytics Engine keeps:
  people by week, new and returning, how far they get from opening it to a
  library a developer pulls, on how many days each was seen, and whether a
  Pro key was activated within 30 minutes of a plan limit. A Pro user counts
  once rather than again as a free one, live checks of the proxy are left
  out, and so are the identities in `docs/analytics/exclude.txt`, a local
  file. `--save` keeps the weekly totals, never an identity, in
  `docs/analytics/history.json`, so they outlive those three months. The
  "Active callers" table, which overcounted free use, is gone.
- **Three more facts in the usage events.** `plugin_opened` says whether the
  open is the install's first, `screen_opened` names the screen or Library
  pane a person moved to, and `limit_reached` counts a request refused at the
  plan's AI, library or publish limit. Same switch, same catalogue, no
  content. The proxy drops the two new events until it is deployed with this
  catalogue, so it deploys before the plugin build that sends them.

### Changed

- **One plan check per launch.** The plugin waits for both the Figma user and
  the saved license key before it asks the proxy which plan applies. It used
  to ask after each, so a free open was counted twice and an open by a Pro
  user was counted as a free one too.
- **Newer models write the AI prose.** Pro moves from Claude Sonnet 5.5 to
  Claude Sonnet 5.6, and the free plan from Claude Haiku 4.5 to Claude Haiku
  5.5. Both run at low effort, and the proxy gives each request 2,000 more
  output tokens than the plugin asked for, since thinking counts against that
  limit. Free component drafts also get one more line of instructions, without
  which Haiku 5.5 often left the State property undescribed. The change is in the proxy alone, so plugin 6.0.0 and later get it
  without an update; 5.1.0 names Haiku 4.5 itself and keeps it.
- **The plugin names its build on every request to Spec Layer.** An
  `X-Plugin-Version` header carries the stamped version on AI writing,
  quota, license, publish, pull-key rotation and version history requests,
  and the extractor's prose client takes it as `proxy.pluginVersion`. An
  unstamped build (a test, the harness) sends nothing. The manifest's
  network reasoning says so. The proxy allows the header through CORS, so
  it deploys before any plugin build that sends it.
- **The manifest's network reasoning names the usage events.** It now says
  that unless usage data is turned off in Settings, the plugin sends
  anonymous counts of which features are used and which errors show, under
  a random ID, with no names, content or Figma user ID. A listing update
  carries it.
- **The deploy smoke test runs four probes.** The fourth posts to
  `/v1/events` with no plugin version and expects the refusal, so a deploy
  with the events route missing or the binding broken fails on staging.
- **Markdown is the plugin's default component format.** Copy for AI, the
  snapshot download and the developer setup command now write Markdown
  unless Settings, Export is set to YAML. Only a plugin that never stored a
  format changes; a stored YAML choice is kept. The CLI's own default stays
  YAML, so every existing repository pulls what it always did, and the setup
  command spells out `--component-format md`.
- **Model prose in the Markdown page carries no marker line.** The italic
  "Written by AI from the extracted facts, not read from Figma." line under
  each generated prose section is gone from Copy for AI and from pulled
  Markdown: it cost an agent tokens and told it nothing. A section a person
  wrote on the canvas still reads "Written on the Figma canvas, not generated
  by AI.", so authored prose stays distinguishable. The YAML is unchanged.
  Pulled Markdown loses the line with the next CLI release.

### Fixed

- **A cut-off or declined AI answer is no longer repeated for a day.** The
  proxy stored every answer Anthropic returned and replayed it to a retry for
  24 hours, including one the plugin could not use. It now stores only a whole
  answer, so a retry asks the model again. Each try still counts as a
  generation.
- **Pro takes a license key from Spec Layer's own store only.** The proxy
  accepted any active Lemon Squeezy key, because the License API answers for
  every store's keys and nothing looked at which store sold it. Validating,
  activating and every request that carries a key now check the store. Keys
  bought from Spec Layer work as before.
- **Update docs on the Component screen keeps what you wrote.** It drew the
  doc from the AI draft alone, so text typed over a placeholder, a rewritten
  AI line, and AI text built while AI writing was on all went back to
  placeholders or fresh AI text, with no warning. It now reads the doc first.
  Text a person typed or changed stays and is never asked of the model; AI
  text nobody touched is still refreshed; clearing a section hands it back to
  AI; and when AI writing is off or fails, the text the doc had stays. Hand
  edits to generated content get the same confirmation the Library's Update
  shows. If the doc cannot be read, nothing is changed. The doc's link records
  what each writing section read as when it was drawn (`drawnProse`) and which
  ones hold a person's words (`personKeys`), so later builds of either kind
  know, and a Library Rebuild no longer replaces a keyboard table someone
  corrected. A doc built before this has no such record: its words are
  compared with its stored text, once.
- **A component doc that changes while it is being rebuilt is left alone.**
  Words typed during the AI call, or while a dialog was open, were lost with
  the old doc. It is checked again just before it is replaced, and if it
  changed the build stops, says so, and changes nothing. On the Component
  screen a retry spends no second AI use.
- **What you put in a doc's Section survives a rebuild.** Every rebuild draws
  a new Section and deletes the old one, and a picture, a note, or the source
  component itself went with it. Anything Spec Layer did not draw now moves to
  the new Section, layers dropped on a generated frame included. An item
  beside or over the frames keeps its place. One that sat in a frame's layout,
  or that the grown doc would cover, goes below the doc, and the Section grows
  to fit. So do words typed into half of a placeholder, such as a keyboard
  action with no keys, which no section could hold. If a move fails, everything goes back and the old doc stays. A note
  on or beside a doc no longer makes it read as edited. Applies to component
  and Foundation docs. A doc built by an earlier version does not record which
  layers were drawn. On its first rebuild, what no version ever drew is taken
  out of its frames: photos, components, groups of shapes, and shapes other
  than rectangles. A note added inside a frame there still counts as a hand
  edit and is asked about; a plain rectangle or a frame is replaced. No hash
  moves, so `EXTRACTOR_VERSION` does not.
- **Edits in the writing sections of a 5.x doc are read again.** 6.0.0 stopped
  reading the slots 5.x drew (accessibility, interactions, content, Dos,
  Don'ts and the variants summary), so an edit there was lost on the first
  Update.
- **A lone Overview sentence is drawn once.** With no Figma description and
  nothing else in Usage, the second rebuild printed it twice.
- **Create docs never replaces a Section it does not own.** A detached doc
  kept its name, and the next Create took any unlinked Section with that name
  for the old doc and deleted it, one you made yourself included. Only a
  Section linked to the component is replaced now. A doc from before version
  2.1, which carries no link, is left in place and a new one is made beside
  the component.
- **A large collection makes a few Foundation docs, not one per group or per
  variable.** A collection or style set past 150 rows split into one doc per
  top-level group, and a name with no slash counted as a group of its own.
  Ant Design's flat `static` collection (179 variables) made 179 one-row
  docs, and its `components` collection (645 variables in 57 folders) made
  57. Names with no slash now share one root group, and a split packs whole
  groups, in order, into docs of at most 150 rows; a group larger than that
  gets a doc of its own and is never cut. Groups stay headed blocks inside
  the doc. A packed doc is titled by its first and last group ("components ·
  Button to Pagination") and footed with the part number and every group it
  covers; the part number shows only while the live packing still matches
  the doc's groups, so it is never stale. Collections under 150 rows render
  and hash as before. A doc made by the old one-per-group split keeps
  resolving, hashing and updating as it did; Create makes the packed docs
  beside it, so delete the old ones. An old one-variable doc from a flat
  collection shows as Source missing, which offers no Update; the row says
  to create the collection's docs again and delete it. On regenerate, a
  whole-source doc, a legacy group doc and a packed doc never match each
  other's Section.
- **A Library row that reads Source missing says why.** The row offered no
  Update and gave no reason, and the message written for it was only sent by
  the Update it hid. The reason now sits under the title: the source
  component or the collection is no longer in this file, none of a packed
  doc's groups are left, no group of that name is left, or variables that
  are not in a group now share one doc, with what to do about it. A refused
  Update says the same words after "Couldn't update this doc.". A missing
  group is now said to be gone from its collection or style list, not from
  the whole file, since that is all that was searched, and a renamed
  collection is called by its current name. No hash moves, so
  `EXTRACTOR_VERSION` does not.
- **Docs land beside their component and never on top of anything.** A
  component inside a Section got its doc at the component's position within
  that Section, read as a page position, so the doc landed far from the
  component, often near the page origin. A doc now nests in the component's
  Section at the nearest clear spot to its right, below, left or above
  (right wins a tie), at least 80px from anything beside it and 64px from
  the Section's edge. A Section with no room grows down or right when that
  runs into nothing; only when no growth is clear does the doc go beside
  the Section. A locked or hidden Section never takes a new doc. A rebuilt
  doc keeps its spot, and its Section, when it still fits there, so a doc
  you moved by hand stays put; one that grew into a neighbour goes back
  beside its component, and a foundation doc moves to the nearest clear
  spot. New foundation docs line up beside the ones
  already on the page, or in the middle of the view, instead of right of
  everything on the page. Docs already on the canvas are not moved. No
  extraction output changes, so `EXTRACTOR_VERSION` does not move.

## [7.0.0] - 2026-10-14

Plugin 7.0.0 is a major release because every existing document asks to
be updated once. `EXTRACTOR_VERSION` moves from `'3'` to `'4'` for Figma
slots, so a component doc built by 6.0.0 or earlier reads "Rebuild
needed". Annotate in Dev Mode, motion variables and the Motion section,
Figma slots, placeholders for empty writing sections and the Library's
incremental source check all ship here, with Foundation Context v5 schema
5.2.0 and Component Context v5 schema 5.4.0. It is the first plugin built
and attested by `release-plugin.yml`. The proxy it needs deploys from
`main` ahead of it, and `spec-layer@0.13.0` is `latest` on npm, which a
pulled Markdown page needs before it says what the canvas says about a
slot.

The CLI portion of this section ships as 0.12.0, a minor release because
`pull`, `status` and `list` gain `--json`, and because `--help` and
`--version` now print to stdout and exit 0. It is also the first CLI that can
pull a library with an `EASING` variable: 0.11.0 does not know the `easing`
token type, refuses the Foundation as failing schema validation, and asks for
a republish that cannot help. A plugin build that exports `easing` tokens must
not reach the listing before 0.12.0 is `latest` on npm. A repository on 0.11.0
re-projects once on its first pull with 0.12.0 through the
`manifest.cliVersion` check. 0.12.0 is the first version published by the
release workflow, so it is the first to carry npm provenance.

The CLI changes merged after 0.12.0 ship as 0.13.0, a minor release: pulled
Markdown prints each Figma slot's facts (preferred components, "only
preferred", the limits and default content) where 0.12.0 lists a slot with
its type alone, and `spec-layer skill` says what a slot asks of code (Figma
slots, under Added). A plugin build that documents slots should not reach the
listing before 0.13.0 is `latest` on npm, so a pulled Markdown page says what
the canvas says.

### Added

- **Annotate in Dev Mode.** A Library row's menu and Settings, Export can now write a
  component doc back into Figma's own fields, so Dev Mode and the REST API
  show what the canvas shows. The Usage text the doc shows (Overview, When to
  use, When not to use) goes into the component description with one
  provenance line, and is cleared again once the doc no longer has it. When a
  file link is saved in Settings, the documentation link opens the doc's
  Section, follows it when an Update rebuilds the Section, and is cleared when
  the doc is deleted. When the doc draws its Anatomy legend, each top-level
  part gets a native annotation numbered as the legend numbers it, with
  padding, spacing, radius and type pinned as live properties, so no number is
  ever typed; an annotation on a part the legend no longer numbers is removed,
  and a doc whose parts changed since it was built places no annotation until
  it is updated. Every run you start asks first and names AI text nobody has
  edited: the confirmation says what it writes in one line and lists each
  caution as its own point, naming which kinds of value (description, link,
  annotations) a change made in Figma keeps. A description, link or annotation set, changed or removed in Figma
  is kept, and replacing it is a separate, labelled step that also names AI
  text: it is offered once, when a run finds a value newly changed in
  Figma, and again from a component's Library row; a run over every
  component names what it kept in a toast instead. A part shown by a
  property is labelled "Shown when … is true", as the legend says. A record
  of what was written lives in the component's plugin data,
  and the serializer reads a description or link that matches it as absent,
  so an annotated doc never reports drift against its own words and the AI
  prompt is never fed the sync's own text. A description a person edits in
  Figma becomes theirs and reads as source like any other, without the
  provenance line. A record from a newer build is left untouched. Nothing it
  writes enters a hash or an artifact, and `EXTRACTOR_VERSION` is unchanged.
  An optional switch annotates again after an Update, only for components
  already annotated by hand, never writes text that was edited in Figma or
  written with AI, and names a component it held back once, not on every
  Update. Whether Figma's MCP server or Make reads the descriptions is not
  verified.

- **Motion variables in the Foundation.** Figma's `TIMING` and `EASING`
  variable types (Plugin API update 133) are read as `duration` tokens in
  seconds and a new `easing` token type (a named preset, a cubic bezier, a
  spring bounce, or hold). Foundation rows read "0.3 s" or the easing name,
  and a cubic bezier draws its curve. Foundation Context v5 moves to schema
  **5.2.0** (`foundation-5.2.0.json`); the envelope sits outside the content
  hash, so no artifact identity moves for a file without these variables.
  DTCG projects `duration` and a cubic bezier `cubicBezier`; a preset,
  spring or hold is omitted and named in `report.json`, never expanded to
  numbers the API did not return. Before this, a `TIMING` variable exported
  as a unitless `number` and an `EASING` variable read "Not resolved".
  `@figma/plugin-typings` moves to 1.140.0.
- **Motion section for variant transitions.** Prototype interactions that
  change a component set's variant (hover, press, click, delay) appear as a
  Motion section after States, with From, To, Trigger, Transition, Duration
  and Easing, and as `motion.transitions` in the YAML brief, Component
  Context v5 (since schema **5.3.0**), Markdown and the AI
  profile. A `CHANGE_TO` outside the set is reported as
  `transition-target-outside-set`. The section is marked Beta in the
  section picker; existing documents gain it when it is ticked on. The
  `motion` key exists only when a component has transitions, so every
  document without them keeps a byte-identical hash: the content hash of an
  affected document moves on its own, which is what drift detection
  reports. (The release still moves `EXTRACTOR_VERSION` to `'4'`, for Figma
  slots, below.) An easing on a prototype
  transition that Figma stores as a physical spring (mass, stiffness,
  damping) is reported as not supported, never converted to a bounce,
  because the conversion is Figma's own and not available to a plugin.
- **Figma slots.** A component's slot properties and slot layers are read
  and documented. Each slot is a property under `api.slots` with
  `type: slot`, and Figma's own facts about it: the designer's
  description, the preferred components (named from the instances inside
  the component, then the file's own components, and never over the
  network, so a drift check does not depend on library access), "only
  preferred", the minimum and maximum, "display empty
  by default" and "stretch child on insert". Each slot layer is one anatomy
  part carrying `slot` (its property) and `default_content`, what it holds
  in the default variant. Default content is an example, so it is no longer
  documented as anatomy parts, related components, token bindings or
  unbound values; a slot inside a nested instance keeps its content, which
  is fixed content of the component. On canvas, Properties reads Type
  **Slot** with the preferred names, "only these", the limits and the
  default content, and the Anatomy legend marks each slot. A preferred key
  the document cannot name is counted, never named, and reported as
  `unresolved-slot-content`; a slot linked to no property is reported as
  `unlinked-slot`; a property type the extractor does not know is left out
  and reported as `unsupported-property-type`. The Library's change list
  itemizes each slot change. Component Context v5 schema **5.4.0**
  (`component-5.4.0.json`) gains `anatomy_node.slot`,
  `anatomy_node.default_content` and a typed `api.slots` entry. 5.3.0,
  the motion contract above, was published on spec-layer.com before
  slots and stays there unchanged; no release writes it.
  `EXTRACTOR_VERSION` moves to `'4'`, so every document built by 6.0.0
  reads **Rebuild needed** once. Annotate in Dev Mode never
  pins a corner radius on a slot, which Figma refuses. Each `api.slots` slot
  entry also carries `default_content`, so the Markdown page prints the same
  Values and Default text as the canvas, adds a Description column only for
  a slot's own description, and says in Anatomy what each slot holds. A
  published library versions a slot by direction: narrowing what may go in
  it (only preferred turned on, a raised minimum, a lowered or new maximum, a
  preferred component removed while only preferred is on) is major,
  widening is minor, and its default content and display settings are
  patch; each is a property change in the history, named by its facet, so a
  6.0.0 plugin's history pane still reads it. The AI writing prompt gets
  each slot's facts in the same words. An instance swap property now reads
  "Instance swap" in Markdown rather than "InstanceSwap". The agent guide
  `spec-layer skill` writes, and the plugin's skill download, say what a
  slot asks of code: build it as the framework's children or a named slot,
  accept only the preferred components when only preferred is on, keep to
  the limits, and treat default content as an example, never as fixed
  markup. The guide uses the YAML keys or the Markdown page's words,
  whichever format the components were written in.

### Changed

- CI's dependency review exempts `@figma/plugin-typings` from the licence
  allow-list. The package ships a verbatim MIT licence but declares it as the
  non-SPDX string "MIT License", which GitHub reports as
  `LicenseRef-bad-mit-license`, so every version bump failed the gate. The
  terms are unchanged; only the metadata is exempted.
- The component screen's main button says **Update docs** (and
  **Updating docs…** while it runs) when the component already has a doc,
  in place of Replace docs. It runs the same build as the Library's Update.
- **Pro AI writing moves to Claude Sonnet 5.5.** The proxy now assigns
  `claude-sonnet-5-5` to a proved Pro license, still at
  `output_config.effort: low`, in place of `claude-sonnet-5`. The per-token
  price is the same. The free plan stays on Claude Haiku 4.5
  (`claude-haiku-4-5`), which is still the current Haiku. The plugin never
  names a model, so this needs only a proxy deploy, and every 6.0.0 plugin
  picks it up. A 5.1.0 plugin's legacy request still names its own Haiku
  model and is forwarded unchanged. An answer the proxy stored before the
  deploy is replayed for an unchanged request until it expires, within 24
  hours.
- The `spec-layer` CLI is now published from this repository's release
  workflow through npm trusted publishing, so each version from the next
  release on carries an npm provenance attestation that names the commit and
  workflow run it was built from. `npm audit signatures` checks it. Plugin
  releases attach the built plugin as a zip with a GitHub build provenance
  attestation (`gh attestation verify`).

- The proxy's license routes refuse a request body over 4 KB with `413`,
  like the other routes that read a body. Every proxy response carries
  `X-Content-Type-Options: nosniff`, and an internal error's log line
  carries the first 2,000 characters of its stack; the response stays
  generic.
- The proxy's per-IP rate limits now hold across every isolate in a
  Cloudflare location: behind each isolate's own window sits the Workers
  Rate Limiting binding, at the same limits (60 a minute for prose, quota,
  dry runs and pulls; 20 for license, publish and rotate). Before, each
  isolate counted alone, so a burst spread across isolates was not limited.
  Bundles are hashed on publish with the runtime's native SHA-256.

- `spec-layer pull`, `status` and `list` take `--json`, which prints one
  JSON object instead of the text: the command, its exit code, its own
  fields (`state`, version, publish date, the files written), and the text
  lines as `stdout` and `stderr` arrays. Exit codes do not change.
  `spec-layer --help` and `--version` now print to stdout and exit 0; before,
  both printed the usage to stderr and exited 1.
- `pull` and `status` now retry a dropped connection, a timeout, a `5xx` or
  a `429` twice with a short backoff, honouring the server's `Retry-After`
  up to 30 seconds, and say so on stderr. `SPEC_LAYER_RETRIES=0` turns this
  off. A failed connection names the system error (`ENOTFOUND`, a
  certificate error) and, when `HTTPS_PROXY` is set without
  `NODE_USE_ENV_PROXY=1` or a certificate is not trusted, what to set.
  Requests carry a `User-Agent` with the CLI and Node versions, and a
  response over 64 MB is refused instead of read.

- When the free AI writing allowance is used up and AI writing is on, the
  component screen now says so before you build: one line under the switch
  reads that no free AI uses are left until the reset date and that sections
  marked AI will be drawn as placeholders, with an Upgrade to Pro action.
  Before, the header knew and the build went ahead, and the placeholders
  arrived as news in a toast afterwards.

- "Detach this doc" in a Library row menu has its own glyph. It shared one
  with "View this doc on canvas".

- The Library's Update all progress line reads "Updating docs" and leaves the
  number to the count beside the bar, which said "0 of 3" while the label
  said "doc 1 of 3".

- Quick search no longer repeats the page name on every row when every result
  comes from the same page.

- Coming back to the Library from another tab no longer re-runs the source
  check on every visit. The plugin now watches the current page for edits
  and re-checks only when something changed since the last scan; an
  unchanged file sends no extraction work at all. When a check does run it
  goes one document at a time in the order the rows are shown, pauses when
  you leave the Library and resumes when you return, and shares one
  variable and style lookup cache across the whole pass instead of one per
  document. One line under the filters shows a running check's progress
  ("Checking for source changes", a bar, "3 of 14") and, once it
  finishes, when the rows were last checked ("Checked just now", "Checked
  4 min ago", "Checked at 10:42"). It keeps the same height in every
  state, so a check starting or finishing no longer moves the list, and
  the progress no longer floats over the last rows; Update and Update all
  docs keep their progress above the footer. A doc built by an older
  version of the plugin reads "Rebuild needed" as soon as the rows appear,
  with no check to wait for, so the rebuild banner no longer drops in
  above the list partway through, and those docs skip a source read that
  could only ever say that. Refresh library still forces a full check. A
  variable rename, addition, or deletion also counts as a change. A spacing or radius
  (number) variable value edit also counts, since a component's layout
  summary carries the resolved numbers. Any style edit counts, a paint,
  text, effect or grid value edit included, whichever page you make it
  on, so a Foundation row that shows a style re-checks after it. A color,
  string or boolean variable value edit does not, because no component row
  carries those values and Figma sends no event for variables, and the
  Foundation row that shows them keeps its last result until the next
  change or Refresh library. The plugin watches layer edits on the page you
  have open only, so layer edits by others on any other page are not seen,
  visited or not.
  While the plugin is asking whether anything changed, Update, Update all
  docs and Refresh library are disabled for that moment. A source check
  still running when a new scan starts no longer sets a row from a read
  taken before that scan; each reply carries the pass it was asked for. No
  extraction output changes.

- Free AI writing is now a flat 20 generations per UTC calendar month. It
  was 20 in the first 30 days after first use and then 10 a month; the
  first-sight boost window is gone from the proxy's quota engine, and its
  two stored fields (`firstSeen`, `boostUsed`) are dropped when a counter
  loads. Every generation was already counted by month, so a free user
  keeps this month's count and moves straight to the new limit, with no
  migration. This is a proxy change only: the plugin reads the limit from
  the proxy's quota headers, so no plugin release is needed. Publishing
  limits are unchanged.

- **Empty writing sections are drawn as placeholders instead of left out.**
  When a selected writing section has no prose (AI writing off, the monthly
  allowance spent, or a failed request), the doc now draws it inside a dashed
  box marked **Placeholder**, with guidance on what to write, in the section's
  own shape: When to use, Do and don't, Keyboard, Pointer and touch, Semantics
  and focus, Content, and Overview when the component has no Figma
  description. Type over the guidance on the canvas and the next Update keeps
  it and drops the box. Guidance is never stored as prose, so Copy for AI,
  the YAML and Markdown outputs and publishing never see it. Sections built
  from the spec that have nothing in it are still left out. The result line
  now reads "Added placeholders for When to use, Keyboard. Fill them in on
  the canvas.", and the allowance note says sections that needed AI were
  added as placeholders. No hash or `EXTRACTOR_VERSION` change.

  Text typed into a placeholder is recorded as written by a person, and
  stays recorded after later Updates. The brief's and the Component Context
  v5 artifact's `guidelines` block lists those fields under `authored`, after
  `origin: generated`, or reads `origin: authored` when a person wrote every
  field in it; a field built partly from AI text, such as Interactions with a
  typed Keyboard row beside AI-written Pointer bullets, is not listed. The
  Markdown marks a section a person wrote "Written on the Figma canvas, not
  generated by AI." in place of the AI line. A rebuild never asks AI to
  rewrite a key a person wrote, Keyboard included. The `spec-layer` skill
  guide describes both markers. Output for docs without typed-in text is
  byte for byte unchanged, and `guidelines` stays outside every hash, so no
  schema file changes. The documentation site's description of `guidelines`
  lives outside this repository and still has to be updated there.

- **Faster builds, Updates and selections.** Clicking from layer to layer
  inside a component set no longer reads the whole set again: a selection
  that resolves to the component the panel already shows, unchanged, sends
  nothing, so the panel also keeps the variants and sections you picked. It
  reads again after a layer edit on the current page, any style edit, or a
  variable change. Edits by others on other pages are not seen, the same
  limit the Library's check has. The first selection reads the component and
  the file's variables at the same time instead of one after the other.

  An Update no longer re-checks every doc in the file when it finishes. The
  docs it rebuilt are in sync, and every other row keeps the result of its
  last check, since an Update never changes a source; "Checked ..." keeps
  that check's time. Refresh library still checks every row. Update all now
  rebuilds each doc without reading the whole registry for it, and shares
  one variable lookup cache, one Foundation read and one contrast report
  across the run.

  Token chips resolve each token once per build instead of once per variant
  card, and a token table resolves all of its tokens together. A Foundation
  frame loads its text-style fonts at once. Telling whether a doc has hand
  edits finds its tagged layers with one search instead of asking every
  layer, so the Library scan and every build spend less time there. None of
  this changes a hash or `EXTRACTOR_VERSION`.

- Removed code nothing reached: the Markdown token tables left in the
  extractor after the 1.x Markdown specification went, `narrowFoundation`
  and the `not-in-scope` reference status only it could produce, and four
  test-only v5 helpers. The extractor and the CLI now share one canonical
  JSON serializer; every hash is byte for byte unchanged.

### Fixed

- A component with a Figma slot property no longer stops its Properties
  section from building. The extractor did not know Figma's `SLOT`
  property type, so the property reached the canvas with no type, and
  Figma refuses an empty text value. A baseline saved before this fix lists
  the change as "type not recognised changed to slot".
- Undo in Figma now reverts one Spec Layer action at a time. Plugin edits
  were never closed as undo steps, so one Undo after building a second doc
  could take the first doc away too. Each build, Foundation build, update,
  detach and remove is now its own step.
- Keyboard focus stays where it was when the plugin redraws on its own (a
  build finishing, the allowance loading, a selection change); before, it
  fell back to the page and a screen reader lost its place. The plugin also
  follows a change of Figma's light or dark theme while it is open, and an
  invalid first version on Publish is read out with its hint.
- An error no part of the plugin expected is now logged to the plugin
  console and shown as a toast, instead of stopping the action silently.
- A `spec-layer pull` that could not move its new output into place (on
  Windows, a file held open by a virus scanner or indexer) deleted the
  previous `.speclayer/` first and left none. The previous copy now moves
  aside first and moves back when the swap fails. Rotating the pull key
  over a loose-permission `speclayer.local.json` no longer leaves the new
  key readable for a moment: the file is made `0600` before the key is
  written. `speclayer.json` is written atomically.
- AI writing no longer fails after the text was already written. When the
  proxy wrote an answer but could not record it against the allowance, it
  answered with an error, and every retry for the next three minutes was
  told a generation was still pending. The answer now comes back, is not
  counted, and a retry runs at once.
- A Pro license check now gives up on Lemon Squeezy after 10 seconds and
  falls back to the last good result within the 5-day grace window. Before,
  a request waiting on a Lemon Squeezy call that never answered stayed open
  until Cloudflare ended it.
- When Anthropic is overloaded or rate limited (429, 503 or 529), the proxy
  now answers `503 upstream_busy` and passes on Anthropic's `Retry-After`
  when there is one, instead of a `502` that read as broken. The plugin
  shows the same message for both.
- A damaged license cache entry is now treated as missing and replaced,
  instead of failing every request for that key with a 500.

- Clicking inside the component you just documented, then pressing Create
  docs again, asked for a new AI draft and spent another free AI use. The
  draft is now kept for that component as long as it reads exactly as it
  did when the draft was written.
- The Measurements card, its value chips, and the "No variant" cell in a
  matrix kept rounded corners under the Sharp and Round corner styles. They
  now follow the theme like the Anatomy card beside them.
- "Contact support" on the License screen opened the homepage. A key the
  service has turned off now says which address to email and the button,
  Email support, opens your mail client with the subject filled in.
- A component build that fails now stays on screen as a banner above the
  footer until the next Create docs or selection, the way a Publish error
  already does, instead of a five-second toast. This covers a failure before
  anything reaches the canvas too (no section picked). Reselecting the same
  component keeps the banner, and selecting another layer clears it. If the
  selection changes right as the build fails, for example because a layer
  was deleted during it, the failure arrives as a toast instead.
- The Publish screen said "Checking…" three times while it read the file's
  identity. The header pill and the footer button say it; the Version block
  waits.
- Building a Foundation frame no longer fails with "in set_maxWidth: Can
  only set maxWidth on auto layout nodes and their children". 6.0.0 capped
  two text nodes before appending them to their auto-layout parent, which
  Figma refuses: a code-syntax identifier chip, so any collection with a
  variable that defines code syntax, and the block label on a frame that
  holds both layouts. Both caps are now set after the append, and the
  test stub throws Figma's own error when a min or max size is set outside
  auto layout, so the suite catches this order from now on.

## [6.0.0] - 2026-09-24

Plugin 6.0.0 is a major release because every existing document asks to be
updated once. `EXTRACTOR_VERSION` moves from `'2'` to `'3'`, so a component
doc built by 5.1.0 or earlier reads "Rebuild needed", and a foundation doc
built by 5.1.0 reads "Update available" with one "New layout" item. The
Docs 2.0 frames, the rewritten AI prompts, library semantic versions,
Markdown output, and Foundation Context 5.1.1 all ship here. The proxy
still accepts the prose requests 5.1.0 sends, so an unupdated plugin keeps
generating. The plugin's Markdown setup command needs CLI 0.10.0 or later,
and `spec-layer@0.11.0` is `latest` on npm.

This section now spans two surfaces. The CLI portion ships as 0.9.0, and the
version bump is load-bearing rather than ceremonial: `pull` now compares
`manifest.cliVersion` when deciding whether a cached pull is current, and no
earlier release writes that field, so a repository on 0.8.2 or older
re-projects on its first pull with 0.9.0 and picks all of this up. A release
that changes what a pull writes has to bump the CLI, or a repository with a
current pull is told it is already up to date and keeps the old files. The
plugin portion adds a download feature to the Publish screen and ships in the
plugin's own release, on its own schedule; its snapshot download needs no CLI
version, but its Markdown setup command does, per the 0.10.0 paragraph below.

The CLI's Markdown support below ships as 0.10.0, a minor release because it
adds an option. The manifest records the component format, so switching
formats re-projects on the next pull; a repository that stays on YAML
re-projects once on upgrade through the `manifest.cliVersion` check and gets
byte-identical files. The plugin's Markdown setup command depends on it: CLI
0.9.0 does not know `--component-format`, prints its usage, and exits 1, so a
plugin build carrying it must not reach the listing before 0.10.0 is on npm.

The CLI hardening in this section ships as 0.11.0, a minor release because
`--key -` is a new option and because four inputs the CLI used to accept are
now refused: an absolute `--out`, an output directory that is a symbolic
link, a plain-http `--api` to anything but localhost, and an `--id` that is
not the shape the plugin issues. A parent `--out` was already refused when
the pull wrote; it is now refused before anything is fetched or written. A
repository on 0.10.0 re-projects once on its first pull with 0.11.0 through
the `manifest.cliVersion` check and gets byte-identical files. One kind of
repository needs a step: earlier versions recorded `init --out /abs/x` in
`speclayer.json` as-is and wrote every pull to `abs/x` inside the working
directory, so 0.11.0 refuses that `outDir` with the relative path to change it
to, and `setup` with no `--out`, the plugin's command, rewrites it to that
path, where the files already are, and says so in one line.

### Added

- **The `spec-layer` tarball carries `LICENSE`.** The CLI build copies the
  repository's MIT license into the package directory, where npm always
  includes it, and the bundle check fails when it is missing. The bundle
  check now also runs `tools --json` and `show component` from the built
  artifact against a synthetic bundle, so a bundle that builds but cannot run
  a command fails it.
- **`--key -` reads the pull key from stdin.** A key on the command line is
  visible to shell history and to `ps` while the command runs. `setup`,
  `pull`, and `status` (the commands that resolve a key at all) now take
  `--key -` and read the first non-empty line from stdin, from a pipe or a
  paste followed by Enter, so the pasted command never holds the secret; a
  real terminal gets a short prompt on stderr first, so the wait does not
  look like a hang. Every other command ignores `--key` entirely, so
  `--key -` there is inert rather than a stray block on stdin.
  `SPEC_LAYER_KEY` remains the way for CI. Nothing arriving is an error
  rather than an empty key, and a stdin that cannot be read, such as a
  closed descriptor, is refused in one sentence rather than a stack trace.
- **A self-describing DTCG output** (CLI 0.8.2, on npm since 2026-09-10; the
  plugin's clipboard side of it landed after the `v5.1.0` tag in #59 and #60
  and has not been in a tagged plugin release). The document extension now
  carries a `census` of what each emitted file holds and a `config_hash` of the
  projection options that produced it, and `resolver.json` carries that
  extension instead of only the clipboard document doing so. The sidecar
  records the `transform` behind each token's value in each mode, and the value
  each alias resolves to. Every field is descriptive: no canvas hash and no
  artifact identity moved, and `EXTRACTOR_VERSION` is unchanged, so no document
  needs regenerating. A repository pulling with an earlier CLI gets the same
  files without these fields. The census reports what the projection produced;
  `report.json` keeps its own job of naming what it could not express.
- **`spec-layer pull` can write components as Markdown.** Set
  `componentSpecsFormat: "md"` in `speclayer.json`, or pass
  `--component-format md` to `setup`, `init`, `pull`, or `show`, and
  `component-specs/<slug>.md` is written in place of `<slug>.yaml`, rendered
  from the published artifact by `componentMarkdown`. YAML stays the default
  and is unchanged byte for byte. Every library already published renders
  without a republish; the bundle and the proxy are untouched. Switching
  formats removes the other format's files, and the manifest records the
  format so a switch re-projects instead of reporting "Already up to date".
  `show component` follows the flag, then the config, then the last pull;
  `show foundation` refuses the flag. A component artifact that cannot be
  rendered fails the pull with one sentence before anything is written. The
  pull summary now names the format: "(3 YAML files)" or
  "(3 Markdown files)". The agent guide from `spec-layer skill` describes the
  page's headings when the pull wrote Markdown.

- **Copy for AI and the snapshot can write components as Markdown.** Settings
  now has tabs, Frames, Export and About, and Export holds **Component
  format**: YAML, the default, or Markdown. The choice is per user, like the
  frame theme. With Markdown, Copy for AI on the component screen and on a
  component's Library row copies the page `componentMarkdown` renders from the
  artifact the copy just built, the same projection `spec-layer pull
  --component-format md` runs, and the toast names the format: "Copied as
  YAML." or "Copied as Markdown.", followed by the same caveats as before. The
  snapshot download writes `components/<slug>.md`, and its `SKILL.md`
  describes the page's headings instead of YAML keys; `tokens/` and
  `fonts.json` are unchanged. The Publish screen's setup command and agent
  prompt add `--component-format md`, so a repository set up from them pulls
  Markdown too, and the download block says which format is in use with a way
  to Settings. Foundations copy and download as DTCG in both formats. YAML
  output is unchanged byte for byte. The Markdown setup command needs
  `spec-layer@0.10.0` on npm.

- **A component artifact can be rendered as Markdown.** `componentMarkdown` in
  `packages/extractor/src/v5/markdown.ts` projects a validated Component
  Context v5 artifact to a readable page: properties, anatomy, layout, token
  bindings, the Foundation dependency slice, unbound values and issues, with
  any AI-written prose marked as AI written. It is a projection like DTCG. It
  never feeds a hash, is never stored in a bundle, and nothing parses it back.
  An artifact with no component name is refused with an error rather than
  given a placeholder heading. An aliased token shows what it points at and
  what that resolves to (`Primitives/purple/500 @ Value (resolved: #6750a4)`),
  every step of a longer chain, or why it did not resolve; the Foundation's
  own findings, such as a text style whose weight disagrees with the token it
  is bound to, are listed under Tokens used as they are in the YAML.
  The CLI produces it with `--component-format md`, and the plugin when
  Settings is set to Markdown.

- **Foundation rows carry what the new frames draw.** A variable row now
  projects the code syntax Figma's variable settings define and the scale
  drawing its scopes call for; a text-style row projects letter spacing,
  paragraph spacing, case, decoration, and the token bound to each metric the
  specimen line names. Every existing variable and text-style document reads
  "Update available" once, and its change list names the new fields.

- **Number tokens are drawn to scale.** A spacing token shows a bar of its
  length, a radius token a square with that corner on it, a stroke token a
  rule of its thickness, an opacity token a swatch at that opacity over a
  checker, and type tokens an `Ag` sample at that size, line height or letter
  spacing, each above the value it already showed. A bar or a square too big
  for its cell is drawn as large as the cell allows and marked with a tick, so
  a drawing never quietly disagrees with the number beside it. Which drawing a
  token gets comes from its Figma scopes; a token with no scope, every scope,
  or a scope the plugin cannot draw keeps the plain value.

- **Effect styles are a foundation source.** Extraction plans an
  `Effect styles` unit beside `Text styles`, splitting by group past the same
  threshold, and projects each style as the layers its specimen card applies
  plus the token bound to each field those layers' lines actually name. A
  scoped Copy for AI target covers effect styles alone.

- **An Effect styles row on the Foundations screen.** It selects, copies and
  creates like the Text styles row, with its own glyph in the picker and in
  My Library. Its Copy for AI carries the `Effect styles` set and the
  collections its bound tokens need, and nothing else.

- **Effect styles get a document.** Each style casts its layers on a white
  card over a tinted pane, with a checkered backdrop behind a background
  blur so the blur is visible, and lists every layer under the name: type,
  offset, blur, spread and colour for shadows, and radius for blurs, each
  with a chip when bound to a token. Noise, texture and glass layers show
  their values with no chips. Hidden layers are listed and not applied; a
  layer the plugin does not know is listed as unsupported.

- **Foundation group descriptions come with a collection overview.** The one
  AI call that writes a line per colour group now also writes one paragraph
  about the whole collection, from its name, its mode names, and how many of
  its variables alias into each other collection, and nothing else. It is
  stored on the document beside the group lines, kept across Update, and
  drawn as one paragraph under the header band.

- **The component description reaches the document.** Extraction now carries
  the root component's Figma description and its documentation link URLs, the
  one human-authored signal a file has. The description is drawn as the Usage
  subtitle and the Overview body, so it enters the canvas drift hash. The
  links and the Figma file name travel with the copied brief and the v5
  context and are drawn nowhere, so they do not. This is the sanctioned
  `EXTRACTOR_VERSION` bump to `'3'`: every component doc built by `'2'` reads
  "Rebuild needed" once. The same bump makes canonical hashing order keys by
  code unit rather than locale, so a hash no longer depends on the machine
  that computed it.

- **Published libraries have a semantic version.** Every changed publish
  assigns one. The proxy diffs the stored bundle against the new one over
  Figma facts only (component properties, variant axes and options, states,
  anatomy parts, token bindings, layout and effect values, collections, modes,
  tokens and their per-mode values, styles) with the new Figma-free
  `libraryDiff` in the extractor, and derives the minimum bump: removing or
  renaming a structural entity is major, adding one is minor, everything else
  is patch. Prose, descriptions, diagnostics and export metadata never move
  it. The publisher may raise the bump and add a note, never lower it. The
  first version is 1.0.0, editable on the first publish. The proxy stores one
  record per version and the last ten bundles under `lib:<id>:versions` and
  `lib:<id>:bundle:<version>`, answers `dryRun: true` with the proposal
  without writing or spending quota, serves `GET /v1/libraries/:id/versions`,
  and adds `X-Library-Version` to publish and pull responses. Deploy the proxy
  before this plugin build.
- **Token bindings are diffed per variant.** The bundle now carries each
  component's variant list (`variants`, name and axis values beside the
  artifact), and `libraryDiff` expands both sides' bindings over the variants
  they share and compares cell by cell, the way the Library screen's own diff
  does. Adding a variant therefore reads as one added option, not as a
  removal and re-addition of every binding the minimizer re-expressed, and
  no longer forces a major bump. Bundles stored before this build have no
  variant list and diff by rule identity as before. Because the field is
  part of the bundle, the first publish of an existing library from this
  build registers one patch with no property changes.
- **Every doc frame carries a publish pill.** The header band of each
  component group frame and each Foundation card shows `v1.5.0 · Published`,
  `v1.5.0 · Changed since`, or `Not published`. Published means the doc's
  source drift hash matches the one taken at publish; a doc whose hash cannot
  be computed reads Changed since, never Published. The pill enters none of
  the hashes: it is skipped by the hand-edit check, absent from every drift
  projection, and never reaches the extractor. A rebuild carries the record
  forward.
- **The Publish screen proposes the next version.** Opening it runs a dry run
  and shows the next version with one line of why (`Minor: 1 addition`), a
  raise control with plain Patch, Minor, Major choices where a choice below
  the minimum is disabled and explains itself in a tooltip, a 500-character
  note, and on a first publish an editable first version. The current version
  is stated once, in the meta line. When the minimum is already major there is
  nothing to choose and no control is drawn. The publish button names the
  version it will create. A dry run that fails says the minimum will apply
  rather than guessing. A repaint from a choice keeps the scroll position.
- **A Version history pane.** Newest first, one row per version with its
  bump as a plain word (Major, Minor, Patch, First version) whose tooltip says
  what happened, the date, and the note. A disclosure opens one card of
  changes per component, and one for Foundations, with removals and renames
  first, then additions, then value changes, each a short sentence with the
  old value struck through beside the new one and the variant scope on a
  second line. A truncated list says so with the full counts.
- **The CLI prints the version.** `pull` prints `(v1.5.0, published <date>)`
  when the proxy reports a version, and the current form when it does not.
  `status` prints `Up to date (v1.5.0, published <date>).` when the local
  pull matches the remote, and `Behind: remote is v1.6.0, published <date>.
  Run spec-layer pull.` when it does not; `list` names it in its own header
  line (`Library <id>, v1.5.0, published <date>.`). `manifest.json` gains
  `version`. Pinned pulls are not yet available.
- **Reference names on foundation rows.** A variable whose Figma settings
  define a code syntax shows it as a chip under its name, one per platform,
  in the swatch list and in the table. Nothing is derived: a variable with no
  code syntax shows no chip.

### Changed

- **The published Foundation Context v5 schema pins its envelope, diagnostics
  and statistics.** `spec_layer`, each `diagnostics` entry and `statistics`
  were untyped objects, and an alias or missing value's `reason` was any
  string, while the Component Context schema pinned all of them. The
  Foundation schema now states the envelope field by field, lists the
  diagnostic codes and severities, types every statistic as a count, and
  lists both reason vocabularies; `validateLevel1` learns the two reason
  lists so the plugin's own check and the published schema keep agreeing.
  The same check gates `spec-layer pull`, which refuses a published
  Foundation that fails it and asks for a republish.
  `completeness.styles` documents why it is `partial` or `unavailable` for
  any file with a style, a partial read, or a scoped export. Every committed
  golden validates, including a real synthetic artifact carrying diagnostics
  and both style kinds. The tightened schema ships as Foundation Context
  **5.1.1**, because the website keeps every published schema version
  byte for byte: `spec-layer.com/schemas/foundation-context/5.1.0.json`
  stays as it was, and `v5.json` follows 5.1.1. The plugin now writes
  `schema_version: 5.1.1` into the envelope. The envelope sits outside
  `content_hash`, so no Foundation artifact's identity moves; a library
  bundle does hash it, so the first publish of an existing library from a
  plugin carrying this records one patch version with no listed changes. An
  artifact from a released plugin still says 5.1.0 and validates against
  the 5.1.0 download, not `v5.json`. `spec-layer pull` accepts both, since
  its check does not read the version. The site serves 5.1.1, and
  `npm run check:site-live`, which is not part of `npm run check`, proves it.
- **The repository gates cover what they claimed to.** `npm run typecheck`
  now compiles `packages/proxy/test` and `packages/cli/test`; both had type
  errors that vitest's type stripping hid, all in test code.
  The main-thread sandbox scan now knows the URL, fetch and abort classes,
  `crypto`, `performance`, `self` and the scheduler calls, catches a global
  used as a value or reached through `globalThis`, `self` or `window`
  (`globalThis` itself exists in the sandbox and passes), and runs from a
  checkout path with a space in it or through a symlink, which it had not.
  The sandbox and NUL scans each print one line when they pass, so a scan
  that never ran can no longer look like a clean one.
  The pre-commit hook recognises Spec Layer pull keys, npm tokens and
  Cloudflare token assignments, and `npm ci` now wires it into the clone.
  The NUL scan reads every tracked text file, including `.github/`, the root
  configs and the hook, not only `packages/` and `scripts/`.
- **The Foundations and Library empty states teach the next move.** Each gets
  an animated drawing in the same family as the component screen's (a file
  whose color, text, and effect slots fill after a refresh; a doc dropping
  into a folder and marked in sync), stilled under reduced motion. Their
  actions now match what can happen: an empty Foundations footer keeps only
  Refresh sources, since Copy all for AI would copy an empty document and
  Create docs could never run, and it adds a line sending a designer whose
  tokens live in a linked library to that library's file, because only local
  collections and styles are read. An empty Library drops its three
  zero-count filters and its "Up to date" button, which claimed a check that
  never ran, and offers Document a component and Document foundations
  instead. Publish stays, because it ships the file's foundations with or
  without docs.
- **The plugin's copy follows one style sheet.** Every customer-facing
  string was reviewed in context (974 of them, across the plugin window,
  toasts, canvas docs, layer names, and exported files), and about 390
  accepted changes are applied. The rules: the thing the plugin makes is
  "docs" ("documentation" is gone from the UI); Spec Layer's own help is the
  "guide"; the Pro key is the "license key" and a published library's key the
  "pull key"; the server is "Spec Layer", never "publish service", "license
  server", or "AI service"; metered AI is "AI writing" and "free AI writing
  uses"; the publish quota is "free publishes", because the first publish
  counts too; "free plan", never "free tier". The UI uses contractions and
  typographic apostrophes; canvas docs and exported files do not. No em or en
  dash is drawn anywhere, including empty cells, which now say why they are
  empty: "Unknown" for a missing Library age, "Always" for an unconditioned
  token binding, "No variant" for a missing matrix combination. Errors lead
  with the outcome, then the cause, then the fix, and every rate-limit error
  now reads "Couldn’t [action]. Too many requests in the last minute. Try
  again in a minute."

  Several strings were false and now match what the code does:
  - Create docs says **Replace docs** when the component already has a doc,
    because Create replaces it. The main thread answers whether one exists
    with a separate `selectionDoc` message after each selection, using the
    same lookup a render does, so the selection itself never waits.
  - Renewing Pro is on the **License** screen, not Settings; the errors that
    said Settings now say so.
  - The AI writing tooltip no longer tells Pro users that a draft uses a free
    use.
  - The Library row menu's **Remove connection** is **Delete this doc**, with
    a matching dialog and toast: the action deletes the doc's Section and
    everything in it.
  - The Detach dialog says the doc leaves the Library and can't be updated
    again. The hand-edit dialog no longer promises that writing-section text
    is kept in foundation docs, which have none.
  - "Foundation docs created" appeared only when nothing was created; that
    case now says "No docs were created" and why.
  - The hidden-layers tooltip says only the Anatomy section names the
    property that reveals each layer, which is the only section that does.
  - The patch tooltip on History no longer calls style changes a patch (see
    the version-bump change below).

  Behavior that changed with the copy:
  - AI-failure toasts are worded for the kind of build: a Library rebuild no
    longer says "the AI sections were left out" or "try again". Raw error
    text goes to the console instead of the toast. A Foundations license
    failure now marks the key inactive, as a component build already did.
  - Three "a build is still running" guards showed their toast twice; they
    show it once. The plugin window is titled "Spec Layer".
  - Progress phases stop on their last line instead of cycling back to the
    first during a slow build.
  - The License screen's **Retry** is **Check again** and re-checks the key,
    instead of switching to a state that showed a false "isn't connected"
    warning. The AI writing meter waits for a quota instead of showing
    "0 of 0 free uses left". A newly activated device is named with the date
    it was added.
  - Rotating the pull key asks for confirmation first on the device that
    holds it. The out-of-publishes error reads the limit from the server's
    quota headers instead of a hard-coded 10.
  - An empty file shows the Foundations empty state instead of "0 of 0
    included" and "Select sources to continue".
  - Library change lines put the subject first, one grammar with History
    ("State hover added"), and show Figma's own names for types instead of
    raw enums (`FLOAT`, `instanceSwap`, `FRAME`). History refetches when a
    304 arrives with nothing cached, instead of reporting a connection
    failure.
  - The variant picker labels a row whose properties are all off "All off",
    not "Default".
  - Canvas docs print units on type and effect metrics ("24px/32px"),
    explain unresolved values in plain words ("Not resolved: aliases form a
    loop"), and head the guidelines "Do and don’t".
  - Exported diagnostics, the skill zip's `SKILL.md`, and the agent guide
    from `spec-layer skill` say what was found, what it means for a consumer,
    and what was done about it. The Markdown projection no longer escapes
    text inside backticks. `spec-layer skill` reports a leftover `fonts.json`
    as well as the two folders.
  - Dead copy and the code behind it are removed: the Anatomy table view
    (diagram only now, and old doc links still parse), the Library's
    Reconnect path, the fallback progress labels, and unreachable error and
    status strings.

  Deploy and release notes: no `specContentHash`, `foundationContentHash`, or
  `semanticContentHash` golden moved, and `EXTRACTOR_VERSION` is unchanged.
  `libraryDiff` runs in the proxy, so its changes need a proxy deploy and
  apply only to versions published after it; stored versions keep their
  wording. That includes a semver change: removing or renaming a text or
  effect style is now a major change and adding one a minor, with a rename
  reported as its own change, so a publish that removes a style is pushed to
  a major version. Diagnostic and brief text rides in the published bundle,
  so each library whose diagnostics were reworded reports one change on its
  next publish. The License screen's **Contact support** still opens the
  homepage, because there is no support channel to point it at yet.

- **Stale docs are explained once, in a banner.** The Library no longer
  repeats the rebuild explanation under every "Rebuild needed" row. When any
  row needs a rebuild, a short banner above the filters ("Some docs are
  from an older plugin version") offers "Rebuild docs",
  which queues only those rows. The button's tooltip notes that Keyboard is
  rewritten when AI writing is on.
- **A real first screen when no component is selected.** The component
  screen's empty state now shows a small looping drawing of selecting a
  component and getting a doc (held still under `prefers-reduced-motion`), asks
  for a selection in one line, and offers "Document foundations" and "View library"
  as starts that need no selection. Until the main thread reports the first
  selection, the screen shows a skeleton instead, so opening the plugin on a
  selected component no longer flashes "No component selected".

- **One overview per collection.** The group-description call now sends one
  block per selected collection and asks for one overview per collection,
  so a build over several collections gives each document its own paragraph
  and a collection with no colour groups still gets one. The answer cap rises
  from 1600 tokens to 4000 in the same move: a truncated answer has no closing
  brace, so it parses as nothing and a build loses every description and every
  overview at once rather than one short paragraph. The prompt bytes, the cap
  and the cache key version all move (`prose:v3:groups:`), so the proxy has to
  be redeployed before a plugin built from this change can generate. The
  shipped 5.1.0 plugin's `prose:v1:groups:` request, cap included, is
  unchanged.
- **Text styles are shown, not tabulated.** Each style sets "The quick brown
  fox jumps over the lazy dog" in itself at its true size, wrapping to the
  column, with a line under it naming family, style, size over line height,
  letter spacing, paragraph spacing, and any case or decoration, and a chip
  for every metric bound to a token. The old three-column table is gone.
- **When to use and Do and don't now answer different questions.** The first
  live Button run wrote the same three rules under When not to use and again
  as DON'T cards, because the prompt asked for both without saying how they
  differ. The key instructions now say: When to use lists situations, never
  rules; When not to use lists situations where another control fits better,
  each phrased "For <situation>, use <alternative> instead" with the reason
  after a semicolon and never opening with "Do not"; the guidelines are about
  using the component once chosen, one topic per pair drawn from its options,
  states or text parts, the don't mirroring the do, and nothing repeated from
  When to use. The system prompt gains one rule, "Say each fact once", and
  the Text field exemplar demonstrates all of it: its When not to use bullets
  are situations with an alternative and its third guideline pair is a real
  mirror on Size. The Overview asks for a lede and at most one short
  paragraph that describes where the component appears, never one that
  argues; the first Pill Action run wrote three paragraphs, the last of them
  the model's own reasoning. The prompt bytes change, so the proxy must be
  redeployed before a build with this change can generate; nothing shipped
  is affected.
- **AI writing is one structured call per component, written by the model
  your plan proves.** The prompt is rewritten around the Docs 2.0 sections:
  the model sees the display name, the designer's description as an
  authoritative statement, the anatomy with part kinds, option axes apart
  from the state axis, and returns one JSON object whose every name is
  checked against the component before anything is drawn. A Pro license
  writes with Claude Sonnet 5; the free plan writes with Claude Haiku 4.5.
  The proxy assigns the model from the tier it proves, so the plugin never
  asks for one, and a draft written for one tier is never served to the
  other. The system prompt and the one exemplar sit behind a prompt-cache
  breakpoint. Deploy the proxy before this plugin build; the proxy keeps
  serving the previous plugin until then.

- **Component documents read as authored pages.** The three frames carry a
  reading order (Usage, Specifications, Accessibility) and unequal roles. Usage
  gains a When to use and When not to use pair, and Do and Don't as paired
  cards of equal height, the Do side on a faint green tint and the Don't side
  on red. The header subtitle is the component's own Figma
  description when it has one and the AI opening line otherwise, so the
  designer's words lead the page and the AI lede stays in the Overview.
  Specifications gains a Properties table (replacing
  Configuration). Accessibility
  gains a Keyboard table and a Pointer and touch section. Titles capitalise a
  lowercase component name, anatomy parts read as words, and user-authored
  matrix labels render as typed. Instances render at true size everywhere;
  each anatomy part is outlined where it draws and its pin's leader ends on
  that outline, pins fan out with elbow leaders when parts crowd, and a
  component wider than the column says "Shown at N%". The Variants and
  States matrices never shrink a preview: cells widen to the widest variant,
  fewer sit per band, and a component too wide for any cell gets one axis
  value per band with a slot spanning the column; the frame widens for the
  widest variant first. Prose spans the content column, like the tables
  beside it, and code spans render without backticks. A section with nothing to show is omitted,
  and the result message says which and why.

- Measurements render the component at true size. A component wider than the
  column is scaled down to fit and the diagram says by how much. Dimension
  rails nudge overlapping labels apart instead of stacking them, and the
  dimensional token bindings (gap, padding, radius, border width) are listed
  in a table under it; colour and typography bindings stay in the Tokens
  section.

- **Empty sections are left out, and the result says so.** A section with
  nothing to show, or an AI section when AI writing is off, is not drawn. No
  "To be written." or "None." appears on canvas. The result message reads,
  for example, "Created 3 frames. Left out Keyboard: nothing to show. Left
  out When to use: AI writing is off." The message counts the frames it
  created or replaced. Updating a document from the Library reports left-out
  sections the same way. A Library row that needs a rebuild now says that
  frames are rebuilt in the new layout and written sections are kept. Stored
  prose moves to a structured shape;
  a document written by an earlier build upgrades on read, and its keyboard
  bullets that open with a key become table rows. That upgrade retires the v1
  `designConsiderations` field, which no section ever rendered, so the copied
  YAML brief no longer carries its optional `design_considerations` key.

- **Rebuilding a document written by an earlier version fills in what the
  old prompt could not.** When AI writing is on and the document itself was
  built with it on, a Library rebuild asks the model only for the sections the
  stored prose leaves empty, and rewrites Keyboard, whose old bullet form does
  not carry over cleanly. A document built without AI writing is rebuilt
  without it. Your written sections are kept. The Library row says so, and if
  your AI allowance runs out part-way it says that too rather than reporting a
  clean rebuild.
- **Registry lookups are issued together, output unchanged.** The Library,
  publish, and build paths look up every documented section at once instead
  of one round trip per section, with the same results in the same order.
- **A doc build reads each variable collection and each previewed node
  once.** Every placed instance asked Figma for its component's collections
  again, one after another, and the frame-width pass read every matrix cell
  that the matrix then read a second time to instance it. Both now go
  through a cache that lives for one build, and a component's collections
  are read together. Same documents, fewer round trips on large matrices.
- **Repainting pills uses native Figma filtering, output unchanged.** The pill
  repaint now uses `findAllWithCriteria` so Figma filters frames by pluginData
  key natively, instead of evaluating a predicate once per node across the bridge.

### Removed

- **The legacy foundation YAML brief and the component brief's unused
  foundation option.** Neither had a shipping caller, and no shipped output
  changes.

- **Successful generations and publishes cost one Durable Object hop fewer.**
  The commit returns the quota snapshot the response headers need, so the
  proxy no longer calls back for it. Refusals are unchanged, and every
  response carries the same headers and body as before.

- **Pull streams the bundle, understands `If-None-Match` lists, and says
  `no-store`.** The Worker passes the stored bytes through as a stream instead
  of reading them into a string first, a conditional request may send several
  or weak entity tags, and every pull and versions answer, the 401, 404 and
  429 errors included, carries `Cache-Control: private, no-store`.

- **The proxy's in-isolate rate limiters hold ten thousand keys for each
  surface that shares them** instead of ten thousand in total across the
  routes that share one map, so ordinary traffic on one route no longer uses
  up the room the others need. The map is still shared, so a flood from
  enough distinct addresses can still fill it.

### Fixed

- **`setup` says what survived a failed pull.** The config, the ignore entry,
  and the key are written before the pull, so a network or key failure left a
  complete setup with an error as the last line. When the fetch failed on the
  network, timed out, or got a 5xx, it now ends with `Setup is stored. Run
  spec-layer pull to retry.` After any other failure, such as a revoked key
  or an unpublished library, it adds nothing, since a bare retry cannot help
  and the error above already says what to do.
- **The CLI names the Publish screen.** Four messages and two README lines
  sent the reader to a "Library screen" for the setup command and for key
  rotation; both live on the plugin's Publish screen, which `tools` already
  named. Every surface now agrees.
- **`setup` states the cause git confirmed when the key file stays
  unignored.** It guessed "most likely already tracked" and named `git rm
  --cached`. It now asks `git ls-files --error-unmatch`, gives that command
  only when the file is tracked, and otherwise points at a re-including `!`
  rule.
- **`spec-layer skill --install` refuses a shared file with one marker.** An
  `AGENTS.md` or `GEMINI.md` holding `<!-- spec-layer:begin -->` without its
  end marker got a second block appended, and the next run replaced everything
  from the first marker to the new end, deleting the text in between. The file
  is now left untouched, and the command says both markers must be present,
  in order, or both absent.
- **A malformed `manifest.json` reads as no pull.** The file was cast to the
  manifest type without a check, so a hand-edited or truncated manifest could
  make `list` print `undefined` cells or `pull` compare a hash that was not a
  string. Every command now reports `No local pull found. Run spec-layer
  pull.`, and the next pull rewrites the file. Each optional field a later
  read uses is checked too when present, so an `outputs` that is not a list
  or a `componentSpecsDir` that is not a string reads the same way instead of
  crashing `pull`; every shape an earlier CLI wrote still reads.
- **`--id` is checked against the shape the plugin issues.** `init`, `setup`,
  `pull`, and `status` refuse an `--id` that is not `lib_` followed by 24 hex
  characters, with one sentence, before writing `speclayer.json` or the key
  and before any request. The sentence never repeats the value, so a pull key
  swapped into `--id` stays out of the terminal, CI logs, and the request URL,
  and a value starting with `sl_` is pointed at `--key`. `pull --id sl_...`
  used to print the key in full when a stored key belonged to another
  library. An id read from `speclayer.json` is not checked, since earlier
  versions wrote it unchecked. On the wire the id is URL-encoded, so a stray
  slash cannot change the request path.
- **`spec-layer pull` no longer deletes a directory it did not create.** The
  record was staged in a fixed `.speclayer.partial`, which the pull removed
  recursively first, whatever was there. Staging now happens in a fresh
  `.speclayer.partial-XXXXXX` made by that run, so only that run's own
  directory is ever removed.
- **A 304 the CLI did not ask for is an error.** `spec-layer pull` sends the
  last pull's hash only when every file that pull wrote is still on disk and
  would be written the same way again. A server that answered 304 to a request
  carrying no hash was reported as `Already up to date` with nothing on disk to
  be up to date. It now exits 1, says nothing was written, and says that files
  from an earlier pull, if any, are unchanged.
- **A stalled server no longer hangs `spec-layer pull` or `status`.** Every
  request now carries a 30 second timeout that covers the headers and the
  body, and a timeout is reported as `<api> did not finish answering within
  30 seconds.`, which is true whether the server never answered or a slow
  body was still arriving. The limit is fixed, so a bundle that takes longer
  than 30 seconds to download fails. A response body that cannot be read is
  reported in one sentence too; it used to escape as a stack trace.
- **`spec-layer` refuses an output directory it would have mishandled.** An
  absolute `--out` was joined under the working directory and written there
  while every message named the absolute path; `--out` that names a file
  surfaced a raw `ENOTDIR`; and a directory whose name merely begins with two
  dots (`..cache`) was refused as a parent. `pull`, `setup`, `init`,
  `status`, `list`, `show`, and `skill` now refuse an absolute path, `.`, or a
  parent with one sentence before touching the network or writing
  `speclayer.json`, and `..cache` is accepted. A path that is a file is
  refused in one sentence too, but only when the pull writes, which is after
  the fetch, and for `setup` after `speclayer.json` and the key are written;
  `status`, `list`, `show`, and `skill` only read, and report no local pull
  there. The same rule applies to `componentSpecsDir` and
  `outputs[].path`, which share the check. A refusal names `--out` or
  `speclayer.json` `"outDir"`, whichever the value came from. An output
  directory that is a symbolic link is now refused when the pull writes, with
  a sentence that says it is a link: 0.10.0 followed the link and then
  replaced it with a real directory, and the swap cannot write through one.
  Point the output directory at a real directory, or replace the link with
  the directory it points to.
- **`--api` and `SPEC_LAYER_API` must be https.** The pull key travels in the
  Authorization header of every request, and a plain `http://` origin sent it
  in the clear. Only `localhost`, `127.0.0.1`, and `[::1]` may use http, for a
  local proxy build. The refusal names `--api` or `SPEC_LAYER_API`, whichever
  held the value.
- **An Anthropic call that hangs is cut off before its reservation expires.**
  The proxy aborts the upstream call at 150 seconds and answers
  `502 upstream_timeout` with nothing charged; the reservation window is now
  180 seconds, so a generation can no longer outlive its reservation and let a
  retry pay twice for one answer. An answer whose body fails to arrive for
  any other reason still answers 500, and now frees its reservation too, so
  a retry runs at once instead of answering `409 generation_pending` for three
  minutes. Every proxy log line now carries the
  request's ray id and route, and an upstream error carries Anthropic's
  request id.
- **Publishes from one identity no longer race a library or the library
  ceiling.** A changed publish holds a per-library lock in the publisher's
  quota object until its writes commit, and that object checks the library
  state the publish read, the older of its meta and its version log, against
  the last one it saw written. A concurrent
  changed publish, or one that read the library before another publish
  finished, answers `409 publish_pending` instead of assigning the same
  version, dropping the other publish from the version history, or leaving
  the meta and bundle from different writers. A publish's `publishedAt` is
  taken after those reads and always lands after the state it read, so a
  Worker whose clock runs behind cannot move the library back in time, and a
  publish that fails after writing its meta still records it, so a stale read
  is refused as if that publish had finished. A create records the same state,
  so a new library's first update is checked too. The library ceiling is counted
  in that same object, so two concurrent creates no longer both pass an
  eventually consistent KV listing, and a create is counted even when its
  writes take longer than its reservation lives. Publishes under two
  different identities, and a publish that runs past its three-minute
  reservation, are not covered; the proxy README lists these limits. When the refused create's
  library has not reached the listing yet, `library_limit.existing` is
  `null`. A create refused only because another create by the same identity
  is still in flight answers `409 publish_pending`, since that one may yet
  fail.
- **The proxy answers from one origin.** `workers_dev` is off, so the
  `workers.dev` hostname that the zone's license rate rule never covered no
  longer serves the Worker; `api.spec-layer.com` is the only origin. Workers
  observability is on with every invocation sampled.
- **Oversized bodies are refused as they stream in.** Publish and prose read
  the request in chunks and stop at the first byte over the cap instead of
  buffering the whole body first when no `Content-Length` was sent. The 413's
  `size` is the declared length when there is one, else the byte count at the
  cut.
- **A busy identity's quota state no longer grows into one oversized Durable
  Object value.** Each cached response now sits under its own storage key
  beside a small counter record, the newest 500 are retained, and a record
  written before the split is migrated the first time it is read. Before, a
  Pro identity with a day of generations could push the single value past
  the storage limit and get a 500 on every quota operation until entries
  aged out. Rolling the proxy back past this change breaks cached replays
  for up to 24 hours while counters are unaffected, so a fix should roll
  forward.
- **The Library says so when it could not read this file's docs, and
  recovers, and so does search.** A failed read used to leave the Library
  spinning with Refresh and Update disabled for the rest of the session,
  while the search palette kept saying "No component docs yet" or "No
  matches", as if the read had actually finished. The Library now says the
  read failed and offers Refresh, which works again. If an earlier read had
  already listed docs, those rows stay on screen, marked as not checked,
  with a banner saying they may be out of date. When a scan stops partway
  through instead of failing outright, the rows it did collect stay visible
  with a note that the list may be missing some docs, and a stale note of
  that kind no longer sits under a fresh failure banner from a later
  attempt. The same honesty reaches every corner of the screen a partial or
  failed read touches: the Updates and In sync filters stop claiming an
  empty subset is certain ("None found in what could be read" replaces "No
  updates waiting" or "No docs in sync" while either condition holds), and
  both "Rebuild docs" and "Update all docs" refuse to run and drop their
  claims of certainty ("Up to date" included) over a list a failed re-read
  or an incomplete scan cannot vouch for, until a complete read clears
  them. The search palette says the read failed when it found no docs at
  all, and opening it retries a failed read instead of repeating the same
  failure for the rest of the session. When a failed or partial read did
  collect some docs and a query matches none of them, it says so ("No
  matches in the docs that could be read") rather than claiming the whole
  file was searched, and an empty recent list before typing says "No
  component docs in what could be read" rather than "No component docs
  yet".
- **Copy for AI's manual-copy dialog is styled.** When the clipboard is
  blocked, the text appears in a proper dialog on the shared overlay, with
  Escape to close, Tab kept inside, and focus returned to the button that
  opened it. It used to render unstyled below the plugin and scroll the
  panel away. A second copy that also falls back now replaces the dialog
  already on screen instead of stacking a second one underneath it, and a
  caveat notice is now part of what a screen reader announces about the
  dialog, not just body text next to it.
- **A DTCG token that is also a group is omitted and reported, in either
  order.** A variable named `color/red` beside `color/red/dark` used to come
  out differently depending on which Figma listed first: either `dark` was
  written inside the `red` token's own object, or the `red` token replaced
  the group and `dark` vanished, with nothing in the report either way. The
  token at the group path is now omitted whichever order the file lists them
  in, and `report.json` names it under `path_collision` with
  `details.reason: "group"`; its values stay in `spec-layer.meta.json`. The
  entry is an error, so `spec-layer pull --strict` fails on a library that
  has one. A style whose path is also a group of other styles, such as
  `Body` beside `Body/Regular`, gets the same treatment. Nothing here touches
  a content hash.

- **A DTCG reference is written only into a file where it resolves.** An
  alias writes nothing in a mode, and is reported `target_omitted`, when its
  target has no value in that mode's file or, for a target in another
  collection, lacks one in any mode of that collection, since a resolver can
  select any of them. That covers an alias two or more hops from an omitted
  token, and one whose target has no value in a single mode; both used to
  write a reference that did not resolve. A style bound to such a token
  writes its resolved value and reports `binding_dropped`, as it already did
  for an omitted one. A token that ends up with no value in any mode, for
  any reason, is now marked `omitted` in `spec-layer.meta.json` with its
  values and counted as omitted in the census, like every other omitted
  token. Nothing here touches a content hash.

- **`report.json` is the same whatever order the file lists its tokens.**
  Tokens that share a DTCG path or a code syntax identifier are listed by
  id, and entries that tie on path, code and mode are ordered by their
  details.

- **Copy for AI on a component no longer fails on a Foundation whose default
  mode is undeclared.** The component copy read the token's value under the
  collection's `default_mode_id` and crashed when that mode did not exist;
  the Foundation's own `UNRESOLVED_REFERENCE` finding is carried instead.

- **A style bound to an unscoped number no longer reports drift against
  itself.** A Figma variable with no unit-pinning scope is a bare number in
  the Foundation artifact, while a text style's font size or an effect's
  blur is always a pixel dimension. Comparing the two whole made every such
  binding a `STYLE_BINDING_DRIFT` warning, in every artifact and every
  `report.json` a pull wrote. The check now compares the number when one
  side states no unit, the same rule the Level 2 chain replay already
  applied, and still reports two different numbers or two different units.
  `content_hash` is unchanged: diagnostics are outside it.

- **A multi-line description whose first line begins with a space no longer
  breaks the YAML.** The emitter wrote a literal block scalar without an
  indentation indicator, so a parser took that line's leading spaces as the
  block's indentation and the next line ended the block early: one such
  description made the whole copied brief, the published artifact and the
  pulled file unparseable, and a description whose every line was indented
  parsed with its indentation silently stripped. The emitter now writes the
  indicator (`|2-`) exactly when the first non-empty line begins with a
  space, which is the rule js-yaml's own writer follows; every other string
  is emitted byte for byte as before.
- **Renaming a token no longer floods the version log.** The per-variant
  binding comparison behind Publish compared token display names, so
  renaming one token reported `binding changed` on every component and
  variant bound to it, on top of the one `token renamed` change the
  foundation diff already reports. Bindings are now compared by the token's
  source id and rendered by name, so a rename is one major change and a real
  rebinding reads exactly as before.
- **An oversized first version is refused before it can wedge a library.**
  `isSemver` accepted any run of digits, and a 22-digit number came back from
  the next bump as `1e+21.0.0`, which no later check accepted, so that
  library could never publish again. Each of the three numbers must now fit a
  safe integer, and a bump that would leave that range is refused rather than
  written. A new version with a leading zero, such as `01.0.0`, is refused
  too, as semver requires. A library already stored at such a version still
  publishes: its next bump drops the zero, so `01.0.0` plus a patch becomes
  `1.0.1`. The proxy and the plugin's first-version field already call the
  same check, so both refuse the same strings.
- **The Tokens table keeps a hardcoded value on each of two same-named
  layers.** Unbound values were deduplicated by layer name and property, so
  when two layers in different branches shared a name (two `Label` texts,
  say) the second one's hardcoded fill, padding, gap or radius was dropped
  from the table. Values are now keyed by the layer's path, as token bindings
  and gaps already are. The canvas drift hash never covered these rows, so no
  document reports an update.
- **Publish and the snapshot download refuse a file with nothing in it.** The
  proxy accepts an empty bundle, so a file with no local variables or styles
  and no component docs used to publish anyway: a first publish created a
  library and a pull key and spent the free plan's one library, and a
  republish replaced what developers pull with nothing. The plugin now stops
  before any network call and says why. A failed variable read, which also
  arrives empty, gets its own message instead of being told to add
  variables. Foundation docs are still not required: publish reads the
  file's variables and styles directly.
- **File names and device names are capped before they are stored or
  forwarded.** A library's recorded `fileName` is cut to 256 characters and a
  license activation's `instanceName` to 64; the published bundle bytes are
  untouched.
- **Publish errors show above the Publish button.** They were the last line
  of the scrolling body, so on a library with setup blocks every error sat
  below the fold, out of sight of the button that caused it. They now float
  in the footer's progress slot as a danger banner, announced as an alert,
  and the body gains room to scroll its last control clear of it.
- **"Update all docs" now rebuilds docs made by an earlier version.** The
  button counted "Rebuild needed" rows toward the Updates filter and stayed
  enabled for them, but only queued "Update available" rows, so a Library
  whose only drift was a stale version offered a button that did nothing. It
  now queues both, and each row keeps its own intent (a rebuild still tops up
  the AI sections an older prompt could not write).
- **The component screen fills the panel when nothing is selected.** With the
  page header hidden, the scroll region auto-placed into the header's
  content-sized grid row and took about half the panel. The scroll region and
  footer are now pinned to their rows.
- **Running out of AI uses is said plainly.** A build with the free allowance
  used up listed every AI section as "Left out Overview: nothing to show.",
  blaming the component for what was the allowance. It now says "You've used
  all 10 free AI uses this month, so the AI sections were left out. Your uses
  reset on Oct 1.", with the limit and date taken from the proxy's last quota
  snapshot and left out when that snapshot lacks them, and drops the per
  section lines for AI sections. Deterministic omissions are still listed. A
  Library rebuild says "sections that needed AI were left empty", because it
  keeps the prose the document already had, and a Foundations build says "the
  AI descriptions were left out" in place of "AI descriptions were skipped.
  Your monthly AI allowance is used up."
- **The atom notice lines up with the rows below it.** The component screen's
  scroll region has no side padding, and every row carries its own inset
  except the atom notice, which ran edge to edge and touched the AI writing
  row. It now takes the same inset and gap, and its copy is shorter: "Atom
  component. Usually part of larger ones, but you can document it on its own."

- **A Pro generation no longer fails on Sonnet 5's thinking block.** Sonnet 5
  thinks before it answers unless told not to, and the thinking arrives as a
  leading `thinking` content block ahead of the text. The client read the
  first block only, so the very first Pro generation after the proxy began
  assigning Sonnet 5 ended with "AI didn't run (Unexpected Claude API response
  shape ...)" and every AI section left out. The client now reads the first
  block that carries text. Haiku 4.5 answers with the text block first, so
  free generations were never affected. This is the gap the release checklist
  named: no repository test can reach the live model's response shape, and
  the one live call that would have caught it had not been made.
- **A radius bound on any corner no longer reads as a hardcoded gap.** The gap
  check looked only at `cornerRadius` and `topLeftRadius`, so a radius bound
  on another corner was reported as unbound while the raw-value table
  correctly showed no raw value. Both now share one binding set. Gaps are in
  the canvas hash, so this rides the version 3 rebuild.

- **A dimension token that aliases a number token no longer projects an
  invalid CSS value.** DTCG requires a referencing token's `$type` to equal
  its alias target's, but the DTCG projection decided each token's type from
  whichever token's own scope was asking: a CORNER_RADIUS-scoped token
  aliasing an unscoped primitive (`Mapped Radius.rd-sm` -> `Foundation.radius.300`
  on a real pull) wrote `{"$type": "dimension", "$value": "{Foundation.radius.300}"}`
  next to a target the projection itself wrote as `$type: "number"`. The CSS
  generator trusted the declared type and emitted `--rd-sm: var(--radius-300)`
  against `--radius-300: 8`, so `border-radius: var(--rd-sm)` resolved to the
  unitless `8` and was silently dropped by the browser -- a real component
  built from the pull rendered with no radius, no padding, and no height. The
  projection now re-derives the alias target's own type independently (from
  its own literal, not the alias owner's already-scoped snapshot) and, when
  the two disagree, reports `alias_type_mismatch` at `error` severity and
  writes the token's own resolved literal instead of the unsound reference.
  The literal was never invented: it is the same resolved value
  `spec-layer.meta.json` already carried for the token. That sidecar now
  describes the repair truthfully too: a repaired token's `transform` names
  its literal's own rule rather than `alias`, and it carries no `resolved`
  snapshot, since both were only ever meaningful for a surviving reference.
  One thing this entry cannot promise about that exact token pair: under
  `spec-layer pull`, where the usage-derived units below also run, nothing is
  reported for it. `Mapped Radius.rd-sm`'s CORNER_RADIUS scope is precisely
  the evidence that gives `Foundation.radius.300` a `px` unit of its own, so
  the target projects as a `dimension` too, the two types agree, and the
  reference survives carrying a real length. That is the better outcome of the
  two and is deliberate, but it means a repository on the current CLI will
  find no `alias_type_mismatch` in `tokens/report.json` for it. The repair
  still fires wherever the derivation does not: a target whose usage evidence
  its own guardrails refuted, or a projection run without the bundle (the
  clipboard's `foundationDtcgDocument`, which holds no components).

- **An existing repository now receives a CLI upgrade, instead of being told
  it is already up to date.** `spec-layer pull` asks the server for a 304 by
  sending the last pull's bundle hash, and everything the CLI projects -- the
  DTCG token files, `tokens/report.json`, each `outputs/<id>.report.json`,
  `fonts.json`, the generated CSS and its headers -- is computed here, not
  inside the bundle. A release that changes any of it changes what a pull
  writes from bytes that never moved, so a repository that pulled on 0.7.x and
  upgraded to collect the fixes above got `Already up to date`, kept last
  release's files, and had its severity summary read off the previous
  release's reports. The freshness comparison now includes the CLI's own
  version, recorded in `manifest.json` as `cliVersion`: a manifest written by
  a different CLI, or by one old enough to carry no version at all, re-projects
  rather than being served a 304. The publisher's `extractorVersion` needs no
  clause of its own, because it travels inside the bundle and a bump moves the
  bundle hash. The existence half of the same check grew to match what
  `printReportSummary` and `--strict` actually read on a cached pull: it
  covered `outputs/<id>.map.json` and the files `index.css` imports, and now
  covers both report files and `fonts.json` too, so a developer who deletes
  one gets it back instead of a 304 that leaves the next run's summary reading
  a file that is not there. The docblock claiming the old behaviour is
  corrected, and the generated skill's "`fonts.json` is missing, run
  `npx spec-layer pull` again" is now an instruction that can succeed.

- **A component's copied YAML now says what a diagnostic found, not just how
  many.** Both the canonical Foundation Context v5 artifact and a component's
  own reference diagnostics already carry this, fully formed -- codes,
  severities, entity ids, structured `details`, and a human message -- but
  every projection collapsed it to a count: `issue_counts: { warning: {
  STYLE_BINDING_DRIFT: 1 } }`. On a real pull, five component YAMLs each
  carried a bare `issue_counts: { error: { UNRESOLVED_REFERENCE: N } }` with
  no path, no property, and no message anywhere in the file: ten
  error-severity findings reported as bare integers. `foundationAiContext` now
  renders `STYLE_BINDING_DRIFT`, `UNIT_METADATA_UNAVAILABLE`, and
  `UNRESOLVED_REFERENCE` -- the codes it can turn into a specific, actionable
  sentence -- into `validation` rows (kebab-case `id`, matching the existing
  `unbound-value` vocabulary), each naming the entity it is about, both sides
  of a style/token drift (a colour's alpha included, never just its hex, so
  two snapshots that drift only in alpha are never rendered as the same
  colour twice), or the scopes that leave a number's unit unstated. A
  component's own `UNRESOLVED_REFERENCE`/`INCONSISTENT_REFERENCE` diagnostics
  get the same treatment straight into the component's top-level `validation`,
  naming the specific reference (its human name where the diagnostic carries
  one) rather than only the component as a whole. A code outside that map
  stays summarized in `issue_counts` only, deliberately: a generic fallback
  message would be worse than a bare count. Because `foundationAiContext` also
  builds the Foundation dependency slice nested inside a component's own copy
  (`references.foundation`), `componentAiContext` carries those rows through
  into that slice too, so a Foundation-level finding reaches the one file a
  developer actually has open. `issue_counts` is unchanged at both levels and
  stays alongside the rows as a summary. Confined to the AI profile plus the
  component artifact's own (already schema-declared, unhashed) `validation`
  field: no canonical schema change, no content hash moved, `EXTRACTOR_VERSION`
  (`'2'`) untouched.
- **Two more prose regexes are linear.** The v1 to v2 prose upgrade read a
  variants-guide bullet and a markdown heading with regexes whose tails
  (`\s*:?\s*(.*)$` and `\s+(.+)$`) could share one run of spaces several
  ways, so a long enough line of model output ran them in polynomial time.
  Both are now a prefix match and a slice, `variantBullet` and `headingText`
  in `packages/extractor/src/prose/v2.ts`, with the old regexes kept as
  executable oracles in `redos.test.ts`. Output is unchanged for every line
  the upgrade can pass them. Closes CodeQL alerts 65 and 66
  (`js/polynomial-redos`).
- **A Library refresh that fails part-way shows what it read.** The main
  thread's Library scan had no failure reply, so one throw (an unloaded page
  under dynamic page access, a Section whose plugin data could not be read)
  left the Library spinning with Refresh and Update disabled for the rest of
  the session. The scan now returns what it read: rows collected before the
  failure are posted as the Library, marked as partial so the panel says the
  list may be missing some docs. A failure with no rows now gets a
  `libraryError` reply instead of no reply at all, and the panel shows it as
  a failed read with Refresh available. The registry self-heal runs only
  after a complete scan, so a failed one can no longer prune docs it never
  reached. A registry read that is rejected rather than empty is no longer pruned
  either, for the same reason. A source read that is rejected rather than
  empty (usually an unloaded page) no longer marks the row **Source
  missing**, matching what a failed Foundation read already did. Detach and
  Delete reply even when the registry write fails.
- **Library, Foundation docs and the change list read the file without
  per-variable publish status.** Every foundation read asked Figma for each
  variable's, collection's and style's publish status, one call each, and
  the Library scan, Create docs, Update docs and the change-list read all
  did it although none of them shows or exports it (only Copy for AI and
  Publish do, and they still read it). On a large file that is a lot of
  calls saved on every read. The change list for a drifted Foundation row now
  compares against the read the Library badge came from instead of reading
  the file again, so the list and the badge can no longer describe two
  different moments.
- **Rebuilding a doc on another page no longer empties the component
  screen.** Placing a rebuilt Section switches pages, and Figma reports the
  destination page's empty selection as a selection change; the plugin
  posted it and the panel showed "select a component" right after
  "Updated". Selection changes during a build are no longer posted. The
  same gate now covers both frame families, so a component build and a
  Foundation build can no longer interleave over the shared theme state.
- **Selecting a different component while a build runs is no longer lost.**
  A real selection made mid-build was swallowed along with the build's own
  page-hop noise, so the component screen and Copy for AI kept acting on
  whatever was selected before the build started. The plugin now replays
  that selection once the build finishes, unless it turns out to be nothing
  new or just the build's own generated doc coming into view.
- **Updating a Foundation doc from Library no longer strands you on its
  page, or shows a stray selection from it.** Update rebuilds the doc on
  whatever page it lives on and never returned to yours, so a leftover
  selection there could replay as if you had chosen it, and a component you
  actually picked on your own page could be missed. The canvas now returns
  to your page before the plugin reports the doc as updated, so Update all
  moves on to its next doc only once you are back. Clearing your selection
  during any of these builds is also no longer mistaken for the build's own
  generated content and is replayed correctly.
- **A Foundation build that fails part-way cleans up after itself.** The
  frame builder appended its card to the page before anything could go
  wrong and removed nothing on a throw, and the two build handlers could
  throw between placing a new Section and registering it. Either left a
  visible, unlinked duplicate beside the doc it was replacing, invisible to
  Library. The builder now removes its card and Section on failure, as the
  component builder already did, and the handlers remove a Section they had
  not yet handed to the registry. Once the old doc is gone the new one is
  kept, whatever fails after that.
- **A setting that cannot be saved on this device says so.** Saving the
  license key, the AI writing switch, the export format, the brand theme or
  a new library's pull key could fail silently when Figma's per-device
  storage refused the write; the plugin now shows a toast and keeps the
  value for the session. A library's id is recorded in the file even when
  its pull key could not be stored, so the next publish updates that
  library instead of creating another.
- **Foundation docs wrap their long text.** A code-syntax chip, a footer
  note listing omitted modes, and a block label carrying a long mode name
  each ran past the card edge and were clipped. Chips are capped at their
  column, notes take the same measure as the contrast notes, and labels
  wrap at it. The text itself is unchanged, so no existing doc reports an
  update for this.
- **A queued rebuild stays a rebuild.** Opening the Library while "Rebuild
  docs" or "Update all docs" was running re-read the file and cleared the
  per-row state the run was started from, so the remaining older-version
  docs were updated without the AI top-up the banner promised. Each queued
  row now carries its intent from the start, and navigating to the Library
  during a run no longer re-reads the file.
- **"Up to date" waits for the checks.** The Library footer said "Up to
  date" while source checks were still running and when a doc's source was
  missing. It now says "Checking…" until every check lands and "Nothing to
  update" when a source is missing.
- **Foundations "Create docs" spends no AI use with AI writing off.** The
  build asked the model for group descriptions whenever an identity existed,
  contradicting the switch's own help text. It now checks the switch first.
- **Publish shows a neutral status until it knows the file, and waits to
  offer an action.** Opening Publish before the file's stored library id had
  been read showed "Not published" and a first-version field for a file that
  was published, with the Publish button already enabled and reading "Publish
  library" directly under both: a first-publish claim about a file that might
  already be one. The pill, the version block, and now the button all read
  "Checking…" (the button disabled) until the identity arrives, and the
  screen asks again each time Publish is opened while it is still unknown, so
  a lost or late reply gets another chance instead of leaving the pane
  waiting forever. A snapshot download started before the identity arrived,
  or one that failed, keeps the file's library when the identity lands
  rather than dropping it, which read as "Not published" and offered a
  first publish for a file that was already published.
- **Reopening Publish reuses this session's version check.** Every open
  re-read every component and asked the server what changed. The screen now
  keeps the answer it already has, and refreshes it on its own after a doc is
  created, updated, or rebuilt (including a component or Foundation build
  that fails partway, since some docs may already have landed), detached, or
  removed, after a Library update batch, and after the file's publish
  identity changes, so the version and change count shown stay honest about
  what this session has actually seen. A change that lands while a check or
  a publish is already in progress is caught too: the stale answer is
  discarded rather than shown as current, a publish that goes through anyway
  keeps its real result but drops the version guess that no longer applies,
  and a publish refused as too small a change keeps the refusal but not the
  next version it named. "Check again", beside "Version history", stays on
  screen and reachable by keyboard even while it is doing nothing, and is
  for a variable, style, or layer changed straight on the canvas, which none
  of the above can see. The note under the version
  now says whether it reflects a check ("Checked earlier in this session")
  or the publish that was just made ("This reflects what you just
  published"), instead of one claim that did not fit either.
- **The snapshot download no longer races its own cleanup.** The blob URL
  was revoked in the same tick as the click, which some browsers treat as
  a cancelled save. It is now revoked a minute later.
- **Publish recovers when a doc cannot be built into the library.** A doc
  the library could not be built from left Publish stuck on "Checking…" or
  "Publishing…", with every Publish action ignored until the plugin was
  reopened. A version check that hits one now says it couldn't check what
  changed, and a publish says nothing was published, with the error's own
  text after it in parentheses; both can be tried again straight away.
- **Source checks no longer repaint the whole Library.** In the All view,
  each check that lands redraws only its row, the counts, and the footer,
  and focus stays where it was, including on a menu item, the menu's own
  close button, or a footer button such as Publish. The Updates and In sync
  views still redraw in full, since a check can move a row in or out of
  them. A check landing while Publish was open no longer repaints Publish.
  "Rebuild docs" now re-enables the moment the last check lands rather than staying
  disabled until the next unrelated repaint, and an open row menu's "Update
  this doc" item and on-screen position stay correct too, even when the row
  itself did not change status.
- **Hovering quick-search results no longer rebuilds the list** on every
  pointer move; only the highlighted row changes.
- **Typing a first version keeps the caret.** The field's validity is now
  updated in place instead of repainting the Publish screen per keystroke.
- **The font list says when it is open, and a late font list shows its
  warning.** Typing into a font field opened the list without marking the
  field expanded, and a font list that arrived after Settings had drawn
  computed the fallback warning without showing it.
- **Settings, License, and Publish fields respond while a build runs**, and
  the Library rail no longer re-runs source checks when the Library is
  already open. An empty state's shortcut now leaves focus on the rail item
  it opened instead of dropping it.

- **AI-written group descriptions in DTCG are marked as such.** Figma has no
  group descriptions, so every folder description a Foundation doc carries
  is written by AI, yet each one used to land in every DTCG token file as the
  group's `$description`, the field a consumer reads as the author's own
  text. They now sit under `$extensions["com.spec-layer"].generated_description`, and no
  token group carries a `$description` at all. The CLI skill guide and the
  plugin's downloadable skill say so instead of describing the old field.
  Token `$description` values, which come from Figma, are unchanged. A
  repository's pulled `tokens/` change on the next re-projection.

- **`dtcg.units` overrides reach a collection whose name contains a slash,
  and say when they did nothing.** The key `"Brand/Core/spacing/*"` was cut
  at its first slash and compared to a collection called `Brand`, so a
  collection named `Brand/Core` could never be overridden. The key is now
  read as the collection's whole name followed by `/` and a glob. An
  override that names no collection, or whose glob matches no token, is
  reported in `report.json` as `unit_override_unmatched` (info) instead of
  being ignored. The glob is compiled once per pull rather than once per
  token per mode. `config_hash` is unchanged: it digests the overrides as
  written.

- **A collection named `Typography styles` or `Effect styles` keeps its own
  resolver set.** It used to share the set name with the style file, and
  the file written last won. The collection is now labelled by its name and
  id, like two collections that share a name, and the report says why.

- **A Markdown anatomy part named like a heading or list marker renders as
  text.** A part named `# Icon` or `- Label` began a list item whose content
  CommonMark reads as a heading or a nested list. Part names now get the
  same leading-marker escape as the component description.

- **A drift message never prints `[object Object]`.** `valueText` now reads
  through the typed envelope a value carries when its type differs from its
  token's, so a dimension or colour inside it renders as `16px` or its hex.

### Added

- **The CSS output reports every unitless number it emits.** A Figma variable
  with no unit-pinning scope carries a bare number, and CSS reads a bare
  number as a number, not a length: `height: var(--button-lg-height)` becomes
  `height: 36`, which is invalid and silently dropped by the browser, with
  nothing in the output saying so. The generator still writes the value --
  guessing a unit from the token's name is exactly what an earlier version
  did wrong and stayed wrong for -- but now reports `unitless_number` at
  `warning` severity for every plain `number`-typed token, naming the value.
  `fontWeight` is exempt because
  its `$type` already says a bare number there is correct. A typography
  style's own `lineHeight` member is exempt too, but for a different reason:
  DTCG types it `number` like any unpinned length, so the generator can only
  tell it is a multiplier because this one call site reads it by name, not
  from its `$type`. A `number`-typed variable used as a standalone opacity
  token gets no such name to read and is still reported, even though it is
  just as legitimately unitless: a bare number is not a length whatever the
  scopes say, and a reader that feeds one to `height` loses the declaration
  either way. What it is told, though, is not the same thing. The entry carries
  one of two messages, decided by the token's own scopes from the sidecar,
  because the file header counts only one of the two cases and points the
  reader straight at this entry: a token whose variable states no unit at all
  is told to narrow its scopes in Figma, in the header's own words, and an
  `OPACITY`- or `FONT_WEIGHT`-scoped token is told its scopes already state
  that it has none and to keep it out of a length. Neither message now offers
  `"dtcg": { "units": ... }`, which the header deliberately withholds and
  which is the wrong answer for the second case; the generated skill still
  documents that override, with the caveat that too broad a glob turns a
  genuine opacity into a fake length.

- **The generated CSS file itself now says when it holds unusable properties.**
  `unitless_number` above only reaches `<platform>-<format>.report.json`, a
  file nothing opens: the developer and the coding agent both open the CSS
  file, not the report. A file that declares at least one such property now
  gets two extra header lines naming the count, the report file to read, and
  `speclayer.json`; a file with none keeps its original two-line header
  unchanged. The count is per file, not per token: one token present in three
  modes is written to three separate files and is counted once in each,
  matching what a reader of that one file can actually count. It counts only
  tokens whose Figma variable states no unit at all: a variable scoped
  `OPACITY` or `FONT_WEIGHT` states that it is a unitless number, so its owner
  is never told their variable "states none" and never sent to narrow scopes
  they have already narrowed. The sentence is
  correct English at every count, not just the plural case: one property
  reads "1 property in this file has no unit, because its Figma variable
  states none," and the report is named exactly and in full
  (`outputs/web-css.report.json` for the web/CSS output, the `outputs/` folder
  being fixed rather than configurable) instead of "the output report," which
  a reader could not tell apart from the differently-shaped report the pull
  also writes under `tokens/`. The remedy it names is narrowing the
  variable's scopes in Figma, which is the right answer whether the token is a
  length or a genuinely unitless opacity; it deliberately does not tell the
  reader to declare a unit in `speclayer.json`, which would be right for the
  first and would corrupt the second.

- **A token no scope gives a unit now takes one from how the library uses
  it.** A Figma variable with no unit-pinning scope carried a bare number all
  the way to the CSS, and on a real pull that was 66 of 421 generated
  properties: a button rendered at 23.59px instead of 36px because
  `height: 36` is not a length. Two kinds of evidence the export already carried now answer that
  where the file itself is silent. A token scoped `CORNER_RADIUS`, `GAP`,
  `WIDTH_HEIGHT`, `FONT_SIZE`, or `STROKE_FLOAT` that aliases an unscoped
  primitive states that the primitive is a length, and a component binding
  that says `property: gap` or `height` for a token states the same, both
  carried along the alias chain the token sits on. This is not the
  name-reading `units.ts` forbids and will keep forbidding: a scope is the
  designer's own declaration and a binding property is the extractor's
  vocabulary, while `spacing/400` and `font-weight/fw-600` are names that look
  alike and mean different things. Three rules keep it auditable. Every
  derived unit is reported, at `unit_derived_from_usage` and `info` severity,
  naming the token that was scoped or the component that bound it and the
  scope or property that did it, so no inference is silent, and that includes
  a token the projection reaches only as somebody else's alias target and
  never builds a leaf for. Evidence that disagrees with itself produces no
  answer at all rather than a winner: a token bound to `gap` in one place and
  to a non-length property in another gets nothing, and neither does one an
  `OPACITY`- or `FONT_WEIGHT`-scoped token aliases, because those scopes state
  "unitless number" exactly as `CORNER_RADIUS` states "px" and a reader that
  collected only the length-stating half would happily write `opacity: 1px`.
  Refutation travels as far as the evidence it refutes: both walk the alias
  chain, so a contradiction one hop away still lands, and neither walks past a
  token whose own scopes answer the question. An explicit
  `"dtcg": { "units": ... }` entry in `speclayer.json` outranks anything read
  off usage, because that is the repository's own statement. The pass runs
  during `spec-layer pull`, which is the first place the Foundation and the
  components are both in hand; the `spec-layer.meta.json` sidecar names the
  rule as `number-unit-usage`, distinct from a configured
  `number-unit-override` and from a token that held a dimension of its own,
  and the projection's `config_hash` does not move, since this is read off the
  published library rather than configured. That does cost `config_hash` its
  old completeness, and its docblock now says so: it separated "the design
  changed" from "the repository changed its config", and there is now a third
  cause it does not cover, because the evidence lives in the components and
  the document hashes none of them. The same Foundation `content_hash` and the
  same `config_hash` can project a different value once a component starts
  binding a token to `height`. The projection is still deterministic, and
  given the same bundle it repeats exactly; `report.json`'s
  `unit_derived_from_usage` entries are where a reader comparing two pulls
  sees which tokens moved and why. The generated CSS discloses it
  too, rather than leaving it to a file nothing opens: a file holding derived
  values gets a header line naming how many, and pointing at
  `tokens/report.json` for what pinned each one. The same file's header
  already said which of its properties have no unit, and saying that while
  saying nothing about the ones whose unit was inferred would disclose the
  smaller half of the truth. Both that header line and the report entry it
  points at say the token's *own* variable states no unit, rather than that no
  scope states it: for the alias-scope half of the population a scope is
  exactly what stated it, just not the token's own, and the entry goes on to
  name that very scope. The two now agree, and both are true of the binding
  half as well.

- **A pulled library now ships `fonts.json`, naming the exact weights and
  families its typography styles need.** The generated tokens carry
  `--typography-font-family-primary: "Open Sans"` and nothing else -- no
  weight, no source, no fallback stack. Measured on a real project built from
  a real pull: nothing in the repository loaded the family the tokens named,
  every component using it rendered in the browser default, and
  `document.fonts.check('24px "Open Sans"')` returned `true` anyway, a known
  false positive and not a usable guard. That design system's styles needed
  three weights -- 400 (6 styles), 500 (4), and 600 (9) -- and a repository
  that loads only 400 gets synthetic bold at the other two, which matches
  nothing in the file. `fontRequirements(artifact)`, exported from the
  extractor's v5 surface (`packages/extractor/src/v5/fonts.ts`), reads every
  typography style's already-resolved `font_family` and `font_weight` and
  groups them by family: numeric weights deduplicated and sorted ascending,
  `used_by` naming the styles that reference the family, both `used_by` and
  the family list itself sorted with `compareCodeUnits` for deterministic
  output. A family no style references does not appear, and a style whose
  Figma font-style label carries no established CSS weight (already a
  diagnosed case in the direct v5 exporter) contributes no weight rather than
  a guessed one. The CLI writes the array to `<outDir>/fonts.json` on every
  pull that includes the Foundation. One thing the artifact does not carry:
  `TypographyStyleV5` has no italic signal at all. Figma's font-style label is
  reduced to a numeric weight before it reaches the v5 artifact, and a
  style's `text_case`/`text_decoration` encode neither slant, so
  `FontRequirement` has no `styles` field -- inventing `'normal'` for every
  style would be exactly the fabrication this artifact exists to avoid. A
  later task decides whether the repository loads what is requested here, and
  another renders it into the agent-facing skill.

- **`spec-layer` can now tell whether a repository actually loads a font
  family the tokens name, not just whether the tokens name one.** On the same
  real pull as `fonts.json` above, `--typography-font-family-primary: "Open
  Sans"` measured byte-identical in the browser to a bogus family name and to
  `serif` -- nothing in that repository loaded the family, every button
  rendered in Times, and `document.fonts.check('24px "Open Sans"')` returned
  `true` anyway, a known false positive and not a usable guard. Four rounds of
  human visual review signed the work off because colour and size were both
  fine. `missingFontSources(families, repo)`, added to `packages/cli/src/detect.ts`
  alongside the existing platform/framework scanner, checks three routes a
  web project actually uses to load a font -- a package in package.json
  (`@fontsource/<slug>`, `@fontsource-variable/<slug>`, or a bare `<slug>`),
  an `@font-face` rule, or a Google Fonts link -- and reports a family missing
  when none of the three names it. Every match is deliberately narrower than
  a plain substring search: a family that is itself a substring of a
  different, real family (`"Sans"` inside `"Open Sans"`, `"Inter"` inside
  `"Inter Tight"`, `"Open Sans"` inside the separately-published `"Open Sans
  Condensed"`) does not count as found, and the CSS and Google Fonts routes
  do not fold case, so a differently-cased family in the repository is left
  unproven rather than guessed at. Both narrowings only ever cost the safe
  direction: a false "missing" costs a developer one glance at a report; a
  false "present" would ship the Times-button failure again.
  `missingFontSourcesInRepo(families, cwd)` runs the check against an actual
  repository root: `readFontRepoSignals` reads package.json's raw
  `dependencies`/`devDependencies`, every root-level `*.css` file, and the
  two conventional HTML entry points (`index.html` for Vite,
  `public/index.html` for create-react-app) -- two fixed, named paths, not a
  walk of the tree, matching `detect.ts`'s existing "never look below the
  root" design. A missing or unreadable file contributes an empty string,
  never an error, so a pull cannot fail because a repository has no
  `index.html`. A family's font-loading CSS or HTML living somewhere else
  (`src/`, a bundler-specific entry point) reads as absent here, which only
  ever costs the same safe direction as everything else in this check.

- **`spec-layer pull` now says out loud when the tokens it just wrote are
  broken.** A pull that writes `name_collision` or `unitless_number` findings
  previously exited 0 and printed nothing about either -- on a real pull that
  was 14 `name_collision` errors, each one silently dropping both colliding
  tokens including a heavily-used typography style, and 66 properties CSS
  cannot use as a length, all invisible behind a clean exit code. `pull` now
  reads back two report files after every run: `tokens/report.json`, written
  unconditionally whenever the Foundation is pulled and carrying `error`-severity
  `path_collision` and `alias_type_mismatch` alongside about eight `warning`
  codes, and one `outputs/<platform>-<format>.report.json` per configured
  output, carrying `name_collision` at `error` and `unitless_number` and
  others at `warning`. When either file holds an `error` or a `warning`, it
  prints one line to stderr naming both counts and every report path that
  actually contributed, for example `2 errors, 11 warnings in the token
  output. See .speclayer/tokens/report.json,
  .speclayer/outputs/web-css.report.json.` Every count is pluralised
  correctly at every value it can take, zero and one included (`0 errors, 5
  warnings`, `1 warning`), not just the plural case a naive template gets
  wrong. The count is report entries, not distinct tokens: one token present
  in three modes contributes three `unitless_number` entries, one per mode,
  so the sentence names warnings, never tokens, and never claims a token
  count it does not have. A token whose usage evidence disagrees with itself
  resolves to no derived unit and is named only by `unitless_number`; there
  is no separate conflict code, so the summary says what the file says and
  does not claim to expose a disagreement it has no data for. This also runs
  on a pull that finds nothing new: a 304 is granted only once every
  deliverable file, both reports included, is already confirmed present on
  disk, which is exactly the state a stale error sits in unread, so the
  summary and `--strict` read the same two files there too, not only after a
  fresh write. The exit code stays 0 by default -- flipping it would break
  every CI pipeline already running `pull` -- and a new `--strict` flag exits
  1 when either report holds an error-severity entry, for a repository that
  wants its build to fail on one instead; both the flag and its exit code are
  now in `spec-layer tools --json`. The same pass reads `fonts.json`, written
  whenever the Foundation is selected, and checks each family it names
  against the repository with `missingFontSourcesInRepo`
  (`packages/cli/src/detect.ts`): a family nothing loads gets its own stderr
  line, `This library needs <family>, and nothing in this repository loads
  it. See fonts.json.`

- **The generated skill states the font requirement and the unit caveat where
  an agent actually reads them, not where it stops scrolling, and both are now
  backed by what the pull actually contains.** On a real project, an agent
  read the skill and built a component whose `height`, `padding`, `gap`, and
  `border-radius` were all invalid CSS and silently dropped, and every label
  rendered in Times because nothing loaded the design system's font; four
  rounds of visual review signed the work off. The skill did mention the unit
  override, but in paragraph four of a `### Web` subsection of an 11KB file,
  phrased as an optional convenience -- placement, not presence, was the
  defect. `spec-layer skill` now leads the `### Web` section, before the token
  import instructions, with the family and weight every typography style
  needs (from `fonts.json`) and, when `missingFontSourcesInRepo` finds nothing
  loading a family, says so by name. The unit caveat moves ahead of every
  per-platform section instead of after all of them, so it is reachable
  whether a reader stops at the first platform or reads every one. Both went
  through a second pass after review found the count and the file references
  did not match this branch's own code. The unitless count now excludes a
  token whose scope already states `OPACITY` or `FONT_WEIGHT`: those are a
  unitless number by Figma's own statement, not by silence, and were being
  counted alongside the tokens nobody scoped at all, which is the false "your
  variable states none" the first draft told an opacity's owner. It also
  counts distinct tokens now, which is what the sentence has always claimed.
  The DTCG projection writes one file per collection and mode, and every mode
  file of a collection carries every one of its tokens, so summing a per-file
  count reported a token in a two-mode collection twice and opened the guide
  with a bolded "**6 tokens have no unit**" for three variables. Deduplicating
  by DTCG path across the mode files is the fix, rather than renaming what is
  counted, because the advice that follows the number is per variable: it
  tells the reader to go narrow that many scopes in Figma. The sentence also
  says not to read the per-output report's entry count as the same number,
  since that file carries one entry per mode and names the scoped-unitless
  tokens this count leaves out.
  `spec-layer.meta.json`, the one pulled file that carries a token's own
  scopes, is what `summarizePull` now cross-references to tell the two apart.
  The caveat no longer points at a bare `report.json` either: `tokens/report.json`
  carries no code that names a token left with no unit at all (that is
  `unitless_number`, in the per-output `outputs/web-css.report.json`, which is
  what the CSS header itself already names), so the guide now names both real
  files, and only the one that actually exists. The font section stops
  claiming a library needs no font when `fonts.json` is merely missing or
  unreadable: `fontsStatus` (`'ok' | 'missing' | 'unreadable'`) keeps a
  genuine empty array apart from a pull taken before this file existed, and
  even the "ok" empty case is worded to admit that `fontRequirements` silently
  drops a style whose font family never resolved, so an empty array is not
  proof of no typography. The "keep your fallback outside the pulled files"
  warning now names the actual generated CSS directory (`cssOut.path`, the
  file that literally holds `font-family: "..."`) instead of the DTCG JSON
  directory nobody would edit for a CSS fallback, falling back to the whole
  pull directory when no CSS output was written. `summarizePull`'s new
  disk-reading path is exercised from a real temporary directory in
  `packages/cli/test/skill.test.ts`, not only through fixtures that inject the
  result: reading `fonts.json` from the wrong path, a validator that rejects a
  good entry, or `missingFontSourcesInRepo` reading the wrong repository root
  would previously fail silently into an empty result that renders as a
  confident false statement rather than a visible error.

- **`spec-layer skill --install` reports a downloaded snapshot left beside
  the guide it just wrote.** The Figma plugin's skill download and this
  command both write `.claude/skills/spec-layer/`; the download also writes
  `components/` and `tokens/` beside its own `SKILL.md`. When `--install`
  replaces that file for the `claude` host, those two folders can be left
  sitting next to a guide that points at `.speclayer/` instead and never
  mentions them, so an agent reading the guide has no way to know they are
  there. The command now checks for them after every install and, when
  either exists, prints a line naming which ones and saying the guide above
  supersedes them. It only ever reports: nothing is deleted, because the CLI
  does not own files it did not write. The check runs only for the `claude`
  host; the other five hosts write elsewhere and never share the directory,
  so they always report nothing.

- **The Publish screen can download the library as a self-contained agent
  skill, with no account, no publish, and no pull key.** Every existing route
  to this content asks for one of the three: Copy for AI needs a component
  open, and a full pull needs a published library, a `speclayer.json`, and a
  stored key. The **Download a snapshot** block sits below the setup blocks in
  every state the Publish screen can be in, published or not, and its
  **Download snapshot (.zip)** button is disabled only while a collect is in
  flight. Pressing it runs the same source collect a publish runs and, instead
  of contacting the proxy, zips the result locally: `SKILL.md`, every
  component's YAML brief under `components/`, and, when the file has a
  Foundation, the DTCG token files under `tokens/` plus `fonts.json`. The zip
  is rooted at `spec-layer/`, so unzipping it into `.claude/skills/` in a
  repository lands the guide at `.claude/skills/spec-layer/SKILL.md`.

  Every byte comes from the same extraction code an account-holding pull
  already runs, not a second interpretation of v5. The component briefs are
  the same YAML a component's own `ai` field already carries; the token files
  go through `foundationDtcg` and the same `usageUnits` pass `spec-layer pull`
  runs, byte-identical to what that pull writes for a repository on default
  `dtcg` options. A `speclayer.json` with a `dtcg.values` or `dtcg.units`
  override re-projects a pull's token files differently, and a downloaded
  snapshot has no `speclayer.json` to read, so the two diverge whenever such
  an override is configured. The filename slugs come from `componentSlugs`,
  moved out of the CLI so a downloaded brief and a pulled one name the same
  component the same file. `fonts.json` is written whenever a Foundation was
  read, an empty array included, matching the CLI's own pull, and `SKILL.md`
  names it either way rather than describing tokens or fonts that are not
  there. A file with no Foundation read carries no `tokens/` folder at all,
  and the guide says so instead of staying silent about it.

  `SKILL.md` states plainly that it is a snapshot: it does not update,
  downloading again is the only way to refresh it, and a repository that
  already runs the `spec-layer` CLI should let that CLI-written guide replace
  this one and delete the `components/` and `tokens/` folders that came with
  it. The CLI-side half of that pairing is the `skill --install` entry above:
  it is what actually notices the collision and reports it.

### Removed

- **The unused v4 brief to v5 normalizer.** Nothing in the plugin or the CLI
  called it, and the Foundation Context v5 artifact is built from the Figma
  read alone.

## [5.1.0] - 2026-09-10

### Fixed

- **Token bindings on a hidden part are no longer dropped.** Token extraction
  pruned every invisible subtree, so a layer a boolean property reveals had its
  bindings discarded before any consumer could ask for them: with "Document
  hidden elements" on, the revealed icons were drawn but the Tokens section
  showed nothing for them. Extraction now prunes only what no consumer could
  ever reveal, marks a rule from a revealed subtree with `shownBy`, and filters
  through `tokensFor`, the token counterpart of `anatomyFor`. Anatomy and
  token extraction share one definition of "hidden but documentable"
  (`hiddenPartRules`). With the option off, every rendered table and every
  drift hash is byte-identical to before. The exported YAML brief and Component
  Context v5 artifact still omit these rules, because a v5 token rule has no
  field in which to say it applies only once a boolean property is on;
  carrying `shown_by` onto token rules needs schema 5.3.0. One export does
  change: the brief's `unbound` list weighs gaps against the unfiltered rules,
  so a hidden layer whose fill is bound is no longer reported as having no
  token binding.
- **Anatomy callouts read in order.** Depth-0 parts are now listed in real
  layer order, hidden ones interleaved where they sit, instead of visible-first;
  a Chip's pins read 1, 2, 3 left to right rather than 2, 1, 4. Naming is
  decided separately from ordering, on the visible-first basis, so a hidden
  sibling cannot take a visible part's name and a doc with the option off keeps
  the anatomy, names and `specContentHash` it already had.
- **Anatomy callout numbers are hierarchical.** A nested legend row is now
  "2.1" rather than consuming the next whole number, so the pinned depth-0 set
  counts 1, 2, 3 with no holes. The number badge is a pill with a floor of its
  old diameter, so a single digit still draws the same circle.
- **"Document hidden elements" moved out of the Anatomy row.** It is a switch
  above "Sections to include", because the flag feeds Anatomy, States,
  Variants, the per-variant token pane and Measurements alike. It no longer
  disappears, or silently disarms, when Anatomy is unchecked. Its caption is
  gone from the page: it was two sentences set in an uppercase micro-caps
  style built for two-word labels, so the explanation moved to the same
  info-icon tooltip the AI writing switch uses. The two switches now share one
  set of CSS rules, which is what the label's weight disagreeing with "AI
  writing" was about: the second row's own copy of those rules set the font on
  the wrapper, so the inner `strong` fell back to the browser's `bolder`.
- **Four quadratic regexes are now linear scans.** `cleanPartName`,
  `stateBaseName`, and the prose prompt's dash and code-fence rules each ran
  in time quadratic in their input, so a long run of hashes, parentheses, or
  spaces could stall the plugin's UI thread: 40,000 trailing hashes in a layer
  name measured 6754 ms. The two prose rules read model output arriving
  through the proxy, the one input here that nobody in this repository
  controls, where an unclosed code fence was enough to hang the UI. Output is
  unchanged for every input, and `packages/extractor/test/redos.test.ts` keeps
  the old regexes as executable oracles to prove it, which is load-bearing
  because `cleanPartName` and `stateBaseName` feed canvas drift hashes. Closes
  CodeQL alerts 1 to 4 (`js/polynomial-redos`).

### Added

- **Hidden elements in component docs.** A layer that a boolean component
  property hides by default (a Chip's `Icon left`) is now an anatomy part.
  The YAML brief and the Component Context v5 artifact always include such
  parts, each carrying `shown_by`, the property that reveals it. Component
  Context schema `5.2.0` adds `shown_by` as an optional string on anatomy
  nodes; the schema URL is unchanged. The envelope now requires
  `schema_version` `5.2.0`, so once the site redeploys, an artifact still
  stamped `5.1.0` no longer validates against the published schema. This
  moves the semantic content hash of
  every component artifact that has such parts, and nothing else: hidden
  layers with no property binding stay excluded, canvas drift hashes are
  unchanged, and `EXTRACTOR_VERSION` is unchanged.
- **"Document hidden elements"**, a per-component switch on the component
  screen, shown only when the component has a layer that a boolean property
  hides by default. On, the doc lists those parts in Anatomy with
  "Shown when <property> is true", sets every boolean property to true on the
  instances placed in Anatomy, States, Variants, and Measurements, and hashes
  the revealed parts so drift detection covers them. Off, or on any doc
  generated before this release, nothing changes: rendered output and the
  drift hash are identical. Update keeps the stored choice. Anatomy pins are
  now measured on the placed instance rather than the source component, which
  is what makes a revealed part pinnable. The per-variant token pane preview
  in the Variants section also reveals when the toggle is on. When the option
  is on, the Measurements diagram measures its size rails, padding bands, and
  spacing from the revealed instance rather than the source component, so the
  overlay matches what is drawn.

### Removed

- **The non-public trees.** `apps/website` (the marketing site), `docs/` (the
  prose specs, plans, reviews, brand system, and writing guides),
  `project-docs/` (the archived vault), and `screenshots/` (the capture
  library) are no longer part of this repository; they are maintained
  privately. This repository is the open-source product: the plugin, the
  extractor, the proxy, the CLI, the shared brand package, their tests, and
  the published JSON Schemas. No shipping code changed.
- The two tests asserting that the website's schema copies stayed
  byte-identical to the extractor's. There is no second copy left to drift, so
  the assertion had nothing to compare. The contract they protected is
  unchanged and is now checked end to end by `npm run check:site-live`, which
  compares the live `spec-layer.com/schemas/**` bytes against
  `packages/extractor/src/v5/schema/*.json` directly. The site is deployed
  from the private repository, so a schema change here is not live until that
  side redeploys, and the live check is what proves it.

### Changed

- **"Document hidden elements" now starts on** for a component that has such
  layers, and stays off for one that does not. A layer a boolean property
  reveals is part of the component someone is trying to understand, so leaving
  it out by default made the common case the one that needed a click.
  `defaultIncludeHidden` is the one source for that default, seeded once
  extraction has produced facts, so a fresh screen never draws the switch on
  for a component with nothing to reveal. Documents generated before this
  release are untouched: Update keeps each doc's stored choice.
- CI no longer builds the website; `verify` is `npm run check:ci` alone. The
  job id is unchanged, so the required status check on `main` still applies.
- `npm run check:nul` scans `packages/` and `scripts/`. The prose trees it also
  covered, where the NUL trap bit three times, are scanned in the private
  repository instead.

## [5.0.0] - 2026-09-09

### Added

- **Visible outputs** (CLI 0.7.0). The web token output is a directory,
  default `tokens/`, with one CSS file per collection and mode
  (`foundation.css`, `semantic-colors.light.css` at `:root`,
  `semantic-colors.dark.css` under `[data-theme="dark"]`) and an `index.css`
  that imports them in resolver order, so a team can import one mode alone
  and wire `prefers-color-scheme` itself. Component briefs move out of the
  hidden directory into `component-specs/` beside `tokens/`, configured by a
  new `componentSpecsDir` key; the files are byte-identical to Copy for AI.
  Both directories follow one rule: `pull` owns exactly the files that begin
  with the directory's marker (the CSS header, or the brief's opening
  `spec_layer: kind: component` lines), replaces or removes those, ignores
  dotfiles, and refuses to run when anything else is present. Manifest paths
  are now relative to the working directory. `web-css.map.json` entries gain
  `file`. A `speclayer.json` from 0.6.0 (`"path": "spec-layer/tokens.css"`)
  is refused with the two-step fix: set `path` to a directory and delete the
  old file. `.speclayer/` keeps the bundle, manifest, DTCG record, and output
  maps and reports. When `componentSpecsDir` or an output path changes
  between pulls, `pull` names the previous directory so you can delete it; it
  never removes a directory itself. Design:
  `docs/superpowers/specs/2026-09-09-css-token-directory-design.md`.
- **Platform outputs** (CLI 0.6.0, published 2026-09-09). `spec-layer pull`
  writes a token file your build compiles, in place at a path declared under
  `outputs` in `speclayer.json`, outside the swapped `.speclayer/` directory.
  The first format is `web` / `css`: every set and default mode at `:root`,
  every other mode under `[data-theme="<mode>"]`, aliases as `var()`,
  unitless numbers bare, typography as one custom property per member,
  effects as one `box-shadow`. Names come from the designer's
  `code_syntax.WEB` when Figma declares one and otherwise from the DTCG path
  in a chosen case (`kebab`, `camel`, `pascal`, `snake`, `constant`); two
  tokens that would share a name are both omitted and reported.
  `.speclayer/outputs/web-css.map.json` records every name with its
  provenance and `web-css.report.json` what CSS could not say. `setup` and
  `init` take a repeatable `--platform` and store `platforms` and a default
  output (`spec-layer/tokens.css` for web); `pull` refuses to overwrite a
  file at that path that does not carry the Spec Layer header. The
  projection reads the DTCG export in `packages/extractor/src/v5/outputs/`,
  never the artifact, and feeds no hash.
- **`components/`** replaces `ai/components/` in the pulled directory, and the
  manifest field `aiPath` is now `path`. A manifest written by an earlier CLI
  is still read.

- **Free library publishing.** A free plan publishes one Figma file as a
  library with 10 changed publishes per UTC month; Pro keeps 10 libraries
  with no fixed cap and the same fair-use flag AI writing has. A publish
  counts only when it commits, and republishing content equal to what is
  stored is answered as unchanged, without a write or a count. "Equal" is a
  content identity that ignores each artifact's export id and timestamp, so a
  rebuild of unchanged sources matches even though its bytes differ; the byte
  hash is kept for the pull `ETag`. The retry cache is keyed by the transition
  a publish performs, so reverting to an earlier bundle writes and counts.
  Library ownership is proved by whichever identity the request carries, the
  license key or the Figma identity, so a library created while free stays
  writable after upgrading and a Pro library stays writable after the
  license lapses. Publish responses carry the quota headers, `GET /v1/quota`
  gains a `publish` snapshot, and the plugin's publish screen replaces its
  paywall with a definition line and an updates meter. Publish refusals for
  the allowance (402, 409, 429) carry the quota headers too, and the publish
  screen reads its updates meter off the response rather than waiting for the
  next quota fetch. Rotation has no tier check. Pull is unchanged.

- **Publish screen redesign.** The screen is titled **Publish**, since the
  agent prompt it hands out is for a coding agent and not only a developer,
  with a status pill (**Published** or **Not published**) beside the title and
  one line under it for the last publish date and time in local time plus the
  free plan's updates left. The date is stored in the file beside the library
  id (root plugin data `speclayer.publish.publishedAt`, written by a new
  `setPublishedAt` message after a created, updated, or unchanged publish), so
  every editor sees it in every session; a library published by an earlier
  build reads "date not recorded" until its next publish, never a guessed
  date. The body is the two things a reader came for: the developer setup
  command and the AI agent prompt, each shown in full in its own block with a
  **Copy**, then **Rotate key** on its own row. The explanatory paragraphs,
  the definition caption, the rotate consequence line and the in-body result
  line are gone: publish and rotate successes are toasts, only errors stay on
  screen, and a **Read documentation** footer button opens the publish and
  pull workflow at `spec-layer.com/docs/quickstart/#publish-pull`. A device
  that knows the library id but never held the key (a second computer, a
  teammate) is told the key is stored on the device that published, to ask
  that person for the setup command or rotate here, and that rotating stops
  the current key for everyone; a teammate whose rotate the server refuses as
  not the owner reads "Only the account that published this library can
  rotate its key." instead of an HTTP status.

- An **About** section at the foot of the plugin's Settings screen, giving
  **Plugin version** and **Extractor version** as labelled rows and a
  **Documentation** link to `https://spec-layer.com/docs/`. The plugin version
  was already stamped into every connected document and compared against the
  Figma listing by the release gate, but it had never been readable on screen.
  The extractor version sits beside it because the two answer different
  questions: a Library reporting a needed rebuild on every row is reacting to
  an extractor bump, which the plugin version alone cannot show. An unstamped
  build renders no plugin row rather than a plausible one. Settings lost its
  page subtitle, which said "Generated frame appearance": the Frame theme
  heading below it already said that, and About made it untrue. Its page
  header moves to the 48px single-line bar the other title-only screens use,
  since the 67px default was sized for that subtitle, and the frame-theme
  section drops the top padding that used to separate it from that subtitle.
  **Logo** becomes a peer of Frame theme and About rather than a block inside
  frame theming, and takes the same section heading they use; it had been an
  uppercase caps label, the only one of the three in that style.

- `spec-layer skill` and `spec-layer tools` (CLI 0.5.0), for the coding agent
  that receives the setup command. `tools` prints every command with whether
  it reaches the network, whether it needs the pull key, what it writes, and
  what each exit code means; `--json` is the machine form, and the list is
  the one source the usage banner and the agent guide are tested against.
  `skill` prints a guide to the pulled files and `--install` writes it where
  the agent reads project instructions: `.claude/skills/spec-layer/SKILL.md`,
  `.cursor/rules/spec-layer.mdc`,
  `.github/instructions/spec-layer.instructions.md`,
  `.windsurf/rules/spec-layer.md`, or a marked block in `AGENTS.md` or
  `GEMINI.md`, for every host detected at the repository root, the hosts
  named with `--agent`, or `AGENTS.md` when there is neither. The guide is
  built from the tool list, the last pull (every component with its path,
  every collection with its modes and default, the report counts, the number
  of tokens exported as plain numbers) and a root-only reading of the
  codebase that names the file behind each signal: the platform chooses which
  Figma `code_syntax` key the guide points at and which pipeline advice it
  gives (Tailwind, Style Dictionary with the `legacy` value form suggested
  below major version 5, Swift, Kotlin, Dart). Nothing is inferred beyond
  that; a repository with no signal gets the generic text and the
  `--platform web|ios|android|flutter` flag that overrides detection. `setup`
  now ends a successful run by naming `skill --install` as the next step, and
  the Publish screen gained **Copy for an AI agent**, which copies the setup
  command with `--yes` followed by that step, as a message a developer pastes
  to an agent. No hash, `EXTRACTOR_VERSION`, schema, or artifact changed.

- A website release candidate in `apps/website` with a developer and community
  focused homepage, six documentation pages, and the current support and policy
  content. Static checks cover preserved disclosures, reference schemas, links,
  metadata, indexing modes, and permanent redirects. CI verifies both build
  modes; repeatable Chromium/WebKit and HTTP checks support launch review.

- **Review detected changes** in the Library now lists what changed. Every
  generated Section stores the exact object its drift hash was computed over,
  under its own plugin data key (`specLayerBaseline`, 90 kB budget, dropped
  whole when over). Expanding a row marked Update available diffs that
  baseline against the live projection and shows added, removed and changed
  items with before and after values, grouped as Name, Properties, Variants,
  Anatomy, States, Tokens, Unbound values, Layout and Related for components,
  and Tokens, Descriptions, Modes and Part for Foundation docs. Component
  token changes are compared per variant, so rebinding one variant's fill is
  one item, not a removed rule plus several added ones: the change on the
  first line ("Container / fill: a changed to b") and the variants it reaches
  on a quieter second line ("1 of 64 variants: size Large · others default"),
  with no second line when every variant moved. A cell that kept some tokens
  reports only the ones that moved, and a removed binding names its token.
  The diff input is the hash input, so a list can never disagree with the
  badge. Docs
  generated before this release show "Update this doc once to enable change
  lists." until their next Update. No hash, `EXTRACTOR_VERSION`, schema, or
  artifact changed. The keyed-list core (`diffKeyed`) is the piece the planned
  `spec-layer diff` command will reuse.

- Foundation Context v5 tokens carry `code_syntax`, Figma's per-platform code
  identifier, when the variable declares one. Schema `5.1.0` for both
  Foundation and Component Context. This moves the semantic content hash of
  every artifact whose tokens declare a code syntax, and nothing else: canvas
  drift hashes and `EXTRACTOR_VERSION` are unchanged. The identifier is a
  cross-check for code, never the source of a name.

- `spec-layer setup`, one command for a developer's first run in a repo. It
  writes `speclayer.json`, makes sure git ignores `speclayer.local.json`,
  stores the pull key there at mode `0600`, and pulls. Every later `pull` and
  `status` in that directory needs no key, so the plugin's copied setup
  command is now something a developer runs once rather than a line they keep
  pasting. Keys resolve `--key`, then `SPEC_LAYER_KEY`, then the stored file,
  so CI overrides the working tree without editing it. A stored key issued for
  another library is ignored and named, instead of reaching the server and
  coming back as a rotated-key error.

  This reverses a stated property: the key used to be documented as never
  written to disk. That claim did not remove the secret, it relocated it into
  shell history and hand-edited shell profiles, which are worse homes than a
  mode `0600` file the tool ignores in git and can point at in an error
  message. Outside a git working tree the key is still stored, and the CLI
  says it left `.gitignore` alone. Inside one, setup refuses to store the key
  whenever it cannot confirm `.gitignore` will ignore it, whether because the
  file can't be written, because git itself couldn't be run anywhere inside
  the working tree, or because the entry is there and git still does not
  ignore the file, rather than leaving an un-ignored secret in a working tree.
  That last case is almost always a `speclayer.local.json` that is already
  tracked, which `git check-ignore` reports as un-ignored no matter what the
  ignore rules say, so every success is confirmed with git after the write
  instead of assumed from it, and the refusal names
  `git rm --cached speclayer.local.json` as the way out.

  Re-running setup replaces the stored key and keeps the rest of the setup.
  With no `--out` and no selection flag it preserves the output directory and
  the `include` block already in `speclayer.json`, so the rotation flow of
  re-pasting the plugin's command no longer resets a committed config back to
  `.speclayer/` and leaves the old directory stale. `init` still overwrites,
  which is what a first run is for.

- Foundation export. A new **Foundations** tab in the Figma plugin
  documents the file's variable collections and local text styles, with
  no selection required. It mirrors the file's own structure rather than
  inferring categories: one document per collection, split by top-level
  name group when a collection is large, plus one for text styles. Modes
  render as columns, capped at four, and any modes not shown are named on
  the frame. Aliases show their target and resolved value; an alias into
  a library shows its target with no value, since a library's modes
  cannot be mapped onto local ones.

  Foundation frames are tracked like component docs. They appear in
  **Library** with the same In sync, Update available, Manually edited, and
  Source missing states, and support Update documentation, Copy for AI,
  Detach documentation, and Remove connection.
  Regenerating replaces a frame in place rather than adding a second
  copy, including when the frame lives on another page. Renaming a
  collection reports the doc as out of date rather than as missing.

  Drift covers exactly what a frame draws, in both directions. A split
  frame's "Part 2 of 3" note is part of the tracked content, so it is
  numbered per collection rather than per batch, survives an Update, and
  goes out of date when adding a group renumbers it. Changing a text
  style's letter spacing, text case, or bound variables does not offer an
  Update, because none of those reach the canvas yet. A doc whose group
  was renamed away now reports **Source missing** instead of rebuilding
  to an empty frame.

  Colour variables are documented as a swatch list rather than a grid of
  hex codes: a large chip, the token's name and description, and the
  value as hex, rgb and hsl. An aliased token shows the primitive it
  points at plus the resolved hex, since the primitive's own frame
  carries the formats. Multi-mode collections give each mode its own
  swatch under a heading row naming it once. Numbers, strings and
  booleans stay in the table, and a collection holding both gets both,
  labelled.

  Colours are grouped into blocks by the folder their names sit in, headed
  by the folder's own name ("Blue", "Surface"), so a document's structure
  matches the folders you built in Figma. If two folders would produce the
  same heading, every heading in that document takes one more segment
  ("Color / Surface").

  The mode-heading row above a mapped (multi-mode) table now sits close
  to it, as a caption should, instead of a full group-to-group gap away
  as if it were its own section.

  A mapped (multi-mode) colour table reads less tight: bigger swatches,
  more row and group spacing, and a clear hierarchy between the value that
  matters most (the mapping, or the hex for a plain colour) and the detail
  underneath it (the resolved value, or rgb/hsl), which previously
  rendered as one undifferentiated block of small type.

  Each group can carry an optional AI-written sentence under its heading,
  off by default. One generation covers a whole build however many groups
  it has, the description is stored with the document so an Update keeps
  it without spending another, and a failed or refused AI call still
  produces the frames and says it went without. The model is shown only
  the group's token names and resolved values, and is told not to state
  anything those do not support.

  Because the layout now depends on a variable's declared type,
  retyping one from colour to number reports the doc as out of date, as
  it should: the two are drawn completely differently.

  Foundation frames are laid out as component docs are: one card at a
  fixed width, opening with the branded header band that carries the
  eyebrow, the document title, a count of what it covers, and the logo
  captured in Settings, then a bordered table below. They pick up the
  brand theme in full, including the header colour, which the first
  version applied to the fonts but not to the frame. A card is never
  narrower than a component doc frame and widens to fit its columns.

  The Foundations tab itself reads like the rest of the plugin. Each
  source is a card with its name and what it holds, using the same
  checkbox as the Sections list, and modes are pills rather than a
  stacked list. A **Select all** / **Clear all** link matches the
  Sections header. Placeholder rows show while the file is read, and a
  build shows the same animated loader as a component doc, switching to
  real progress ("Creating frame 3 of 5") once frames start landing.

  The tab now says how many frames a build will make in its included summary
  and on any row that splits, while the action keeps the stable **Create docs**
  label. A finished build also reports its result, which it previously
  computed and then immediately erased.

  Foundation sources and connected Library rows also offer **Copy for AI**.
  It places a structured YAML brief on the clipboard rather than creating a
  second Markdown/sidecar output contract.

- Foundation extraction now builds Foundation Context schema `5.0.0` directly
  from the source model. Whole-file and collection copies are backed by that
  validated artifact and preserve source scopes and units, precise RGBA
  channels, complete mode-aware local alias chains, external-library
  references, diagnostics, and honest completeness.

  **Copy for AI** projects the artifact into a compact v5 AI profile instead
  of pasting the audit representation verbatim. It nests tokens under their
  collections, uses readable mode and alias labels, omits empty and derived
  repetition, summarizes diagnostics by code, and includes source ids only
  when names collide. The canonical semantic content hash stays attached. On
  the reviewed Company DS export this reduced the clipboard payload from 9,989
  lines / 351 KB to 2,539 lines / 108 KB without dropping implementation facts.

  Collection copies also include complete transitive dependency collections,
  so local references never dangle merely because the user copied one row.

  Foundation Context v5 now exports composite typography and effect styles
  with stable Figma style ids, complete supported text properties, ordered
  shadow/blur layers, and exact per-property variable bindings. Collection and
  token publication state is retained when Figma exposes it. An effect binding
  whose token has one mode-independent value now produces
  `STYLE_BINDING_DRIFT` when the style snapshot disagrees.

  Text-style Library rows now use the same compact v5 AI profile and include
  only the local token dependency collections required by their property
  bindings. Figma does not expose a consuming mode, hidden-from-publishing
  state, or lifecycle record for local styles, so those fields stay absent and
  style completeness remains explicitly partial instead of being inferred.

  Generated group descriptions remain available as a hash-excluded annotation.

- Component **Copy for AI** now emits Component Context v5. Component bindings
  join to Foundation definitions by stable Figma id rather than display name,
  and each copy embeds only its referenced variables/styles plus complete local
  alias dependencies. It also carries the whole Foundation hash so an agent can
  match a component to Foundation context already in the conversation.

  Component v5 retains exact anatomy paths, structured default-variant layout,
  inline effect binding ids, hardcoded values, deterministic validation, and
  saved guidelines. Export timestamps, build ids, generated prose, diagnostic
  wording, and unrelated Foundation changes stay outside the component semantic
  hash. The legacy component brief v4 remains available to existing consumers
  and canvas drift hashes are unchanged.

  The compact profile groups otherwise-identical binding rules under an
  ordered `paths` list. Single-use rules keep `path`, and canonical bindings
  remain ungrouped, so this reduces repeated nested-instance output without
  changing fidelity or semantic hashes.

  Typography bindings now produce `STYLE_BINDING_DRIFT` under the same
  mode-independent rule as effect bindings, surfacing stale Figma style/token
  relationships without guessing a consuming mode.

- Added a reproducible raw Foundation fixture and reviewed direct-v5 golden
  artifact covering duplicate mode names, exact/default mode resolution,
  precision colors, units, full chains, cycles, external aliases, missing
  values, confusable names, stable composite styles, publication state,
  property bindings, and effect binding drift.

- Publish for developers: Pro users publish the library's Copy for AI context
  to api.spec-layer.com from the Library screen; a new `spec-layer` CLI
  (`npx spec-layer pull`) writes the canonical v5 bundle and per-artifact
  ai-profile YAML into a repo, with `status` for freshness checks and key
  rotation for revoking access.

- Granular pulls in the `spec-layer` CLI (0.2.0). `pull --only foundation`,
  `pull --only components`, and a repeatable `pull --component NAME` write
  just those entries into `ai/`, matched by slug so `button` finds `Button`;
  an unknown name is an error that lists what the library holds. `init`
  persists the same flags as an `include` block in `speclayer.json`, and
  flags on `pull` replace it for one run. `bundle.json` always holds the
  whole library and `manifest.json` lists every artifact, with `aiPath: null`
  for the ones not written. Two local commands read the last pull without a
  key: `list` prints every artifact with its path or `not written`, and
  `show foundation` / `show component NAME` print one entry's AI YAML, or the
  canonical JSON with `--canonical`, to stdout for piping. Selection stops at
  a whole entry: a per-collection Foundation slice would need the extractor's
  alias closure and is left for a bundle-side change.

- **Copy for AI** on the Selected component screen. The component brief no
  longer requires creating a canvas document first; it copies from the
  selection with the same content a Library row copies, minus saved
  guidelines, since no document is involved.

- Every collection row and the text styles row on the Foundations screen has
  its own **Copy for AI**, producing the same scoped DTCG document a Library
  row copies. The footer copy is now labelled **Copy whole file for AI**.

- The landing site has a 404 page, so a missing path no longer returns the home
  page with HTTP 200, and a support page at support.html, which the site
  footer now links instead of a bare mailto.

### Changed

- The plugin sends `X-Figma-User` alongside the license bearer whenever it
  knows both, and publish and rotate keep sending a lapsed key because it
  proves ownership. AI writing still meters against the license when one is
  present.

- Quick search lists documents, not destinations. The palette used to lead with
  the five rail workflows, which the rail already shows; it now opens on the
  six most recently generated component docs and searches every connected
  document, components and foundations, once you type. Picking a result opens
  the Library, scrolls to that document's row, marks it, and puts focus on it,
  instead of jumping the canvas to the frame. The row's own Open action still
  does that.
- Quick search rows are one line: a quiet glyph, the document name, and its
  source only when that adds something. The icon tile, the second text line,
  the hover chevron, and the header Clear button are gone, and a foundation
  doc no longer prints its collection name twice.
- Clicking anything that is not a component no longer shows a toast on the
  canvas. The panel's empty state already says what to select.
- The plugin asks Figma once per distinct variable or style id during a
  component read, instead of once per binding occurrence. A component set
  binding the same tokens across many variants now makes a few dozen lookups
  rather than hundreds. Output is unchanged.
- Reading a file's foundations fetches every local variable in one call and
  indexes it, instead of one call per variable. Publication status is still
  read per variable, so exported artifacts are unchanged.
- Selecting a component no longer sends the whole foundation dump to the
  plugin panel on every click. The dump travels once per read and the panel
  keeps it, which removes a structured clone of up to a few hundred kilobytes
  per selection on large files.
- Detach, Remove, and Update of a hand-edited document now confirm inside the
  plugin panel instead of through the browser's `confirm()`, which is not
  dependable inside Figma's sandboxed iframe. The new dialog follows the
  theme, traps focus, and cancels on Escape.
- The Foundation clipboard document is compact JSON on one line, roughly half
  the bytes of the indented form. Files written by the CLI are unchanged. The
  "large for some chat windows" notice now reports kilobytes above 200 KB
  instead of a line count, for both Foundation and component copies.
- Foundation Context v5 diagnostics follow one severity policy: `error` means a
  value is missing or wrong, `warning` means a value is present but a consumer
  must decide something, `info` means metadata is absent and no value depends on
  it. `UNIT_METADATA_UNAVAILABLE` is now a warning emitted once per token rather
  than once per mode. Metadata the Plugin API never exposes (style publication
  and lifecycle, publication status, progressive blur detail) is reported as
  `METADATA_UNAVAILABLE` at info, and a deliberately scoped copy as
  `EXPORT_SCOPED` at info; `SOURCE_PARTIALLY_UNAVAILABLE` now means part of the
  source is absent from this artifact because a read failed or a section was
  not migrated. Diagnostics are outside every content hash, so no artifact
  identity moves. The Component Context v5 dependency slice reads the recoded
  codes when it decides its own `completeness.collections`, which is inside the
  hashed payload, so a component that depends on a collection whose publication
  status could not be read still reports `partial` and keeps its hash.

- `spec-layer pull` (CLI 0.4.0) writes the Foundation as a `tokens/` directory
  of Design Tokens Format Module 2025.10 files plus `resolver.json`, a Figma
  metadata sidecar, and `report.json`, projected from the canonical artifact
  in `bundle.json` after a schema shape check. `ai/foundation.yaml` is no
  longer written; the manifest points the foundation at
  `tokens/resolver.json`. A `dtcg` block in `speclayer.json` chooses `standard`
  or `legacy` values and declares unit overrides for numbers whose scopes state
  no unit.

- Foundation **Copy for AI** and the published bundle's foundation context are
  now a Design Tokens Format Module 2025.10 resolver document instead of Spec
  Layer's own YAML profile. Collections become sets or modifiers named as in
  Figma, tokens carry `$type` and `$value`, aliases are `{Collection.path}`
  references, and text and effect styles are `typography` and `shadow`
  composites. Anything the format cannot state, such as an unresolved library
  alias or a boolean variable, is omitted from the tree and listed under
  `$extensions["com.spec-layer"].report`. A style's line height is one of
  those: the format reads `lineHeight` as a unitless multiplier of the font
  size, so a measured px line height is kept under `$extensions` rather than
  divided by the font size, which would state a figure Figma never did.
  The canonical v5 artifact is unchanged and still owns the content hash. Component Copy for AI is
  unchanged apart from `code_syntax` on the tokens it embeds.

- DTCG typography composites write a percent line height as the multiplier
  DTCG defines (140% becomes 1.4). A px line height stays under
  `$extensions["com.spec-layer"].lineHeight`. A line height bound to a token
  is never a reference, since `lineHeight` takes a unitless number and the
  target is a dimension, so it stays under `$extensions` too; the
  `unit_not_expressible` report entry now carries `target_id`, so a consumer
  can see the value was bound and to what.

- A Library Update keeps what is written in a component doc's writing
  sections. The renderer tags the definition, accessibility, interactions,
  content considerations, dos and don'ts, variants and anatomy summaries, and
  anatomy part descriptions as editorial. Update reads that text back off the
  canvas, rebuilds every generated table and matrix from the live component,
  and renders the two together. It no longer calls the AI, so it spends no
  quota and never replaces prose a designer rewrote. Rebuild needed and
  Update all follow the same path. Copy for AI and Publish read the same
  canvas text, so hand edits reach the coding agent's brief. An empty prose
  field, or an empty dos and don'ts pair, now renders the placeholder instead
  of nothing. When the canvas and the stored guidelines together carry no
  text at all, the doc counts as having no guidelines, so Copy for AI still
  says so rather than sending empty fields.

  "Manually edited" now means an edit to generated content, the only kind an
  Update replaces. Editing the writing sections reads as In sync. The confirm
  before an Update names what is at stake and says the writing sections are
  kept. Creating documentation again from the component screen still starts
  over with fresh AI prose; that is the one way to ask the model again.

- Bold text inside a bulleted line, such as a `**Keyboard:**` lead-in in an
  accessibility bullet, now renders correctly on the canvas and survives an
  Update. Previously, bullet rows re-parsed already-plain text and silently
  dropped bold formatting; this is fixed.

- The plugin bundles are minified. `dist/ui.html`, which the panel loads on
  every open, went from 622 KB to 344 KB; `dist/main.js` from 237 KB to
  120 KB. No behaviour change.

### Fixed

- **Publish** no longer answers a repeated content transition from the
  retry cache. The update reservation was keyed by `previous -> next` content
  hash, so publishing A, B, A and then B again inside 24 hours replayed the
  first B as `unchanged` and never wrote it. The key now includes the stored
  library's `publishedAt`, which every write moves, and a retry that lands
  after the commit is answered by the stored-hash check instead.
- **Publish** keeps the file's library id on a `403 not_owner`. The plugin had
  treated it like a deleted library and cleared the shared id, so a teammate
  clicking Publish on a free-plan file stranded the owner's developers. Only a
  `404` clears now; a refusal reads "This library was published by another
  account, or from a device that no longer holds its key."
- **Publish** refuses, without writing, when the license service cannot be
  reached. A Pro caller whose key could not be checked was published as free,
  metered on the free bucket, capped at one library, and given a library
  owned by the Figma identity. The `unreachable` verdict is a 401 again, and
  the plugin says the key could not be checked rather than asking for one.
- **Publish** 401 copy now reads the proxy's reason: an inactive key says so
  and points at Settings instead of asking for a key already entered.
- **Publish** free-limit copy counts the libraries a lapsed Pro license still
  owns ("3 files, including <name>") instead of naming one as if it were the
  only one; the proxy's `library_limit` body carries `owned`.
- **Publish screen** no longer fabricates an AI writing quota from a publish
  response. When no quota fetch had landed, the response's tier stood in for
  the whole plan and the header showed "No free uses left" until the fetch
  arrived. The publish snapshot is kept on its own and the header waits.
- **`spec-layer pull` CSS** escapes `*/` and line breaks in the collection and
  mode names it writes into comments, so a Figma name cannot close the comment
  and inject a rule into `tokens.css`.
- **Publish/rotate** no longer lock a Pro-created library's owner out for good
  when the license key that made it is gone (removed in Settings, or a device
  that never had it). The key was that library's only proof of ownership;
  `LibraryMeta` now also records the Figma identity present at creation
  (`figmaOwnerHash`), and `ownedMeta` accepts it paired with the pull key, the
  same bar a free-plan library already accepts. A library published before
  this existed gets the field backfilled the next time its real owner
  publishes with a Figma identity present.
- **Publish for developers** no longer carries a header sized for a second
  line it does not have. Its title sat 34px above the first section where
  every other screen puts it 15px, which had been true since the screen
  shipped. The page header's default is now the single-line bar that five of
  the six screens want, and the component screen, whose header really does
  carry an eyebrow above the title, states its two-line height itself. That
  removes the trap behind this and behind the Settings gap: a screen that
  loses its second line no longer keeps a header sized for one. Library,
  Foundations, License and Settings drop overrides that only existed to undo
  the old default, and every one of the six screens measures the same header
  height and title gap as before.

- `spec-layer init --only components` and `setup --only components` wrote an
  `include` block that the next command refused to read as "not valid JSON".
  The stored `"components": null` now reads as every component, which is
  what the flag meant.
- Quick search no longer flashes once per typed letter. Every keystroke
  replaced the whole palette, which restarted the panel's entry animation and
  rebuilt the input under the caret; a render now patches the mounted list in
  place and leaves the input alone.
- `spec-layer pull` re-projects `tokens/` when the `dtcg` block in
  `speclayer.json` changes. It used to answer "Already up to date" because
  freshness compared only the selection; the manifest now records the dtcg
  options and compares them too. `show foundation | head` no longer prints an
  EPIPE stack trace when the reader closes early.

- The CLI runs again. Every `spec-layer` command in `0.2.0` died on import with
  `Error: Dynamic require of "crypto" is not supported`, so `npx spec-layer
  pull` never reached the network. Routing bundle parsing through the shared
  extractor parser pulled in js-sha256, which is CommonJS and calls
  `require('crypto')` while it evaluates; esbuild rewrites that into a shim that
  throws in the CLI's ESM output. The bundle now defines a real `require`
  through `node:module` `createRequire`. `0.1.0` is unaffected, since it
  predates the extractor dependency. Hashes are unchanged: js-sha256's Node path
  and its pure-JS path produce the same digests, and a pull verifies against a
  manifest the plugin wrote.

  Nothing caught this, because nothing ran the artifact. Lint, typecheck and the
  test suite all import the TypeScript sources, and `build:cli` proved only that
  esbuild wrote a file. `npm run check:cli-bundle` now executes the built bundle
  and fails the gate when it cannot load.

- Publishing is behind the paywall in the plugin, not only on the server. A
  free plan opening **Publish for developers** saw the full screen and a working
  **Publish library** button, and pressing it collected every component in the
  file before the proxy answered 401 and the screen printed "Publishing needs an
  active Pro license." The screen now names the plan up front: a **Pro plan
  required** group, and **Enter a license key** and **Upgrade to Pro** in place
  of the publish action. A lapsed license keeps its setup command readable,
  since pulling never checked the license, but loses the Pro-only **Rotate key**
  control and the instruction to use it. Only a confirmed free plan locks the
  screen: while the plan is still loading or the proxy is unreachable, the
  publish attempt still carries the answer, so a Pro user who is briefly offline
  is not demoted.
- A component containing a text layer with non-uniform character fills can be
  documented again. Figma returns `figma.mixed` (a symbol) from `fills`,
  `strokes`, `fillStyleId` and `strokeStyleId` when a text node's ranges
  differ, so recolouring one word of one label made `fills ?? []` yield a
  symbol and `.some()` throw. Serialization recurses through `Promise.all`, so
  a single such layer aborted the whole component: the panel fell back to "No
  component selected" and the component's Library row read "Check unavailable",
  neither of which named a cause. Mixed paints are now read as no paint this
  pass can speak for, so no unbound-paint gap or hex is claimed for them, and a
  mixed style id is no longer handed to Figma as an id to look up. Whether a
  paint counts as styled is unchanged, so no existing document's drift baseline
  moves and no rebuild is requested.
- The two silent `catch` blocks behind those states now log the error they
  swallow, and an unresolved drift source logs what the stored node id
  actually resolved to.
- Publish identity now lives in the file, not in one shared slot. Because
  `figma.fileKey` is undefined for a Community plugin, every file used to
  share the `publishInfo:unknown` record, so publishing from one file could
  overwrite the library another file had published. The library id is now
  stored in the document's root plugin data and the pull key per user in
  `clientStorage` keyed by that id. A device that has the id but not the key
  sees the id and can rotate to get a key. Files published before this change
  create a fresh library on their next publish; the old one keeps serving its
  last bundle.
- Publishing no longer silently creates a new library when the server reports
  the stored one gone or owned by another license. It stops, says so, clears
  the stale identity, and leaves the next publish as a deliberate create.
  The persisted identity also rides the `publishSources` reply, so a publish
  started before the `publishInfo` reply lands can no longer mint a
  duplicate.
- The proxy stores the pull key digest and each ownership record in their own
  KV keys, so a rotate racing a republish cannot overwrite the other's write
  and two concurrent first publishes cannot lose a library from the owner
  list. Legacy records are migrated on first use. **Rotate key** is disabled
  while a publish is running, and a successful rotate no longer paints its
  message as an error.
- The publish size cap measures UTF-8 bytes at every check. The
  `content-length` precheck compared bytes to a character limit, so non-ASCII
  libraries were rejected below the real cap with a size reported in the
  wrong unit. The plugin now shows the limit in megabytes.
- The bundle envelope is parsed by one shared function in the extractor. The
  proxy used to accept a bundle without `extractorVersion` that the CLI then
  refused, and the CLI accepted any bundle version; both now share
  `parseLibraryBundle`, and the CLI asks you to update when it meets a bundle
  major it does not know.
- Rotate copy no longer claims the old key stops "immediately"; KV propagation
  can take up to about a minute, and the plugin says so.
- `spec-layer pull` no longer deletes an arbitrary directory. The swap that
  replaces the output directory refused nothing before, so `--out .` removed
  the whole repository; it now rejects the working directory, a parent of it,
  and any existing non-empty directory the CLI did not write.
- An API origin with a trailing slash (`--api https://host/`) built a `//v1`
  path the proxy rejected, reported as "Library not found". The slash is now
  stripped.
- `pull` sends the last pull's hash as `If-None-Match` when the selection is
  unchanged, so an up-to-date repo gets a 304 and writes nothing instead of
  re-downloading the whole bundle on every run.
- The privacy policy now discloses that a published library bundle is stored
  until the next publish replaces it, and how to ask for its removal. The
  terms and security pages name the spec-layer CLI and the library store.
- The shared brand catalog reported every contrast pair as "Pass" regardless
  of the recorded verdict, so a failing pair could be presented as passing.
  It now prints the check's own result.
- The website's link check validates the gallery close-up destinations as
  well as its preview images. Those close-ups are the href behind "View full
  size", and only the first one appeared in the static HTML, so a typo in
  either of the other two shipped a 404 that the offline gate did not see.

### Removed

- `apps/landing`, the superseded static marketing site. `apps/website` has
  been the only source of https://spec-layer.com since 6 September 2026, and
  the two published JSON schemas now live only at
  `apps/website/public/schemas/`, byte-identical to the extractor as before.
  `npm run check:landing-live` is now `npm run check:site-live`.
- The support and policy source manifest, and with it the sha256 pinning in
  `check-pages.mjs`. It guarded a real incident, when production had drifted
  ahead of the checkout and a deploy would have reverted published
  disclosures. `apps/website` is now the only path to production, so the
  repository is the source by construction and the pin had become a tripwire
  against editing the files at all: an ordinary wording change had to record
  a manifest exception to silence it. The check still proves that the
  generator reproduces every authored policy body verbatim.

### Security

- **Free-plan libraries need their pull key to be written.** Free library
  publishing proved ownership with the `X-Figma-User` header alone, and that
  header is a client-asserted Figma user id anyone can send, so a request
  naming the owner's id and a known library id could overwrite the bundle or
  rotate the pull key. An update or rotate of a library owned by a Figma
  identity now also carries the library's current pull key as `X-Pull-Key`;
  the plugin sends the key it stored at publish time. License-owned libraries
  are unchanged, since the bearer is already a secret.
- License hardening: transient Lemon Squeezy errors (rate limits, 5xx,
  malformed responses) no longer read as invalid keys, and renewals show
  as Pro immediately after Activate instead of a stale cached status.
  Device instances are validated on every request, so a deactivated
  device's slot frees up rather than staying claimed. License endpoints
  are rate-limited and format-gated, and license keys are hashed in
  server-side storage and logs rather than kept in the clear.

### Changed

- **Publish for developers** is its own screen instead of a section at the
  bottom of the Library's document list. A **Publish** action in the Library
  footer opens it; the rail stays on Library, and the back control or Escape
  returns to the list. The screen also reports a publish in flight, which the
  old section never did: the footer shows "Collecting sources" and then
  "Uploading library" while the primary reads "Publishing…". Nothing about what
  gets published, the bundle, or the pull key changed.

  The screen's content is grouped into **What gets published** and **Developer
  setup**, which puts "anyone with the key can pull it" beside the key instead
  of three sentences above it, and names what a publish actually sends: the
  foundation document and every connected component document. The setup command
  now wraps so the whole command is visible, rather than scrolling the `npx
  spec-layer pull` half out of sight behind a scrollbar. **Rotate key** sits
  beside **Copy setup command** as a secondary button in the danger colour, so
  it reads as the destructive action it is without being buried, and the line
  beneath the two now names rotating rather than appearing to describe both.
  Before the first publish, the screen says where the key will come from.
- Plugin **Upgrade to Pro** and **Renew Pro** actions now open the live,
  product-specific Lemon Squeezy checkout instead of the broken generic
  checkout/store routes.
- Bumped the shared extractor compatibility identifier from `1` to `2` for the
  Foundation v5 extraction/export contract. Existing connected component docs
  may request one rebuild after upgrading because component and Foundation
  links intentionally share this opaque compatibility id; their canvas hash
  projection itself did not change.
- The Figma plugin adds a Remove key action and clearer License status copy
  that distinguishes a proxy outage from an expired subscription or an
  unactivated key.
- The repository now requires Node.js 22, matching Wrangler and Miniflare.
  CI validates a full dependency audit and bundles the proxy with
  `wrangler deploy --dry-run` without uploading it.

### Removed

- Retired the local Next.js docs app, the `@spec-layer/format` package, the
  strict Markdown specification, Markdown/ZIP downloads, and the old **Send
  to docs** path. The supported product is the Figma plugin, its proxy, and
  the landing site; **Copy for AI** is the portable context surface.

## [1.0.0] - 2026-06-15

### Changed

- Simplified the Figma plugin's **Send to docs** flow: the primary action is now a **Send to docs** button beside **Download .md**, and the docs URL plus Figma file source moved to a dedicated **Settings** tab. The common case (saved file, default URL) needs no configuration; missing Figma keys are prompted inline at send time.

### Removed

- Removed the `SPEC_LAYER_TOKEN` access token and its plugin field. For a localhost-only tool the token was setup friction; the plugin's opaque origin is now permitted automatically. Same-origin enforcement and the loopback host allowlist remain the protection for the local API, and unlisted cross-origins are still rejected.

## [0.1.0] - 2026-06-15

### Added

- Open Markdown design-system specification with reference component examples.
- Deterministic Figma component extraction, selected-component review, Markdown download, local delivery, and bulk ZIP export.
- Local Next.js documentation app with filesystem navigation, search, inline section editing, Figma previews, and configurable content roots.
- Inbox workflow with import summaries, individual and bulk save, per-item delete, clear-all, and destination-folder selection.
- Optional Anthropic guideline filling for Definition, Accessibility, and Do's & Don'ts, including bulk placeholder fill, section regeneration, visual context when available, caching, and stale-write protection.
- MIT license, contribution guide, security policy, code of conduct, issue forms, pull request template, CODEOWNERS, Dependabot, and CI.

### Security

- Loopback-by-default server binding and explicit host/origin validation for local APIs.
- Bearer-token authentication for allowed cross-origin clients such as the Figma plugin.
- Request-size and bounded ZIP expansion limits.
- Atomic owner-readable settings writes and strict HTTPS Figma URL validation.
- Generated inbox content, local credentials, caches, sidecars, and editor state excluded from version control.

### Changed

- Upgraded the web app to Next.js 16, React 19, ESLint 9, and Vitest 4.
- Improved keyboard support, focus handling, dialog semantics, visible focus styles, and reduced-motion behavior.
- Clarified that `status` is optional metadata and that Spec Layer does not enforce an approval workflow.

### Known Limitations

- The web app is a trusted localhost tool, not a hosted or multi-user service.
- Workspace packages are private implementation modules and are not published to npm.
- GitHub synchronization, drift detection, and an MCP server remain roadmap items.

[7.1.0]: https://github.com/sandroleks/spec-layer/releases/tag/v7.1.0
[7.0.0]: https://github.com/sandroleks/spec-layer/releases/tag/v7.0.0
[6.0.0]: https://github.com/sandroleks/spec-layer/releases/tag/v6.0.0
[5.1.0]: https://github.com/sandroleks/spec-layer/releases/tag/v5.1.0
[5.0.0]: https://github.com/sandroleks/spec-layer/releases/tag/v5.0.0
[1.0.0]: https://github.com/sandroleks/spec-layer/releases/tag/v1.0.0
[0.1.0]: https://github.com/sandroleks/spec-layer/releases/tag/v0.1.0

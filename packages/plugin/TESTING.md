# Figma Plugin Testing

## Setup

```bash
npm ci
npm run build:plugin
```

Import `packages/plugin/manifest.json` through Figma desktop's development
plugin menu. The plugin needs no local server and no account to run.

`npm run build:plugin` builds the current vNext UI. There is one production UI
and one bundle; no legacy build flag or alternate UI artifact remains.

## Pre-merge pass

Before merging a branch that touched the plugin, walk these in order. Each one
covers something unit tests cannot reach, roughly highest risk first:

1. **Create component docs** on a component set with two variant axes.
2. **Generate Foundation docs** and exercise file-wide **Copy for AI**, which
   copies a DTCG resolver document.
3. **Doc frame content**, where most rendering regressions show up.
4. **Library**, including component and Foundation rows and scoped copies.
5. **Download skill**, which is a blob save the unit suite cannot reach.
6. **AI-writing allowance** and **License**, which need a real proxy round
   trip and cannot be faked locally.
7. **Settings**, global search, keyboard, and visual checks.

Two things worth knowing before you start:

- The manifest points at the production proxy. Activating a real license here
  affects the live service.
- Deploy order matters. The plugin sends `Bearer key:instanceId`; an older
  deployed proxy reads that whole string as the key and silently falls back to
  the free tier. If licensing behaves oddly, confirm the proxy is current
  before debugging the plugin.

## Network model

The only network destination the manifest permits is the Spec Layer proxy:
`https://api.spec-layer.com`. AI writing is generated through this proxy,
which enforces free-tier quotas and Pro licenses. There is **no Anthropic API
key** in the plugin: no API key is requested, entered, or stored. Every
request also carries the build's version in an `X-Plugin-Version` header,
and the proxy records one usage data point per request (route, outcome,
tier, client version, status, duration, sizes and counts), never content;
`packages/proxy/README.md` lists the columns.

While **Send anonymous usage data** on the Settings About tab is on, which it
is by default, the plugin also posts usage events to the same proxy
(`POST /v1/events`): which features were used and which errors showed, as
catalogued names, tokens and counts under a random install id, never a
name, a description, prose or a Figma user ID. Turning the switch off sends
that change as the last event and deletes the id; turning it on mints a new
one. A development build has no version stamp and sends no events at all,
so this pass exercises the switch, not the sending.

Free users receive 20 generations per UTC calendar month. Pro has no fixed monthly cap for normal individual use, subject to fair
use and rate limits. Component requests carry a structured summary and, when it
fits the export limits, a rendered image of the selected node. Foundation group
requests carry token names and resolved values without an image.

## Create component docs

1. Select a component or component set and run the plugin.
2. Confirm the component name is shown (and the atom notice appears for
   `.`-prefixed components).
3. Toggle **AI writing**. On the free plan it enables without an API or license
   key while allowance remains.
4. Pick sections and, for a component set, the variants to document. Click
   **Create docs** and confirm a `<Name>: Documentation` Section holding frames
   named 1 Usage, 2 Specifications and 3 Accessibility is placed next to the
   component. Re-running replaces the previous Section in place.
5. With a component selected and no document created, click the footer's
   **Copy for AI** and paste into a plain text editor. Confirm it is a YAML
   brief for the live source that says `kind: component`, carries token values
   when Foundations have been read, and does not mention saved guidelines. It
   must not change the canvas. Then open **Library**, use a row menu's **Copy
   for AI**, and confirm that brief still includes saved guidelines when the
   document has them.
6. Move a generated Section to another page, reselect its component on the
   first page, and run **Create docs** again. The doc is rebuilt on the page
   it was moved to, the toast says it was updated, and the component screen
   still shows the component: the page switch that places the rebuilt
   Section must not empty the panel. Then start a Foundation build and, while
   it runs, try **Create docs** on a component. No component build starts
   (the panel refuses a second build before asking the canvas for one), and
   the finished Foundation docs carry the brand theme, not the component
   doc's leftovers.
7. Start a Foundation build with enough collections selected that it takes a
   few seconds, and while it runs, select a different component on the page
   you are viewing. Once the toast says the build finished, confirm the
   component screen shows the component you selected during the build, not
   whatever was selected before you clicked **Create docs**.
8. From **Library**, click **Update** on a Foundation doc that lives on a
   different page than the one you are viewing, and while it runs, select a
   different component on your own page. The canvas returns to your page
   once the toast says the doc updated (it never stays on the other doc's
   page), and the panel shows the component you picked there during the
   build. Repeat clearing your selection instead of picking a component
   partway through: the panel goes back to its empty state once the toast
   shows, rather than keeping the last component shown.
9. Make a build fail while the selection stays on the component (for
   example, select a component whose fonts cannot load, and leave the
   selection alone while **Creating docs…** is showing). Confirm the failure
   appears as a banner above the footer buttons and stays there with no
   toast, including after the build ends and the panel settles; **Create
   docs** and **Copy for AI** remain enabled; reselecting the same component
   keeps the banner; the banner clears on the next **Create docs** or when
   you select another layer, with no toast once you have seen it. Then
   repeat the failing build and select a different component, or clear the
   selection, while it runs: changing the selection during a failing build
   still surfaces the failure as a toast, because the selection changed
   before you could see the banner, and the panel shows the new selection.
10. Select a large component set and wait for the panel to show it, tick a
    non-default variant, then click five layers inside the set in quick
    succession. The panel keeps the component without going back to
    reading, the variant stays ticked, and Figma stays responsive. Rename a
    layer in the set and click inside it again: the panel reads it again.
    Rename a variable the set binds and click inside it: it reads again.
11. With AI writing on, **Create docs** for a component, click a layer
    inside the same set, and press **Create docs** again: the header's AI
    count drops once, not twice. Edit the component's description and press
    **Create docs**: a new draft is requested.
12. Build a component set with Figma slots: one slot with a description,
    two preferred components, **Only allow preferred instances** and a
    minimum and maximum, holding one instance of a preferred component; one
    slot with **Display an empty slot by default** on; and a hidden slot a
    boolean shows. **Create docs** finishes without an error. Properties
    reads Type **Slot** for each slot, Values lists the preferred names,
    "only these" and the limits, Default names what the slot holds (with
    "display empty by default" where that setting is on), and the slot's own
    description fills its Description cell. The Anatomy legend marks each
    slot "Slot" and lists nothing inside it, and Related does not name the
    component the slot holds. **Copy for AI** carries `type: slot` under
    `api.slots` and `slot` and `default_content` on each slot part.
13. Make one preferred component of that slot a library component that no
    layer in the set shows. The Values cell reads "1 component not found"
    and **Copy for AI** carries an `unresolved-slot-content` finding with
    its key. Put an instance of it in the slot: the Values cell names it.
    Disable the library: nothing changes, and a Library check reads **In
    sync**. Record how long the component screen takes to read the set on
    a file with many pages when a preferred key is in none of them.

14. **Your words survive Update docs.** Create docs with AI writing on.
    Rewrite one AI line on the canvas, turn AI writing off, and press
    **Update docs**: every writing section keeps its text. Turn AI writing on
    and press it again, twice: your line is still there, and the sections you
    did not touch have new text. Type over a placeholder and press **Update
    docs**: the text stays. Then change a word in the Tokens table and press
    it: a dialog says the edit will be replaced, and **Cancel** leaves the doc
    as it was.
15. **What you put in the Section survives.** In a doc's Section, place a
    picture beside the frames and drag the source component into the empty
    space. Press **Update docs**, then **Update** in the Library. Both are in
    the new Section, in the same place, and an instance of the component
    elsewhere still points at it. The Library row does not read **Edited**.
    One Undo brings the old doc and the items back together. Repeat on a
    Foundation doc.
16. **Dropped on a frame.** Drop a picture, a text note and the source
    component onto a generated frame, so Figma puts them inside it, and draw
    an arrow over it with **Ignore auto layout** on. Update the doc. No dialog
    appears; the arrow is over the same spot, and the rest are below the
    frames. Add a bullet to a writing section by duplicating one: it stays in
    the section and nothing appears below.
17. **A doc from an earlier version.** Repeat row 15 on a doc built by 7.0.0:
    no old generated frame is left behind, with one of its frames renamed
    too. Drop a photo on one of its frames first: it is below the doc after.
    On a doc built by 5.x, edit a Do and a line under Accessibility, then
    update: both edits are in the new doc.
18. **Changed while it builds.** With AI writing on, press **Update docs** and
    type in the doc while it is writing. The panel says the doc changed and
    was left as it is, and your words are there. Press it again: the doc is
    rebuilt with them, and the AI count drops once in all.
19. **Not its doc.** Detach a doc, then press **Create docs** for its
    component. The button reads **Create docs**, the detached doc stays, and a
    new one is placed beside the component. Do the same with an empty Section
    of your own named "<component>: Documentation": it stays.

Rows 12 and 13 were added on 2026-10-11 for Figma slots and have not been run.
Rows 14 to 19 were added on 2026-12-22 and have not been run.

Also verify a nested selection resolves to its enclosing component and a
non-component selection shows an actionable empty state with no toast. Click
a frame, a text node, and one of the plugin's own Sections while the panel is
open: nothing should pop up on the canvas.

## Generate Foundation docs

1. Open **Foundations** and wait for local variable collections and
   text styles to finish loading. Use **Refresh sources** after changing the
   Figma file and confirm the list updates without creating Sections.
   Then select a component, change a variable value, come back to
   **Foundation documents**, click **Refresh sources**, select the component
   again, and run Library **Copy for AI** on it. The copied token value must be
   the new one: the selection message no longer carries the foundation dump,
   so this checks the refreshed dump still reaches the component copy.
2. Exercise **Select all** / **Clear all**, individual source selection, and a
   collection large enough to split. Confirm row and button frame counts match
   the Sections that are created.
3. Click **Create docs** and confirm collection and text-style Sections use the
   current frame theme, include only selected sources, and appear in Library.
4. Click the Foundations footer's **Copy all for AI** and paste into a
   plain text editor. Confirm it is a single line of compact JSON that a
   formatter can pretty-print, with `"version": "2025.10"`, one set or modifier
   per collection named exactly as in Figma, `$type` and `$value` on every
   token, `{Collection.path}` references for aliases, and a
   `$extensions["com.spec-layer"]` block carrying `content_hash`,
   `completeness`, `code_syntax`, and a `report` array. Every unresolved
   library alias in the file must appear in `report` and nowhere else.
   Confirm the complete file-wide vocabulary is present regardless of source
   selection, and no canvas objects are created. Note the size the toast
   reports, if any; it appears above 200 KB and is measured in kilobytes.
5. Click the copy icon on one collection row and paste. Confirm the document
   contains that collection with all of its modes plus only the collections
   its aliases need, that the "included" checkbox did not toggle, and that the
   copy is much smaller than the whole-file copy. Repeat for the **Text
   styles** row and confirm only `sets["Typography styles"]` and its
   dependency collections appear. Repeat for the **Effect styles** row and
   confirm only `sets["Effect styles"]` and its dependency collections appear.
6. If AI group descriptions are enabled, confirm a failed or refused AI
   request still creates deterministic Foundation Sections and reports that it
   went without descriptions.
7. In a collection with a variable whose Web code syntax is longer than the
   Name column (about forty characters), and a text-styles or effect-styles
   source with more than four modes' worth of omitted names, generate the
   docs. The code-syntax chip wraps inside its cell instead of running under
   the next column, and the "Modes not shown" footer line wraps at the prose
   measure.
8. In a color collection with two or more modes, name the colors so contrast
   pairs are found (for example, include "background" and "foreground" in
   the token names), rename one mode to something about forty characters or
   longer, and generate the docs with contrast shown. The long mode name,
   used as the label over its own contrast grid, wraps rather than widening
   the card.
9. **Packed docs.** Use a collection of more than 150 variables spread over
   many small top-level groups, for example twenty groups of ten. Create
   docs. It makes a few docs, not one per group: each holds whole groups in
   their Figma order, at most 150 rows unless one group alone is larger, and
   no group is split between two docs. Each title names the first and last
   group ("components · Button to Pagination"), and each footer reads "Part
   2 of 5, covering" and lists every group in that doc. Create docs again
   without changing the source: each doc is replaced in place and none is
   added. Every row reads in sync in Library.
10. **Variables with no group.** Use a collection of more than 150 variables
    with no slash in any name. Create docs. It makes one doc titled with the
    collection's name, not one per variable. Then add 150 or more variables
    in named groups to the same collection and create docs again: the
    ungrouped ones stay together in one doc, and that doc's footer lists
    them as "the variables that are not in a group".
11. **Docs from the old split.** In 7.0.0, create docs for the collections
    from rows 9 and 10, then open the file in this build. A doc for one
    named group still reads in sync and updates as before. A doc for one
    ungrouped variable reads **Source missing**, offers no **Update**, and
    says under its title that variables that are not in a group now share one
    doc, and to create that collection's docs again, then delete this one.
    Create docs again: the packed docs appear beside the old ones, and no
    old doc is removed or overwritten.

### Foundation Context v5 Copy matrix

Run this matrix against a development plugin build before releasing a change
to Foundation extraction or Copy. The clipboard is a Design Tokens Format
Module 2025.10 document; the checks below name fields at that top level and
under its `$extensions["com.spec-layer"]` block.

1. Copy an ordinary local file twice without editing it. Both copies must
   have `"version": "2025.10"`, a `schema_version` of `5.2.0` under
   `$extensions["com.spec-layer"]`, and a matching `content_hash`; export
   ids and timestamps play no part in it. Every declared mode appears as its own
   resolver context (a single-mode collection is a `set` instead of a
   `modifier`, with contexts named after the modes and a `default`); a token
   with no value for some mode is simply absent from that mode's source,
   with a matching `value_omitted` entry in `report`.
2. Copy a collection containing a cross-collection alias. The selected
   collection and every complete transitive dependency collection must
   appear as their own set or modifier, and every `{Collection.path}`
   reference must resolve to a token actually present in the document; no
   reference may dangle. A grouped/split frame row must still copy the
   complete collection and all modes.
3. Copy a text-style Library row. It must have `sets["Typography styles"]`
   with every requested typography style and add only the collections
   required by bound property tokens; it must not include unrelated
   collections or `sets["Effect styles"]`. If two tokens or two styles
   collide on the same escaped path, confirm `report` carries a
   `path_collision` entry: both colliding tokens are dropped, while for
   styles only the later one is dropped and the first keeps the path.
4. Test an enabled/readable external library and an unavailable/deprecated
   one. Neither alias ever appears as a value in the tree; `report` carries
   a `value_omitted` entry with `reason: "source_library_unavailable"`,
   plus `source_library_name` when Figma exposes it.
5. Simulate a local variable read failure. A known local id's omission must
   never read as `source_library_unavailable`, and
   `$extensions["com.spec-layer"].completeness.collections` must read
   `partial` or `unavailable`.
6. Use two modes with one display name. Both value sets must survive as
   separate resolver contexts, distinguished by appending the mode id to
   the otherwise duplicate label (for example `Light [ModeID:...]`).
7. Check a `GAP` float, a `FONT_WEIGHT` float, and a float whose scopes
   state no unit. Expect `{ $type: "dimension", $value: { value, unit:
   "px" } }`, `{ $type: "fontWeight", $value: <number> }`, and `{ $type:
   "number", $value: <number> }` respectively. The third case's
   `UNIT_METADATA_UNAVAILABLE` diagnostic is not in the clipboard:
   diagnostics stay in the canonical artifact, and the clipboard carries
   `report` instead.
8. Check a half-precision and a fully precise color. `$value.hex` is the
   canonical hex and `$value.components` are the precise source channels,
   even where they differ from what the hex alone would round to. A
   corrupt-color fixture must be absent from the tree with a
   `value_omitted` report entry, never a clamped black or white value.
9. Check a multi-hop alias, a cycle, and depth exhaustion. A resolved alias
   references its direct target only, as `{Collection.path}`, never the
   chain's terminal value. An unresolved case (a cycle or exhausted
   resolution depth) is absent from the tree with a `value_omitted` report
   entry naming the reason, and must not crash the UI.
10. Copy with existing generated group descriptions, then change only their
    wording and copy again. The matching group's `$description` in the
    tree must update while `$extensions["com.spec-layer"].content_hash`
    stays unchanged.
11. Exercise the large-payload manual clipboard fallback. Its line-count
    caveat and modal must remain available for the DTCG document text.
    There is no byte/line ceiling against the canonical artifact to check
    here: the resolver's inlined sources are full per-mode files, not a
    summarized profile, so `copyFoundation.test.ts`'s size-caveat tests are
    the coverage for the 800-line threshold itself.
12. **Motion variables.** In a file with a `TIMING` variable and `EASING`
    variables (one custom cubic bezier, one preset such as Ease out, one
    custom spring, one Hold), build the collection doc. The timing row reads
    "0.3 s" with no scale drawing; the cubic bezier row reads "Cubic bezier
    0.2, 0, 0, 1" and draws a small curve above it; the preset reads its
    name and draws nothing; the spring reads "Spring, bounce 0.3"; Hold reads
    "Hold". Copy the collection: the `TIMING` token is `$type: duration` with
    `{ value, unit: "s" }`, the cubic bezier is `$type: cubicBezier`, and
    the preset, spring and Hold are absent from the set files with one
    `type_not_expressible` entry each in `report` naming the preset.

## Doc placement

Every newly placed doc keeps at least 80px from anything beside it and 64px
from the edge of a Section that holds it. A doc that stays where you put it
is exempt (row 6). Check each with the Section selected and its position
read from the design panel.

1. **On a page.** Put a component on a page with a frame 100px to its right.
   Create docs. The doc Section sits below the component, not over the
   frame, and not far away on the page.
2. **In a Section with room.** Put a component near the top left of a large
   Section placed far from the page origin (for example at 4000, 2000).
   Create docs. The doc is inside that Section, beside the component, and
   the Section's size does not change.
3. **In a full Section.** Shrink the Section until the component nearly
   fills it and create docs again from a fresh component. The doc is inside
   the Section and the Section grew right or down only: its top left corner
   did not move, and nothing else in it moved.
4. **Growth blocked.** Make a new Section 200px wider than the doc from
   row 2 and 128px taller than a duplicate of the row 2 component. Put the
   duplicate 64px in from the Section's top left corner, so it nearly fills
   the Section's height, and create no doc for it yet. Put a second Section
   100px to the right of the first. Create docs for the duplicate. The doc
   is inside the first Section, below the component, and that Section grew
   down only: its width and its top left corner did not change. The second
   Section did not change.
   Then set the same scene up again with another new Section and duplicate,
   and also put a third Section 100px below the first. Create docs. The doc
   goes beside the first Section on the page, inside none of the three
   Sections, and no Section changed size.
5. **Variants and frames.** Create docs for a component set inside a Section,
   then for a component inside a plain frame inside a Section. Each doc is
   in the Section, beside the set or the frame, not inside the frame.
6. **Moved by hand.** Drag a doc somewhere else, 40px from another node, and
   regenerate it. It stays where you put it. Then add sections to the doc so
   the rebuilt doc grows into its neighbour, and regenerate. It moves back
   beside its component instead of overlapping.
7. **Several in a row.** Put five components side by side 50px apart and
   create docs for each in turn. No two docs overlap and none covers a
   component.
8. **Foundations.** On a page with no foundation docs, scroll to an empty
   area and create docs for three collections. They appear near the middle
   of the view, side by side, not far right of everything on the page. Run
   it again with one more collection selected: the existing docs stay put
   and the new one lines up beside them.
9. **Foundation update.** From **Library**, update a foundation doc that has
   grown into a neighbour. It moves to the nearest clear spot; one that
   still fits stays where it is.
10. **Locked and hidden Sections.** Put a component in a Section with room
    and lock the Section. Select the component in the layers panel and
    create docs. The doc is not inside the locked Section; it sits beside
    it, in the Section that holds it or on the page. Repeat with a fresh
    component in a hidden Section instead of a locked one: the doc is not
    inside the hidden Section either.

## Doc frame content

Build one component Section with every section enabled, against a component
set that has at least two variant axes and a hardcoded paint. Check that:

1. **Anatomy** switches between **Diagram**, **Table**, and **Both**. Diagram
   numbers match table rows, and nested components show depth and main name.
2. **Measurements** respects the size, padding, and spacing lenses. Selecting
   none falls back to all three instead of producing an empty section.
3. **States** uses lifecycle-ordered columns and caps large row sets with a
   note rather than an unbounded grid.
4. **Variants** gives the default variant all rows and other variants only
   differences, with a same-as-default count for the rest.
5. **Tokens used** preserves conditions and shows hardcoded paint as a raw
   value instead of inventing a token.
6. Unchecking a section removes it; unchecking a whole group removes its group
   heading.
7. **Hidden elements, off.** On a component with two boolean-controlled layers
   off by default (a Chip with `Icon left` and `Icon right`), generate with
   **Document hidden elements** unchecked. The frames match a build of the
   same component from this build with the option never turned on, and the
   Library badge reads in sync.
8. **Hidden elements, on.** Generate the same component with the option
   checked. Both icons appear in Anatomy with "Shown when Icon left is true"
   in the legend, and in every States, Variants, and Measurements instance.
   Pins land on the icons.
9. **Update keeps the option.** Update the doc from row 8 via the Library. The
   icons stay, and the row reads in sync afterwards.
10. **Variant inside a set.** Row 8 on a component set, so the boolean
    definitions are read from the set, not the variant.
11. **No bound layer.** On a component with no boolean-controlled layer, the
    option's switch does not appear above the section list.
12. **Callout order.** In row 8's Anatomy, the pins ascend left to right
    (1, 2, 3 on a horizontal component), each pin sits over the part its
    legend row names, and no leader line crosses another. Unit tests fix the
    part ORDER but not where a pin lands, which is measured live.
13. **Hierarchical numbers.** In the same legend, a nested row reads "2.1"
    rather than a whole number, and the pill badge is not clipping the text.
    Depth-0 rows count 1, 2, 3 with nothing skipped.
14. **Tokens for a revealed part.** In row 8's **Tokens used**, each revealed
    icon has its own part group with real token names. Turn the option off,
    regenerate, and confirm those groups are gone. The extraction fix is unit
    tested; what this proves is that the icons in your file carry bindings at
    all, and that the group headers read sensibly.
15. **The switch survives a section change.** With the option on, uncheck
    Anatomy and check it again. The switch stays visible and stays on, and the
    other sections still show the revealed icons.

Rows 7 to 11 were added on 2026-09-10 and have not been run. Rows 12 to 15
were added the same day, after the review that found the callouts reading
2, 1, 4 and the Tokens section empty for a revealed icon.

16. **True size, small component.** Generate a checkbox. The anatomy instance
    and the measurement instance render at their real pixel size; every
    anatomy part carries a thin outline around what it draws (the label's
    outline hugs the word, not the layer's full width) and each pin's leader
    ends on its outline; pins fan out with elbow leaders and no two overlap;
    measurement badges on the right rail do not overlap; the measurements
    table under the diagram lists gap, padding, radius and border-width
    bindings only, never a fill or a text style.
17. **Downscale note.** Generate a component wider than about 1300px. The
    frame widens first; if the instance still shrinks, "Shown at N%" appears
    under the anatomy and measurement diagrams. The Variants and States
    matrices show every instance at true size: a wide component gets one axis
    value per band with a slot spanning the column, and no preview shrinks.
18. **Rebuild from 5.1.0.** Open a file with a doc generated by 5.1.0. The
    Library row reads "Rebuild needed" and the banner "Some docs are from an
    older plugin version" appears. Rebuild it: Overview, Variants guide, Anatomy roles, Do and Don't,
    Semantics and Content survive; keyboard bullets that opened with a key
    became table rows; Configuration is now Properties.
19. **AI writing off.** Generate with AI off on a component that has a Figma
    description of more than one sentence. The header subtitle takes the
    description's first sentence and the Overview section below it shows the
    rest, both untagged: edit the description in Figma and Update replaces
    both. Only Figma-backed sections render, no placeholder text appears
    anywhere, and the result message names each omitted section with its
    reason.
20. **Keyboard table.** With AI on, a Button gets a Keyboard table with chips;
    a Divider gets none and the result says "Left out Keyboard: nothing to
    show."
21. **Display names.** A component named `checkbox` titles as "Checkbox"; a
    layer named `checkboxItem` reads "Checkbox item" in the legend; the
    Section and layer names keep the raw name; boolean matrix headers read
    as typed ("isInvalid: true"), not uppercased.
22. **Do and Don't colours.** The DO cards carry a faint green fill, a green
    border and a green DO label; the DON'T cards the same in red. The rule
    and reason text read as before, and both labels are legible at 100% zoom
    on a light and a dark header theme.
23. **Code spans.** A Semantics bullet with a code span renders it in Medium
    weight with no backticks; after Update the bullet still reads the same.
24. **Description drift.** Edit the component description in Figma. The
    Library row reads "Update available" and the change list names the
    description; Update refreshes the Overview and subtitle.
25. **AI writing on, free plan.** Select a checkbox component set that has a
    Figma description, tick every section, and generate with AI writing on
    while signed in with no Pro key. Expected: the Usage frame shows the
    description's first sentence as the subtitle and an Overview, When to
    use and When not to use columns, a variants guide naming only real option
    values, and DO and DON'T cards with a reason on every card; the
    Specifications frame fills the Properties description column and draws
    the States matrix with no table under it; the Accessibility frame shows a Keyboard
    table with key chips, Pointer, Semantics and Content. No part, property,
    option or state name appears that the component does not have (compare
    against the Figma layers and properties). The quota meter shows
    `X-Tier: free` usage moved by one.
26. **AI writing on, Pro plan.** Repeat row 25 with an active Pro key.
    Expected: the same sections fill, the quota meter reads unlimited, and a
    second generation of the same unchanged component completes without the
    meter moving (the proxy replays the stored answer). The prose is written
    by Claude Sonnet 5.6; the canvas cannot show which model wrote it, so the
    proxy log (`wrangler tail`) is the evidence: the forwarded request names
    `claude-sonnet-5-6` with `output_config.effort` `low`.
27. **Rebuild with AI writing on.** Open a Library that holds a document
    built by 5.1.0 whose Keyboard section has hand-edited bullets, turn AI
    writing on, and press **Rebuild docs** in the banner above the rows.
    Expected: the button's tooltip reads "In docs made with AI writing, AI
    rewrites Keyboard and fills empty sections, if AI writing is on.
    Everything else is kept."; after the rebuild, Overview, Semantics and the DO and DON'T cards
    keep the old text word for word, When to use and the Properties
    descriptions appear for the first time, and the Keyboard table is
    rewritten as chips. With AI writing off, the same rebuild keeps every
    old section and adds nothing.
28. **Foundation overview is stored and drawn.** Build a colour collection
    with AI writing on. Expected: the group lines render as before, and one
    paragraph under 400 characters sits under the header band at the prose
    measure; the document's stored link carries the same text as
    `collectionOverview`. Editing the paragraph on canvas turns the Library
    row to "Edited".
29. **One overview per collection.** Build two collections in one run with AI
    writing on. Expected: each document carries its own paragraph under the
    header, the two paragraphs differ, and each stored link's
    `collectionOverview` matches its own frame.
30. **Overview without colour groups.** Build a collection holding only
    number variables with AI writing on. Expected: an overview paragraph is
    drawn and there are no group lines, since there are no colour groups.
31. **Reference chips.** In a collection where one variable defines a Web
    code syntax and another defines Web and iOS, build the doc. Expected:
    one chip per defined platform under those two names, with the exact
    identifiers Figma shows in the variable's settings; every other variable
    has no chip.
32. **Scales drawn to scale.** Build a collection holding one number
    variable per scope: gap, corner radius, stroke, opacity (a value between
    0 and 1), font size, line height, letter spacing, plus one with a gap
    value wider than its cell. Expected: each cell draws its glyph above the
    value at the true size (measure the bar and the radius square against a
    Figma ruler), the wide bar ends in a tick, and a variable scoped to all
    scopes shows the plain value only.
33. **Type specimens.** Build the Text styles doc for a file with a 48px
    style and a style bound to a size token. Expected: "The quick brown fox
    jumps over the lazy dog" set in each style at its true size, wrapping
    to the column; the metrics line matches Figma's inspector for that
    style; the bound size shows its token chip.
34. **Effect specimens.** Build the Effect styles doc for a file with a drop
    shadow style, an inner shadow style and a background blur style.
    Expected: the shadows fall on the tinted pane, the blur has a checkered
    backdrop behind its card, and each layer line matches the inspector.
35. **Effect row copy and library.** Click the copy icon on the Effect styles
    row and paste. Expected: a DTCG document with only `sets["Effect
    styles"]` plus the collections its bound tokens need. In My Library the
    row shows the effect glyph and reads "Effect styles".
36. **Pre-6.0.0 foundation doc.** Open a file holding a foundation doc built
    by 5.1.0. Expected: the row reads "Update available" and its change list
    carries one "New layout" item; Update renders the new layout and keeps
    the group lines and overview.

37. **Placeholders, AI off.** Turn AI writing off and create docs with every
    section selected on a component with no Figma description. Overview, When
    to use, Do and don't, Keyboard, Pointer and touch, Semantics and focus, and
    Content each show a dashed box with a **Placeholder** tag and muted
    guidance. The result line names them and says to fill them in.
38. **Filling a placeholder.** Type over the Pointer and touch guidance and
    the Keyboard row (for example `Shift + Tab`, `Moves focus back.`), then
    Update. Both render as normal sections with no dashed box; the others stay
    placeholders. The Keyboard row shows one key, `Shift+Tab`: a typed key
    cell is read as one combination, and only `or`, a comma or a slash
    separates alternatives. The Library does not report a hand edit for the
    typing, nor for deleting a **Placeholder** tag by hand before the Update.
    A known limit: a Keyboard row filled on one side only, or a Do or Don't
    card whose rule is still guidance, is dropped on Update and its guidance
    comes back, so what was typed into it is lost.
39. **Untouched placeholders never leak.** On the same doc, Copy for AI and
    check the brief carries no guidance text. Its `guidelines` block reads
    `origin: authored`, because a person wrote everything in it. With
    Settings on Markdown, the Interactions section reads "Written on the
    Figma canvas, not generated by AI." instead of the AI line.
40. **Duplicating a row.** Duplicate the filled Pointer bullet in Figma, edit
    the copy, Update. Both bullets survive. Duplicate a filled Do and don't
    pair, edit the copy, Update: both pairs survive, the copy right after its
    original.
41. **Motion section.** On a component set whose Default variant has a
    "While hovering" interaction changing to Hover (Smart animate, 300 ms,
    Ease out) and a child layer with an "On click" interaction changing to
    Pressed (Instant), enable Motion. The section sits after States and reads
    two rows: "Default | Hover | While hovering | Smart animate | 0.3 s | Ease
    out" and "Default | Pressed | On click (<layer>) | Instant | | ". Add an
    interaction that navigates to a frame outside the set: the row count does
    not change and Copy for AI's `validation` carries a
    `transition-target-outside-set` warning naming the layer. On a component
    with no interactions the section is omitted and the omission note says
    there was nothing to show.

Rows 16 to 24 were added on 2026-09-17 for Docs 2.0 Plan 1, rows 25 to 28
on 2026-09-18 for Plan 2, rows 29 to 36 on 2026-09-19 for Plan 3, and rows
37 to 40 on 2026-09-25 for writing placeholders. None of rows 16 to 40 have
been run. Before running them, open Plugins, Development, Figma Desktop
Bridge so the before and after screenshots can be captured for the review
record.

## Library

1. Generate two or three component and Foundation Sections. Confirm Library
   lists every connection with its source and page name and correct filter
   counts.
2. Use **View this doc on canvas** and, for a component, **View source
   component**. Confirm each focuses the intended object.
3. A fresh document reports **In sync**.
4. Change a source and refresh Library. Confirm **Update available**, then run
   **Update this doc** and verify replacement in place and a return to
   **In sync**.
5. Edit text in a writing section (the definition, a do or don't, an
   accessibility line, an anatomy part description). Refresh Library and
   confirm the row still reads **In sync**. Change the source, run **Update
   this doc**, and confirm the rebuilt frame keeps your edited text
   word for word, bold included, while its tables reflect the source change.
   Duplicate a do row before updating and confirm the extra row survives.
   Then edit a generated cell (a token table value). Confirm **Manually
   edited**, the confirm that says generated edits are replaced and writing
   sections are kept, and that an accepted Update replaces the cell edit and
   keeps the writing sections. Run **Copy for AI** on the edited doc and
   confirm the brief carries the edited text. Separately, edit an anatomy
   part description on its own (including a part whose name contains a
   colon, if the component has one) and confirm it survives an Update word
   for word: anatomy has the most fragile read-back rule of any slot.
6. Delete a source component or remove a documented Foundation scope. Confirm
   **Source missing** and that Update and **Copy for AI** are not offered.
   The row says why under its title, without opening anything: the source
   component is no longer in this file, the collection is no longer in this
   file, no group of that name is in the collection anymore, or, for a doc
   that covers several groups, none of its groups are. Rename the collection
   first and confirm the reason uses its new name. Undo the deletion, press
   **Refresh library**, and confirm the reason goes away.
7. Run **Copy for AI** on in-sync, update-available, and manually edited
   component rows. Each copy must say `kind: component`, `version: 5`, and
   `profile: ai`; read the live source; include saved AI guidelines when
   present; and leave the Section and link data unchanged. Every binding must
   carry a stable `source_id`. The embedded Foundation block must contain only
   referenced variables/styles and their complete local alias dependencies,
   while `foundation_hash` matches a whole-file Foundation copy from the same
   read. A rule used once carries `path`; otherwise-identical rules used on
   multiple nodes carry one ordered `paths` list with every exact path.
8. Run **Copy for AI** on a split or grouped Foundation row. Confirm the copy
   is the same DTCG resolver document shape as the file-wide copy, widened to
   the complete collection and all modes, with sets or modifiers for only that
   collection and any additional ones required by transitive local aliases. A
   text-style row's `sets["Typography styles"]` covers every requested style
   plus only its bound-token dependency collections, with no `sets["Effect
   styles"]` and no unrelated collection.
9. Confirm Update and Copy do not disturb the selection or settings on the
   Selected component screen.
10. **Detach this doc** first asks for confirmation in a dialog inside
    the panel. Confirm the dialog follows the current theme, Cancel leaves the
    row unchanged, Escape closes the dialog without also leaving the screen
    underneath, a click on the dimmed backdrop cancels, and focus returns to
    the row menu button afterwards. Accepting leaves the canvas Section in
    place while removing its Library connection. **Delete this doc** asks
    the same way and deletes the doc’s Section, and everything in it, only on accept. Also confirm that
    **Update this doc** on a row marked **Manually edited** shows its
    confirmation, and that **Update all** with an edited row shows one
    confirmation naming how many documents have hand edits.
11. Close and reopen the plugin. Library must survive because connections live
    in the document, not only on the device.
12. **Show changes** lists what changed. Generate a component doc
    and a Foundation doc. In the source component, change one bound token
    (rebind a fill to a different variable), one unbound value (a hardcoded
    padding number), and one variant value (rename an option). In the
    Foundation source, change one variable value in one mode. Refresh
    Library. Each row reads **Update available**. Open **Show
    changes** on each: the panel says "Comparing…" briefly, then lists each
    edit exactly once with its before and after value, spelled "changed to",
    under the right group (Tokens, Unbound values, Variants for the
    component; Tokens for the Foundation). The rebound fill is one Tokens
    item, not a "Removed" line plus several "Added" lines: the first line
    reads "Part / fill: old changed to new" and a quieter second line reads
    "1 of N variants:" followed by the axis values of the variant you edited,
    with axes left at their default collapsed to "others at default". The other
    variants of the same part are not mentioned, and no token name repeats
    within one line. No item names anything you did
    not change. Run **Update this doc** and confirm the row returns to
    **In sync** and the panel is no longer offered.
13. A doc whose stored baseline was dropped shows "Source changed" with
    "Update this doc once to enable change lists." and offers no list. To
    produce one, document a component large enough that the console logs
    `[Spec Layer] baseline dropped`, change its source, and refresh the
    Library. Run
    **Update this doc**, change the source again, refresh, and confirm
    the list now appears.
14. On a plugin that has never stored a format, Settings > Export shows
    **Markdown** checked. Run **Copy for AI** from the
    component screen's footer and from a component row's menu, and paste each
    into a plain text editor. Each opens with `---` and `spec_layer:` over
    `kind: component` and `profile: markdown`, then `# <component name>`, and
    the toast reads "Copied as Markdown." followed by the usual caveats. On a
    component with generated guidelines, no section carries a "Written by AI"
    line; a section written on the canvas still reads "Written on the Figma
    canvas, not generated by AI." Choose
    **YAML** again: the toast reads "Copied as YAML." and the payload is the
    same YAML brief as before this build.
15. With Markdown chosen, run **Copy for AI** on a Foundation row and on the
    Foundations screen. Both still copy the DTCG JSON document, and the toast
    still begins "Copied." and names no format.
16. Open Library on a file with several component docs and wait for every row
    to settle. While they do, the line under the filters reads **Checking
    for source changes** with a bar and a count, and nothing floats over the
    last rows. When the last one lands the same line reads **Checked just
    now**, and no row moves at either moment. Switch to Foundations and
    back. Confirm no row returns to **Checking…**, no progress appears, and
    the line still reads **Checked just now**. Stay on the Library and
    confirm it changes to **Checked 1 min ago** about a minute after the
    rows settled, without any interaction, and not up to a minute later
    than that.
17. Edit a documented component (move a layer or change a padding value),
    switch to another tab and back to the Library. Confirm the check runs,
    rows settle from the top of the list down, and the edited row reads
    **Update available**. Undo the edit, switch away and back: the check
    runs again and the row returns to **In sync**.
18. On a file with at least ten component docs, open Library and switch to
    Foundations while the line under the filters still counts checks.
    Confirm the count stops. Switch back: it continues from where it
    stopped, not from zero. While a check runs, pan and zoom the canvas:
    Figma should stay responsive, with at most brief pauses between rows.
19. Change a **color** variable's value that a documented Foundation uses,
    switch tabs and back. The Foundation row does **not** change on its own
    (the plugin does not see color, string or boolean value edits) and any
    component row bound to that variable stays **In sync**, as it would
    after a Refresh too. Click **Refresh library**: the Foundation row reads
    **Update available**, the component rows stay **In sync**, and the
    line under the filters returns to **Checked just now**.
20. Change the value of a **number** variable bound to a documented
    component's padding or gap, switch tabs and back. The check runs on its
    own and the component row reads **Update available**; **Show changes**
    lists the layout change. Set the value back, switch away and back: **In
    sync**.
21. **Rename** a variable that a documented component binds, switch tabs
    and back. The check runs on its own and the component row reads **Update
    available**; **Show changes** names the old and new token. Rename it
    back, switch away and back: **In sync**. Repeat with a text style
    rename and with deleting an unused paint style: each triggers the
    check.
22. On a file with only Foundation docs, open Library. The line under the
    filters reads **Checked just now** as soon as the rows appear.
23. On a file with at least ten component docs, open Library and switch to
    Foundations while the line under the filters still counts checks. Open
    search, pick a component doc, and confirm the Library opens on that row
    and the count continues to the end, with every row settling. Close and
    reopen the plugin and, before ever opening the Library, pick a doc from
    search on another tab: the rows still settle.
24. Change the colour of a paint style, or the size of a text style, that a
    documented Foundation shows, from a page other than the one the docs are
    on. Switch tabs and back. The check runs on its own and that Foundation
    row reads **Update available**. Set the value back, switch away and
    back: **In sync**. (Style edits arrive as a document-wide style change;
    only color, string and boolean variable value edits are not seen, row 19.)
25. On a file with a doc built by 5.1.0 or earlier, open Library. That row
    reads **Rebuild needed** and the rebuild banner is up as soon as the
    rows appear, not partway through the check, and the list does not move
    when the check finishes. The count under the filters leaves that doc
    out: it has no source check to run.
26. On a file with docs built and checked by the previous release, open
    Library on the new build and wait for the check: every doc built by
    6.0.0 reads **Rebuild needed**, because `EXTRACTOR_VERSION` moved to
    `'4'`, and no row reads **Edited** that was not edited. (Hand-edit
    detection now finds tagged layers with one native search; a mismatch
    here would mark every doc edited.)
27. With at least five component docs checked, **Update** one drifted row.
    When it finishes, the other rows keep their badges without a new check
    count, the updated row reads **In sync**, and the line under the filters
    keeps the earlier check's time. **Update all docs** on several drifted
    rows: none of them is checked again afterwards. **Refresh library**
    then checks every row.
28. On the component from Create component docs row 12, change a preferred
    component, the maximum, and what the slot holds, then open **Show
    changes** on its row. Each change has its own line ("preferred
    content", "limits", "default content"), and the badge and the list
    agree.

Row 28 was added on 2026-10-11 for Figma slots and has not been run, so it is
not covered yet.

## To do

1. **The rail entry and the first scan.** With the plugin freshly opened in a
   file with component docs, confirm **To do** has its own entry in the
   rail, after Library. Open it before the first scan has finished and
   confirm it shows loading rows rather than an empty list, then the doc
   blocks when the scan ends, and that the subline reads "Checking N of M
   docs…" while checks run and the check time after. Open Library and
   confirm it has no writing filter and no writing line on its rows.
2. **Blocks, counts and the subline.** In a file with a component whose
   description is empty, a component with a slot property without a
   description, a doc whose When to use section is still a placeholder, and
   a Foundation doc over a collection with undescribed variables, confirm
   each doc has its own block with "N of M written", that the counts and the
   subline ("N descriptions and N sections left in N docs") match what is
   listed, and that a doc with nothing open is not listed.
3. **Rows at a glance.** On the Foundation block, confirm tokens sit under
   their parent path in Figma's order, each row shows the last segment of
   its name, a swatch per mode whose colour resolves, the alias each mode
   points at, and the full name and values on hover. A mode whose value does
   not resolve shows "Not resolved" and no swatch.
4. **Type and press Enter, the field in Figma, Update available.** Type a
   component description and press **Enter**. Confirm focus moves to the
   next field, the row reads "Saving…" then "Saved, checking…", the toast
   names the doc, Figma's description field shows the text, and the doc
   reads **Update available** in Library after the re-check. Confirm
   **Enter** never adds a newline, a pasted newline becomes a space, and
   **Esc** puts back what the field held when you entered it.
5. **A slot row.** Type a description for a slot property, press **Enter**,
   and confirm the text in the property's settings in Figma.
6. **A variable and a style on a Foundation block.** Save a variable
   description and a style description. Confirm each in the Variables panel
   and the style's settings, and that the Foundation doc reads **Update
   available** in Library.
7. **Done moves to Written this session.** Save a description and wait for
   the re-check. Confirm the row leaves the open list, the folded "Written
   this session (N)" count moves by one and opens to show it with a check,
   and the doc's count moves. A row is done only once the
   source no longer has the gap, not when you press **Enter**.
8. **A pass that finds the gap again.** Save a description, wait for the
   row to read done, then clear the description in Figma by hand and press
   **Refresh**. Confirm the row returns to the open list and the count moves
   back.
9. **Draft with AI, then Save all.** On a component block and on a
   Foundation block with more than 60 open fields, hover **Draft with AI**
   and read the field count and cost, then press it. Confirm the allowance
   ring moves by the number of batches of 60, every field gets a tinted
   draft with the AI mark or a note names how many did not, editing a draft
   removes the mark, and the footer reads "N unsaved". Press **Save all**
   and confirm every
   field lands in Figma. Close and reopen the plugin and confirm unsaved
   drafts are gone.
10. **Save all and undo.** After a **Save all** of several fields, press
    Edit > Undo once in Figma and record whether it removes every saved
    description, only the last, or none. No copy may promise undo until
    this row has a recorded result.
11. **Discard all.** With several unsaved drafts, press **Discard all**.
    Confirm it asks "Discard N?", that **Cancel**, Esc or a click elsewhere
    keeps every draft, and that **Yes** empties them without writing.
12. **The free allowance runs out mid-doc.** On the free plan with fewer
    uses left than a Foundation block has batches of 60 open fields, press
    **Draft with AI**. Confirm the fields from the batches that ran get
    drafts, the no-uses-left note names the allowance, and no note claims
    those drafts did not come back. Press it again: the drafts already shown
    stay and the allowance does not move. With no uses left at all, confirm
    the no-uses-left note shows and the fields stay editable.
13. **A refused save.** Delete a variable in Figma while its row holds a
    draft, then save it. Confirm the row keeps its text, the reason shows
    under the field, and typing clears it.
14. **On the canvas.** On a section row, press **Open in doc** and confirm
    the canvas focuses that section's placeholder. Build a doc whose Pointer
    and touch, Semantics and focus, and Content sections are placeholders
    and confirm its block lists each of the three by its heading under "On
    the canvas".
15. **The edited-doc note.** Edit a doc's generated text by hand. Confirm
    the "On the canvas" list says the doc was edited on the canvas. Run
    **Update this doc** and confirm the note goes away and the section list
    is current.
16. **A doc built before this version.** Open To do with a doc built by an
    earlier version. Confirm it lists no section rows until it is updated,
    while its description rows still list.
17. **Empty states.** In a file where every doc has been read and nothing is
    open, confirm To do says "Nothing left to do" and "Every description
    and section in your docs is filled." In a file where some docs could not
    be read, or the first scan has not finished, confirm it does not say
    that: it says "Not everything is checked yet" and names each reason,
    from "Checks are still running.", "Docs built before this version list
    their sections after an Update." and "Some docs could not be read." In a
    file with no docs, confirm it says "No docs yet" with **Document a
    component** and **Document foundations**.
18. **Foundation save keeps the component rows.** With several component
    docs checked, save a description on the Foundation block. The
    Foundation doc reads **Update available**; every component doc keeps
    its badge and its block, no new check count starts, and the Library's
    check line keeps the earlier check's time.
19. **The explainer.** On a first visit to To do, confirm the "Why fill
    these in here?" card shows above the docs and no card flashes before it.
    Press **Got it**, close and reopen the plugin, and confirm it stays
    closed; the info button beside the heading opens and closes it again.
    While it is open, check in Dev Mode whether a saved variable, style and
    component description shows, and record which: the card does not
    mention Dev Mode until this is known.

Rows 1 to 19 were added on 2026-10-19, rewritten on 2026-10-20 for the
Writing screen and on 2026-10-21 for the To do screen, and have not been
run, so none of them is covered yet.

## AI-writing allowance (free plan)

1. With AI enabled and no Pro key, confirm the header shows remaining free
   uses and the ring reflects the state.
2. Confirm the allowance offers **Upgrade** and License owns activation.
3. Exhaust the free quota or simulate it. Confirm the header reads **No free
   uses left** and offers **Upgrade**, and that on the component screen with
   AI writing on, one line under the switch reads **No free AI uses left
   until <date>. Sections marked AI will be drawn as placeholders.** with
   **Upgrade to Pro**. The ordinary **Create docs** action remains available,
   and turning the switch off removes the line.
4. Click **Create docs** with AI writing selected. The build must complete with
   deterministic documentation, draw the writing sections as placeholders,
   and report the exhausted allowance ("sections that needed AI were added as
   placeholders") without trapping the user in a dead-end footer state.

## License

1. Paste a Pro license key and click **Activate**. Confirm the plan card reads
   **Pro plan** with an **Active** badge, the header reads **Pro plan active**,
   and the connection persists across reopen.
2. An invalid or expired key shows the matching status; an expired key offers
   **Renew Pro**.
3. Click **Upgrade** from the free allowance and **Renew Pro** from the expired
   state. Both must open
   `https://speclayer-docs.lemonsqueezy.com/checkout/buy/077cd029-d066-4d03-9e12-4ec25a114ba6`.
4. **Remove key from this device** deactivates the device and returns the UI to
   the free plan.
5. **Manage subscription** opens the billing portal.
6. If the proxy is unreachable, the saved key remains and the UI reports a
   temporary verification problem rather than falsely marking it expired.
7. Force the disabled-key state (a key the proxy reports as disabled). The
   message names the support address, and **Email support** opens your mail
   client with the subject "Spec Layer license key". If nothing opens, the
   address in the message must still be selectable in the panel.

## Publish and pull

Publishing lives on its own screen now, behind the Library footer's **Publish**
action. The rows below start there.

- [ ] Reaching it: the Library footer shows three buttons that fit without
      wrapping in the widest state (trigger a failed source check so the primary
      reads "Refresh to retry"). **Publish** stays enabled during a refresh and
      during Update all docs, unlike the two beside it.
- [ ] The screen: **Publish** opens "Publish" with the rail still
      on Library. The back control and Escape both return to the list, and the
      list is where it was, not scrolled. Leaving by the rail and returning to
      Library lands on the list, not the publish screen.
- [ ] Publish (Pro license, file with foundation + 2 component docs): the footer
      reports "Collecting sources" then "Uploading library" while it runs and
      the primary reads "Publishing…"; a toast reads "Published 1.0.0. Anyone
      with the pull key can pull this version." (an update to an existing
      library reads "Published <version>. Developers get this version on
      their next pull."); the screen then shows the **Published**
      pill, a Last published line with the local date and time, and the
      Developer setup and AI agent setup blocks with their full text visible
      and a **Copy** each. Response arrived in under 30s.
- [ ] Pull: run the copied setup command in an empty directory; `.speclayer/`
      contains bundle.json, manifest.json, ai/foundation.yaml, and one YAML per
      component; the YAML matches what Copy for AI puts on the clipboard.
- [ ] Stored key: run the copied setup command in an empty directory inside a
      git repository. The output names speclayer.json, the .gitignore entry and
      the stored key, and never prints the key itself. `git status` shows no
      untracked speclayer.local.json. `spec-layer pull` and `spec-layer status`
      then both work with nothing in the environment.
- [ ] Stored key, no git: run the same command in a directory that is not a git
      working tree. It stores the key, says it left .gitignore alone, and pulls.
- [ ] Agent next step: after a successful setup the output ends by naming
      `npx spec-layer skill --install` and, when the directory holds a `.claude`
      directory, the path `.claude/skills/spec-layer/SKILL.md`. Running it
      writes that file; the file lists every pulled component with its path,
      the token collections with their modes, and carries no key. A second run
      reports the file unchanged.
- [ ] AI agent setup: the block shows the full numbered message under its own
      **Copy**, below the Developer setup block and above **Rotate pull key**, is
      present on a free plan, and Copy puts on the clipboard a
      numbered message whose first command is `npx --yes spec-layer setup` with
      the same id and key as the setup command, followed by
      `npx --yes spec-layer skill --install`. Pasting the message into a coding
      agent in an empty git repository ends with `AGENTS.md` written.
- [ ] Markdown setup: with Markdown chosen in Settings > Export, both setup
      blocks end their setup line with `--component-format md`, and each
      **Copy** puts exactly that on the clipboard. With YAML chosen the line
      carries no flag. Run the Markdown command in an empty directory; it
      needs `spec-layer` 0.10.0 or later, and `npm view spec-layer version`
      shows the `latest` npm serves. `speclayer.json` carries
      `"componentSpecsFormat": "md"` and `component-specs/` holds one `.md`
      page per component.
- [ ] Format switch: in that repository a plain `npx spec-layer pull` reports
      up to date; `npx spec-layer pull --component-format yaml` removes the
      `.md` pages and writes `.yaml`; `npx spec-layer show component Button
      --component-format md` prints the page; `--canonical` still prints JSON;
      `npx spec-layer show foundation --component-format md` refuses with
      "--component-format applies to components. The Foundation prints as its
      DTCG document."
- [ ] Same page both ways: open Foundations once so the plugin has read them,
      publish, and change nothing. With Markdown chosen, **Copy for AI** on a
      component's Library row must match that component's pulled
      `component-specs/<slug>.md` byte for byte. Use the Library row, not the
      component screen: the screen copies without saved guidelines, so it never
      matches a pull of a document that has them.
- [ ] Stored key, already tracked: after the no-git run above, `git init` in
      that directory, then `git add -A && git commit -m tracked` so
      speclayer.local.json is tracked. Re-paste the setup command: it refuses,
      says the entry is in .gitignore but git still does not ignore the file,
      names `git rm --cached speclayer.local.json`, and the stored key is
      unchanged. Run that command, re-paste again, and it stores the key.
- [ ] Stored key after a rotation: rotate in the plugin, then run
      `spec-layer pull` in the directory holding the old stored key. It fails
      with the message pointing back at the setup command. Re-pasting the new
      setup command reports that it replaced the stored key, and the next pull
      succeeds.
- [ ] Republish after editing a token: `spec-layer status` exits 2 and names
      the new publish time; `spec-layer pull` then `status` exits 0.
- [ ] Rotate pull key: a confirmation asks first on the device that holds the key; after it, the old command fails with the rotated-key message within about
      a minute; new command pulls. While a publish is running, **Rotate pull key**
      is disabled.
- [ ] Two files: publish file A, then open an unrelated file B and publish.
      B gets its own library id and key; pulling A's id still returns A's
      components.
- [ ] Second device (or a second Figma account on the same file): the publish
      screen shows the **Published** pill, the library id, that the key is
      stored on the device that published, and only **Rotate pull key**, with no
      command or prompt block. The Last published line shows the same date the
      first device saw. On the same account, rotating shows a "Pull key rotated."
      toast and both blocks, and the first device's old command then fails. On
      a different Figma account with no license, rotating shows "Only the
      account that published this library can rotate its key." and nothing
      changes.
- [ ] Gone library: publish, then rotate the license key (or publish the same
      file with another Pro license). The screen reports the library is gone
      or belongs to another account, publishes nothing, the pill returns to
      **Not published**, and the next publish creates a new library.
- [ ] Recorded date: publish, close the plugin, reopen it and open Publish. The
      Last published line shows the publish time without a new publish.
      **Read the guide** in the footer opens
      spec-layer.com/docs/quickstart/#publish-pull in the browser.
- [ ] Free plan publish and pull (no license key entered): the screen opens
      with the **Not published** pill and "10 of 10 free publishes left this
      month"; Publish creates a library and shows both blocks; the developer
      command pulls it. Publish again without changes: a toast reads "Nothing
      changed since the last publish.", the line still shows 9, and the Last
      published line keeps the earlier time. Edit a token and publish: the
      line shows 8. Open a second file and publish: the error line names the
      first file and offers Upgrade to Pro.
- [ ] Free plan at the cap: after 10 changed publishes in one month the status
      line names the reset date and Publish stays enabled.
- [ ] Lapsed Pro key with a library published while Pro: Publish updates it
      and the meter appears; Rotate pull key works.
- [ ] Broken source: delete a doc's source component, publish; the error names
      the component and nothing was published.
- [ ] First version: a file with a Foundation doc and two component docs,
      never published. Open Publish; the Version block reads "The first
      publish creates this version." with First version prefilled 1.0.0. Type `2.0` and see "Use three
      numbers, like 1.0.0."; restore 1.0.0. The primary reads "Publish 1.0.0".
      Publish; the toast names 1.0.0; the meta line reads "Version 1.0.0,
      published <local date>"; every group frame header and the Foundation card
      header carries a pill reading `v1.0.0 · Published`, right of the
      eyebrow and left of the logo when one is set.
- [ ] Hand-edit detector stays quiet: after that publish, open the Library;
      every row reads In sync, none reads Edited. Run Update on one doc; the
      pill is still `v1.0.0 · Published` and the row is still In sync.
- [ ] Changed since: add a variant option to one component. Update its doc;
      its pill reads `v1.0.0 · Changed since`; the other docs keep
      `Published`. Move a group frame's header by hand, then Update again; the
      pill repaints where the header now sits.
- [ ] Proposal and raise: open Publish. The meta line reads "Version 1.0.0,
      published <date>". The block reads "Next version 1.1.0" and "Minor: 1
      addition" and nothing about the current version; the control shows
      Patch, Minor, Major with Patch disabled, and hovering Patch shows "The
      changes need at least a minor bump." Minor is checked. Choose Major; the
      block reads "Next version 2.0.0" and "Major, raised from minor: 1
      addition", the primary reads "Publish 2.0.0", and the screen does not
      jump to the top. Type a note. Publish; every pill now reads
      `v2.0.0 · Published`.
- [ ] Variant, not removals: the addition above was a whole variant with its
      own token bindings. The reason must say "1 addition" and never a
      removal, and the change list in the next row must not list any binding
      of the variants that already existed.
- [ ] History: open Version history from the block. Two rows, v2.0.0 first
      with a "Major" badge that is not cropped and whose tooltip reads
      "Something was removed or renamed. Code that used it may break.", the
      date, and the note on one line; v1.0.0 with "First version". Click the
      date side of the v2.0.0 row, not the badge: the whole row is the
      control and it opens. One card named after the component lists "Option
      <name> added to <axis>"; no other card and no bindings of existing
      variants. Back
      returns to Publish; Escape from history returns to Publish, and again
      to the list.
- [ ] Nothing changed: publish again without editing; the toast reads
      "Nothing changed since the last publish." and the version stays 2.0.0.
- [ ] Pull prints the version: run `spec-layer pull` in the developer
      directory; the line ends `(v2.0.0, published <date>)`; `spec-layer
      status` reads "Up to date (v2.0.0, …)"; `spec-layer list` names v2.0.0.
- [ ] Second device (no key): open Publish in the same file from another
      account; the Version block says the dry run could not run or the
      history says the key is on the publishing device; nothing claims a
      version it did not fetch.
- [ ] Pre-versioning library: a library whose last publish predates library
      versions on the proxy (2026-09-16). Open
      Publish; the block says the library has no version yet and the next
      publish creates 1.0.0. Publish; pills appear at v1.0.0.
- [ ] Deploy order: before any plugin release, confirm the deployed proxy
      answers a dry run (`curl -X POST https://api.spec-layer.com/v1/libraries
      -H 'X-Figma-User: probe' -H 'content-type: application/json' -d
      '{"bundle":<a minimal bundle>,"dryRun":true}'` returns a body with
      `proposedVersion` or `unchanged`). Against a proxy that predates dry
      runs the plugin would publish for real on every open of the Publish
      screen.

## Annotate in Dev Mode

Annotations, descriptions and documentation links are Figma fields the unit
suite cannot render. Run these in a library file with at least one component
set and one single component, each with a current doc.

- [ ] First run: open a component row's menu in the Library and choose
      **Annotate in Dev Mode**. The dialog names what it writes. Confirm. Dev Mode
      shows the description with the provenance line, the root annotation
      pins padding, item spacing and radius, and each top-level anatomy part
      (the parts pinned on the canvas) carries an annotation numbered as the
      doc's legend numbers it.
- [ ] Second run: annotate the same component again with nothing changed,
      including a part whose name contains `_` or `*`. The toast says Dev
      Mode already matches, and no annotation is doubled.
- [ ] No number is typed: every value in the annotations is a pinned
      property, and a bound value shows its variable.
- [ ] File link: save the file's link in Settings, Export, then annotate again.
      The documentation link opens the doc's Section in the browser. A link
      from another site is refused with the hint, and the typed text stays in
      the field.
- [ ] Update after annotating: Update the doc, then open the documentation
      link. It opens the new Section, not a removed one.
- [ ] Delete a doc after annotating: its documentation link is cleared; the
      description and the annotations stay.
- [ ] Drift: after a run that writes into an empty description, the Library
      row still reads In sync, and Update does not show the Overview twice in
      the header.
- [ ] Hand edit: change the description in Figma, annotate again. The dialog
      says the edit is kept, and confirming leaves it. The second step,
      **Replace**, writes the doc's text over it, and the row then reads
      Update available, as the dialog says.
- [ ] Declined Replace: decline it, annotate the row again with nothing else
      changed. The Replace dialog opens again, starting "Nothing new to
      annotate". Decline, then run **Annotate all components**: a toast
      names the kept component and points at its Library row, and no dialog
      opens. Edit the description in Figma once more and annotate the row:
      after the run, Replace is offered once; a further run with writes
      does not offer it again. With Annotate on Update on, Update the doc
      twice: the toast names the component on the first Update only.
- [ ] Pre-sync description: on a component whose description a person wrote
      before any run, annotate with the doc's annotations still to write.
      The confirm dialog says the description is kept, and no Replace dialog
      follows the run. Only the row's own run offers it.
- [ ] Removed link: remove the documentation link in Figma, annotate again.
      The link stays removed, and the dialog says it is kept.
- [ ] AI text: annotate a component whose Overview was written with AI and not
      edited. The dialog names it, and the provenance line says "Written with
      AI". Edit that description in Figma, then **Replace**: the Replace dialog
      names the AI text too.
- [ ] Designer annotations: add your own annotation to a part, annotate again.
      It stays, beside Spec Layer's. Repeat with a note that has bold text:
      the formatting survives, and no "Couldn't annotate" toast appears.
- [ ] Edited Spec Layer annotation: change the text of one Spec Layer
      annotation, annotate again. The dialog keeps it; **Replace** rewrites it
      in place, leaving one annotation on the layer, not two.
- [ ] Legend changes: hide or remove a part and Update the doc, then annotate.
      The part's Spec Layer annotation is removed and the others renumber. A
      part shown by a property reads "Shown when X is true", as the legend
      does.
      Without the Update first, the row offers no Annotate, and **Annotate
      all components** says the doc needs an Update before its parts are
      annotated.
- [ ] Grid auto layout: annotate a component whose root or part uses grid
      auto layout. Record whether Figma accepts padding, row gap and column
      gap as pinned properties there.
- [ ] Component set: the description lands on the set, the annotations on
      the default variant's layers.
- [ ] Undo: one undo reverts the description, link, annotations and the
      record, and the next run plans them as writes again. Save a file link,
      annotate, and undo once: Settings still shows the link, and the next
      run writes documentation links.
- [ ] Annotate on Update: turn the switch on, edit an authored Overview on the
      canvas, Update the doc. The description follows. A component never
      annotated by hand is left alone, however many times it is updated.
- [ ] Annotate on Update with **Update all**: with the switch on and several
      components annotated, Update all over 20 or more docs. Every doc
      updates, and none fails with "Another build is still running".
- [ ] **Annotate all components** from Settings, Export covers every current doc,
      and the dialog names each doc it skips and why (Rebuild needed, Update
      first). While it runs, the Library's Update and Annotate actions are
      disabled.
- [ ] Large library: run **Annotate all components** on a file with 100 or
      more component docs. Record how long the dialog takes to appear and how
      long the run takes.
- [ ] Edits during a run: start **Annotate all components** on a large file
      and delete an annotation on a component later in the list while it
      reads. No designer annotation is replaced.
- [ ] Consumer file: publish the library, inspect an instance in another
      file. Record whether the description and the annotations show. Both
      are unverified until this row has a recorded result.
- [ ] Category: the annotations carry the Spec Layer category. Delete the
      category, change the doc's Usage text or rename a part so annotations
      are rewritten, and annotate again: the rewritten annotations carry the
      recreated category.
- [ ] Duplicated variant: duplicate the default variant after a run. Record
      whether Figma copies the annotations onto the copy, and confirm later
      runs leave the copy's annotations alone.
- [ ] Slots: annotate the component from Create component docs row 12, with
      a corner radius on one slot. Each top-level slot gets its numbered
      annotation with padding and spacing pinned and no radius (Figma
      refuses a radius on a slot), and the run reports no failure.
- [ ] Copied file and branches: duplicate the file. Settings still shows the
      original file's link, as its hint says; save the copy's own link before
      annotating. In a branch, record which file a documentation link built
      from the branch's Copy link opens.

## Download skill

The download is a blob save from the plugin iframe. Nothing in the unit suite
can reach it, and it is the one step that decides whether the feature works at
all.

1. Open **Publish** from the Library footer. The **Download a snapshot** block
   is present whether or not this file has ever been published.
2. Press **Download snapshot (.zip)**. Confirm a file saves, named after the
   Figma file, and that the button is disabled while the collect runs.
3. Repeat in the browser version of Figma as well as the desktop app. A
   sandboxed iframe can refuse a download in one and allow it in the other.
4. Unzip into `.claude/skills/` in a scratch repository. Confirm
   `spec-layer/SKILL.md` sits beside `components/` and `tokens/`, and that
   every file `SKILL.md` names exists.
5. Open the repository with a coding agent. Confirm it finds the skill and
   reads the right component file when asked to change that component.
6. On a file with no Foundation read, confirm the zip carries no `tokens/`
   folder and that `SKILL.md` says the foundation was not read, rather than
   describing tokens that are not there.
7. Run `npx spec-layer skill --install` in that same repository. Confirm it
   prints the line naming the now stale `components` and `tokens` folders.
8. In Settings > Export choose **Markdown**, then download. The block's line
   reads "Components export as Markdown." The zip holds
   `components/<slug>.md` and no `.yaml`; every file `SKILL.md` names exists,
   and its step 1 names **Properties**, **Anatomy**, **Token bindings** and
   **Unbound values**. `tokens/` and `fonts.json` are byte-identical to a YAML
   download of the same file.
9. **Change this in Settings** opens Settings on the Export tab.

## Settings, search, keyboard, and visuals

1. Test every frame-theme preset. **Custom** reveals color and font controls;
   other presets hide them. Logo remains available in every mode.
2. Test valid, empty, and invalid custom colors, the native color picker, font
   search/fallback, and generated component and Foundation Sections.
3. Attach and remove a logo. Confirm an oversized logo is rejected clearly.
4. Global search: opening it with no query lists recent component docs, newest
   first, and no workflow rows. Typing matches component and foundation docs by
   name and by source, and the panel does not flash or jump as each letter is
   typed. Enter and a click both open the Library, scroll to that
   document's row, mark it, and leave focus on the row; the mark survives the
   source checks that follow and clears on Refresh, a filter change, and
   leaving the Library. A file with foundation docs but no component docs says
   so rather than reporting no matches.
5. Tab and Shift+Tab reach every input and action logically. Focus remains
   visible in light and dark Figma themes.
6. Reduced-motion mode avoids nonessential animation. Errors remain visible
   and retryable.
7. On a fresh launch of the plugin, Settings opens on **Frames**, with
   **Export** and **About** beside it; within a session it reopens on the last
   tab chosen. Each tab shows only its own content, the strip stays in place
   while the panel scrolls, and About shows both versions and the Documentation
   link. With focus on a tab, Left and Right move and select, wrapping at the
   ends, and Home and End go to the first and last; Tab moves into the panel,
   not to the next tab. Open a font list on Frames, then choose Export: the
   list closes.
8. **Export** shows **Component format** on YAML. Choose Markdown, close the
   plugin and reopen it: Markdown is still chosen. The arrow keys move the
   choice.
9. **Undo.** Create component docs for one component, then for a second.
   Press Undo once in Figma: only the second doc's change is reverted, and the
   first doc is still on the canvas. Do the same with Generate Foundation
   docs, Update on a Library row, Detach, and Remove: each is one undo step.
10. **Figma theme while open.** With the plugin open, switch Figma between
    light and dark (Figma menu > Theme). The plugin follows without being
    reopened, including after the header theme button was used.
11. **Focus across repaints.** Tab to **Create docs** and press Enter without
    moving the mouse. When the build finishes, focus is still on that button
    (or its replacement), not lost to the page. On **Publish** with nothing
    published yet, type an invalid first version: a screen reader reads the
    hint with the field, and stops reading it once the version is valid.
12. **Unexpected errors.** Open the plugin console (Plugins > Development >
    Show/Hide console). No `[Spec Layer] ... failed`, `uncaught error` or
    `unhandled rejection` line appears during a normal pass; if one does, a
    native toast said something went wrong, and the console line is the bug
    report.
13. **Message origin, record only.** In the desktop app's developer tools,
    select the plugin UI's iframe as the console context and run
    `addEventListener('message', (e) => console.log(e.origin))`, then select a
    component. Record every origin printed (#99 saw `https://www.figma.com`).
    An origin check on `window.onmessage` waits on this being recorded from a
    real run; do not add one without it.
14. **Beta badge.** In the section picker, Motion carries a Beta badge and
    the note "Variant transitions from prototype interactions. New in this
    release; tell us what is missing." No other row carries the badge.
15. **Usage data.** On **About**, below the versions, **Usage data** shows the
    switch **Send anonymous usage data** on, with the hint naming the random
    ID and the three months. Turn it off, close the plugin and reopen it: it
    is still off. Turn it on again. In a stamped build with the plugin's
    network panel open, a `POST` to `api.spec-layer.com/v1/events` follows
    within a few seconds of an action such as Copy for AI, and none follows
    while the switch is off. No toast accompanies the switch either way.
16. **One plan check at launch.** With the plugin's network panel open, launch
    it on the free plan, then again with a Pro key saved. Each launch sends one
    `GET` to `/v1/quota`, and the header shows the right plan both times. With
    a Pro key, that request carries the key.

Foundation copy matrix row 12, Doc frame content row 41, and Settings row 14
were added on 2026-10-03 for motion variables and variant transitions. None
of the three have been run. Settings row 15 was added on 2026-10-21 for the
usage data switch and has not been run. Settings row 16 was added on
2026-12-23 for the single plan check at launch and has not been run.

## Automated checks

```bash
npm test -- packages/plugin/test
npm run typecheck
npm run lint
npm run check:nul
npm run check:secrets
npm run build:plugin
npm run check:sandbox     # dist/main.js uses no browser global; trust this over the tests
npm run check:proxy-dry-run
npm run audit
```

`npm run check` runs all of these in order and is what CI's `verify` job runs.

## Release gate

`packages/plugin/package.json` is the plugin's in-repo version source; the
build stamps it into each connected document as `pluginVersion` via
`__PLUGIN_VERSION__`. The Figma-published version should match it.

Repository builds target `https://api.spec-layer.com` in both
`packages/plugin/src/ui/proxy.ts` and `packages/plugin/manifest.json`. Before a
public production build, verify those locations remain aligned, build again,
and rerun this checklist.

`spec-layer@0.10.0` or later must be the `latest` on npm (`npm view
spec-layer version`) before a plugin build whose setup command can carry
`--component-format md` reaches the Figma listing. CLI 0.9.0 does not know the
flag: it prints its usage and exits 1.

Use only synthetic or publishable Figma files in screenshots, fixtures, and
bug reports.

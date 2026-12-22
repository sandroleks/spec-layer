import { noDoc } from './noDoc';
import { describe, it, expect, vi } from 'vitest';
import { ALL_SECTIONS, type SectionId } from '../src/ui/docModel';
import {
  applyGroupBulk,
  applyVariantBulk,
  componentDocSelection,
  exhaustedAiNote,
  failedBuildScreen,
  FAILED_BUILD_TOAST_WINDOW_MS,
  selectionOutcome,
  DEFAULT_OFF_SECTIONS,
  defaultIncludeHidden,
  defaultSections,
  includedLabel,
  sectionGroups,
  sectionIdsInGroup,
  unavailableSections,
  variantBulkState,
  variantCountLabel,
} from '../src/ui/viewModel/componentScreen';
import { createDocFrame, createState, type BuildPresenter } from '../src/ui/actions';
import {
  componentFooterMarkup,
  componentHeaderMarkup,
  componentScrollMarkup,
  componentStatusMarkup,
  createComponentSelection,
  MEASURE_LAST_VIEW_TITLE,
} from '../src/ui/screens/component';
import { NO_FACTS, type ComponentFacts } from '../src/ui/viewModel/componentFacts';
import { ICON_PATHS } from '../src/ui/shell/icons';
import type { AllowanceState, ComponentScreenState } from '../src/ui/viewModel/contracts';

const ALL_GROUPS = new Set(['usage', 'specs', 'a11y'] as const);
const READY = { kind: 'ready', componentName: 'Button' } as const;

function facts(over: Partial<ComponentFacts> = {}): ComponentFacts {
  return { ...NO_FACTS, ...over };
}

const TWO_VARIANTS: ComponentFacts = {
  ...NO_FACTS,
  hasStates: true,
  variants: [
    {
      nodeId: '1:1',
      chips: [{ text: 'Small', axis: 'Size', tone: 'value', title: 'Size: Small' }],
    },
    {
      nodeId: '1:2',
      chips: [{ text: 'Large', axis: 'Size', tone: 'value', title: 'Size: Large' }],
    },
  ],
  defaultVariantIds: new Set(['1:2']),
};

describe('defaultSections', () => {
  it('starts with everything except the opt-in sections', () => {
    const selected = defaultSections();
    for (const { id } of ALL_SECTIONS) {
      expect(selected.has(id)).toBe(!DEFAULT_OFF_SECTIONS.has(id));
    }
  });

  it('leaves only Related components off', () => {
    const selected = defaultSections();
    expect(selected.has('related')).toBe(false);
    expect(selected.has('keyboard')).toBe(true);
    expect(selected.has('pointer')).toBe(true);
    expect(selected.has('contentConsiderations')).toBe(true);
  });

  it('returns a fresh set each time, so one screen cannot mutate another', () => {
    const first = defaultSections();
    first.clear();
    expect(defaultSections().size).toBeGreaterThan(0);
  });
});

describe('sectionGroups', () => {
  it('covers every section exactly once across the three groups', () => {
    const groups = sectionGroups(defaultSections(), ALL_GROUPS, true);
    const ids = groups.flatMap((g) => g.options.map((o) => o.id));
    expect(ids).toHaveLength(ALL_SECTIONS.length);
    expect(new Set(ids).size).toBe(ALL_SECTIONS.length);
  });

  it('counts included against total per group', () => {
    const groups = sectionGroups(defaultSections(), ALL_GROUPS, true);
    const usage = groups.find((g) => g.id === 'usage')!;
    // Usage holds Overview, When to use, Variants, Do and don’t, and Related;
    // Related is off.
    expect(usage.total).toBe(5);
    expect(usage.included).toBe(4);
  });

  it('reports zero included when nothing is selected, without dropping options', () => {
    const groups = sectionGroups(new Set(), ALL_GROUPS, true);
    for (const group of groups) {
      expect(group.included).toBe(0);
      expect(group.total).toBeGreaterThan(0);
    }
  });

  it('marks AI-capable sections only while AI writing is on', () => {
    const on = sectionGroups(defaultSections(), ALL_GROUPS, true);
    const off = sectionGroups(defaultSections(), ALL_GROUPS, false);
    expect(on.flatMap((g) => g.options).some((o) => o.aiCapable)).toBe(true);
    expect(off.flatMap((g) => g.options).every((o) => !o.aiCapable)).toBe(true);
  });

  it('keeps every section selectable with AI off, so docs still build', () => {
    const off = sectionGroups(defaultSections(), ALL_GROUPS, false);
    expect(off.flatMap((g) => g.options).every((o) => !o.disabled)).toBe(true);
  });

  it('shows the Docs 2.0 labels', () => {
    const groups = sectionGroups(defaultSections(), ALL_GROUPS, true);
    const labels = groups.flatMap((g) => g.options.map((o) => o.label));
    expect(labels).toEqual([
      'Overview', 'When to use', 'Variants', 'Do and don’t', 'Related components',
      'Anatomy', 'Properties', 'States', 'Motion', 'Measurements', 'Tokens',
      'Keyboard', 'Pointer and touch', 'Semantics and focus', 'Content',
    ]);
  });

  it('reports only the groups asked to be expanded', () => {
    const groups = sectionGroups(defaultSections(), new Set(['usage'] as const), true);
    expect(groups.find((g) => g.id === 'usage')!.expanded).toBe(true);
    expect(groups.find((g) => g.id === 'specs')!.expanded).toBe(false);
  });
});

describe('includedLabel', () => {
  it('reads "{included} of {total} included"', () => {
    const usage = sectionGroups(defaultSections(), ALL_GROUPS, true).find((g) => g.id === 'usage')!;
    expect(includedLabel(usage)).toBe('4 of 5 included');
  });
});

describe('sectionIdsInGroup', () => {
  it('returns the group members and nothing else', () => {
    expect(sectionIdsInGroup('a11y').sort()).toEqual(
      ['accessibility', 'contentConsiderations', 'keyboard', 'pointer'].sort(),
    );
  });
});

describe('unavailableSections', () => {
  it('waits for extraction before declaring States unavailable', () => {
    expect(unavailableSections(NO_FACTS).size).toBe(0);
  });

  it('marks States unavailable when the component has no state axis', () => {
    expect([...unavailableSections(facts({ hasStates: false }))]).toEqual(['states']);
  });

  it('marks nothing unavailable when states are detected', () => {
    expect(unavailableSections(facts({ hasStates: true })).size).toBe(0);
  });
});

describe('sectionGroups with unavailable sections', () => {
  it('omits unavailable sections instead of showing disabled rows', () => {
    const groups = sectionGroups(
      defaultSections(),
      ALL_GROUPS,
      true,
      new Set<SectionId>(['states']),
    );
    expect(
      groups.flatMap((group) => group.options).some((option) => option.id === 'states'),
    ).toBe(false);
  });

  it('counts only selectable sections, matching the group bulk action', () => {
    const specs = sectionGroups(
      defaultSections(),
      ALL_GROUPS,
      true,
      new Set<SectionId>(['states']),
    ).find((group) => group.id === 'specs')!;
    expect(includedLabel(specs)).toBe('5 of 5 included');
  });
});

describe('applyGroupBulk', () => {
  it('selects every available section in a group', () => {
    const sections = new Set<SectionId>();
    applyGroupBulk(sections, 'a11y', true, new Set());
    expect([...sections].sort()).toEqual(
      ['accessibility', 'contentConsiderations', 'keyboard', 'pointer'].sort(),
    );
  });

  it('clears every section in the group and touches no other', () => {
    const sections = defaultSections();
    applyGroupBulk(sections, 'usage', false, new Set());
    expect(sections.has('definition')).toBe(false);
    expect(sections.has('anatomy')).toBe(true);
  });

  it('never selects a section the component cannot fill', () => {
    const sections = new Set<SectionId>();
    applyGroupBulk(sections, 'specs', true, new Set<SectionId>(['states']));
    expect(sections.has('states')).toBe(false);
    expect(sections.has('tokens')).toBe(true);
  });
});

describe('componentDocSelection', () => {
  it('filters unavailable States and copies both sets', () => {
    const sections = new Set<SectionId>(['states', 'tokens']);
    const variants = new Set(['1:2']);
    const out = componentDocSelection(sections, variants, facts({ hasStates: false }));
    expect([...out.sections]).toEqual(['tokens']);
    expect([...out.variantIds]).toEqual(['1:2']);
    out.sections.clear();
    out.variantIds.clear();
    expect([...sections]).toEqual(['states', 'tokens']);
    expect([...variants]).toEqual(['1:2']);
  });

  it('drops variant ids while Tokens is off', () => {
    const out = componentDocSelection(
      new Set<SectionId>(['definition']),
      new Set(['1:2']),
      facts({ hasStates: true }),
    );
    expect(out.variantIds.size).toBe(0);
  });
});

describe('defaultIncludeHidden', () => {
  it('is on when the component has parts a boolean property hides', () => {
    expect(defaultIncludeHidden(facts({ hasHiddenParts: true }))).toBe(true);
  });

  it('is off when the component has none, so the flag claims nothing', () => {
    expect(defaultIncludeHidden(facts({ hasHiddenParts: false }))).toBe(false);
  });

  it('is off before extraction finishes, when there are no facts to read', () => {
    expect(defaultIncludeHidden(NO_FACTS)).toBe(false);
  });
});

describe('variantCountLabel', () => {
  it('reads "{selected} of {total} selected"', () => {
    expect(variantCountLabel(1, 2)).toBe('1 of 2 selected');
  });

  it('says nothing when there is nothing to pick', () => {
    expect(variantCountLabel(0, 0)).toBe('');
  });
});

describe('variant bulk selection', () => {
  const ids = ['1:1', '1:2', '1:3'];

  it('distinguishes empty, mixed, and complete selection', () => {
    expect(variantBulkState(new Set(), ids)).toEqual({ checked: false, mixed: false });
    expect(variantBulkState(new Set(['1:1']), ids)).toEqual({ checked: false, mixed: true });
    expect(variantBulkState(new Set(ids), ids)).toEqual({ checked: true, mixed: false });
  });

  it('selects and clears every available variant in place', () => {
    const selected = new Set(['unrelated']);
    applyVariantBulk(selected, ids, true);
    expect(ids.every((id) => selected.has(id))).toBe(true);
    applyVariantBulk(selected, ids, false);
    expect(ids.every((id) => !selected.has(id))).toBe(true);
    expect(selected.has('unrelated')).toBe(true);
  });
});

describe('component screen markup', () => {
  it('shows the atom notice only for atom components', () => {
    const selection = createComponentSelection(true);
    const on = componentScrollMarkup(READY, selection, facts({ isAtom: true, hasStates: true }));
    const off = componentScrollMarkup(READY, selection, facts({ isAtom: false, hasStates: true }));
    // It says what was detected, the leading dot, rather than asserting the
    // component is an atom.
    expect(on).toContain('This component’s name starts with a dot');
    expect(on).toContain('data-tone="neutral"');
    expect(on).not.toContain('Atom component');
    expect(off).not.toContain('starts with a dot');
  });

  it('omits States once extraction confirms there is no state axis', () => {
    const selection = createComponentSelection(true);
    const reading = componentScrollMarkup(READY, selection, NO_FACTS);
    const unavailable = componentScrollMarkup(READY, selection, facts({ hasStates: false }));
    expect(reading).toContain('data-section="states"');
    expect(unavailable).not.toContain('data-section="states"');
    expect(unavailable).not.toContain('none detected');
  });

  it('renders one accessible checkbox per variant and starts collapsed', () => {
    const selection = createComponentSelection(true);
    selection.variantIds = new Set(['1:2']);
    const markup = componentScrollMarkup(READY, selection, TWO_VARIANTS);
    expect(markup).toContain('data-variant="1:1" aria-label="Size: Small"');
    expect(markup).toContain('data-variant="1:2" aria-label="Size: Large" checked');
    expect(markup).toContain('id="sl-variant-list" hidden');
  });

  it('hides variant choices while Tokens is off', () => {
    const selection = createComponentSelection(true);
    selection.sections.delete('tokens');
    const markup = componentScrollMarkup(READY, selection, TWO_VARIANTS);
    expect(markup).not.toContain('Variants to document');
    expect(markup).not.toContain('data-variant=');
  });

  it('puts a checkbox bulk action at the start of every category row', () => {
    const selection = createComponentSelection(true);
    const markup = componentScrollMarkup(READY, selection, facts({ hasStates: false }));
    expect(markup).toContain('data-group="usage"');
    expect(markup).toContain('data-group="specs"');
    expect(markup).toContain('data-group="a11y"');
    expect(markup).toContain('type="checkbox" data-group-bulk="usage"');
    expect(markup).toContain('aria-label="Select all Usage sections" data-mixed="true"');
    expect(markup).toContain('type="checkbox" data-group-bulk="specs"');
    expect(markup).toContain('type="checkbox" data-group-bulk="a11y"');
  });

  it('renders a mixed-state Select all checkbox for partial variant selection', () => {
    const selection = createComponentSelection(true);
    selection.variantIds = new Set(['1:2']);
    const markup = componentScrollMarkup(READY, selection, TWO_VARIANTS);
    expect(markup).toContain('type="checkbox" data-variants-bulk');
    expect(markup).toContain('aria-label="Select all variants" data-mixed="true"');
    expect(markup).toContain('data-variant-count>1 of 2 selected');
  });

  it('shows nested settings only while their parent section is included', () => {
    const selection = createComponentSelection(true);
    selection.sections.delete('anatomy');
    selection.sections.delete('measurements');
    selection.sections.delete('tokens');
    const markup = componentScrollMarkup(READY, selection, facts({ ...TWO_VARIANTS, hasHiddenParts: true }));
    expect(markup).not.toContain('data-anatomy=');
    expect(markup).not.toContain('data-measure=');
    expect(markup).not.toContain('Variants to document');
  });

  it('keeps the hidden-elements switch out of the section list, because it feeds every section', () => {
    const selection = createComponentSelection(true);
    selection.sections.delete('anatomy');
    const markup = componentScrollMarkup(
      READY, selection, facts({ ...TWO_VARIANTS, hasHiddenParts: true }),
    );
    // Dropping Anatomy used to take the control away with it, and disarm the
    // flag. It reaches States, Variants, the token pane and Measurements too.
    expect(markup).toContain('data-include-hidden');
    expect(markup).toContain('sl-doc-option');
  });

  it('gives the hidden-elements switch the same label type as AI writing', () => {
    // The two rows share one CSS rule set. When this one carried its own copy,
    // the copy set the font on the wrapper instead of the inner <strong>, so
    // the label rendered at the browser's `bolder` and visibly disagreed with
    // "AI writing" right above it.
    const markup = componentScrollMarkup(
      READY, createComponentSelection(true), facts({ hasStates: true, hasHiddenParts: true }),
    );
    expect(markup).toContain('<span class="sl-ai-control-copy"><strong>AI writing</strong>');
    expect(markup).toContain('<span class="sl-doc-option-copy"><strong>Document hidden elements</strong>');
  });

  it('offers "Document hidden elements" only when the component has hidden-by-default parts', () => {
    const selection = createComponentSelection(true);
    const without = componentScrollMarkup(READY, selection, facts({ hasStates: true }));
    expect(without).not.toContain('data-include-hidden');

    const withHidden = componentScrollMarkup(READY, selection, facts({ hasStates: true, hasHiddenParts: true }));
    expect(withHidden).toContain('role="switch" aria-label="Document hidden elements" data-include-hidden');
    expect(withHidden).toContain('Document hidden elements');
    // The caption this shipped with was a two-sentence paragraph in an
    // uppercase micro-caps style, which made it unreadable. The explanation
    // moved to the same tooltip pattern the AI writing switch uses, so the
    // label reads alone and the detail is still one hover away.
    expect(withHidden).toContain('data-tooltip-trigger');
    expect(withHidden).toContain('id="sl-hidden-help-text" role="tooltip"');
    expect(withHidden).toContain('aria-describedby="sl-hidden-help-text"');
    expect(withHidden).toContain('stay hidden until a property shows them');
    expect(withHidden).not.toContain('boolean');
    expect(withHidden).not.toContain('data-include-hidden checked');

    selection.includeHidden = true;
    expect(componentScrollMarkup(READY, selection, facts({ hasStates: true, hasHiddenParts: true })))
      .toContain('data-include-hidden checked');
  });

  it('renders unchecked from createComponentSelection alone, before facts seed it', () => {
    // createComponentSelection runs before extraction, so it cannot know
    // whether this component has hidden parts. defaultIncludeHidden seeds the
    // real value when facts arrive; this only fixes the pre-facts state, so a
    // switch is never drawn checked for a component that has nothing to reveal.
    expect(createComponentSelection(true).includeHidden).toBe(false);
  });

  it('marks the Motion row with a Beta badge and a note, and no other row', () => {
    const markup = componentScrollMarkup(
      READY,
      createComponentSelection(true),
      facts({ hasStates: true }),
    );
    const row = (id: string) => {
      const start = markup.indexOf(`data-section="${id}"`);
      return markup.slice(start, markup.indexOf('</label>', start));
    };
    expect(row('motion')).toContain('<span class="sl-badge">Beta</span>');
    expect(row('motion')).toContain(
      'Variant transitions from prototype interactions. New in this release; tell us what is missing.',
    );
    expect(row('anatomy')).not.toContain('Beta');
  });

  it('renders Anatomy without display subsettings', () => {
    const markup = componentScrollMarkup(
      READY,
      createComponentSelection(true),
      facts({ hasStates: true }),
    );
    expect(markup).toContain('data-section="anatomy"');
    expect(markup).not.toContain('data-anatomy=');
    expect(markup).not.toContain('Display as');
    expect(markup).not.toContain('Show anatomy as');
  });

  it('shows selected measurement options clearly and declares the final required option', () => {
    const selection = createComponentSelection(true);
    selection.measureViews = new Set(['padding']);
    const markup = componentScrollMarkup(READY, selection, facts({ hasStates: true }));
    expect(markup).toContain(
      'data-measure="padding" aria-pressed="true" aria-disabled="true" ' +
      `title="${MEASURE_LAST_VIEW_TITLE}"`,
    );
    expect(MEASURE_LAST_VIEW_TITLE)
      .toBe('Keep at least one on, or clear Measurements to leave the diagram out.');
    expect(markup).toContain('data-measure="size" aria-pressed="false"');
    expect(markup).toContain('sl-option-check');
  });

  it('labels the measurement chips as what the one diagram draws', () => {
    const markup = componentScrollMarkup(
      READY, createComponentSelection(true), facts({ hasStates: true }),
    );
    expect(markup).toContain('<span class="sl-section-option-label">Show on the diagram</span>');
    expect(markup).toContain('Height and width</button>');
    expect(markup).toContain('Gaps between items</button>');
    expect(markup).not.toContain('&amp;');
  });

  it('draws the section-map labels, with no screen-only rewording', () => {
    // The screen used to override two of them ("Semantics & focus",
    // "Content considerations"), so the picker and the heading drawn on
    // canvas disagreed, and one of them carried an ampersand.
    const markup = componentScrollMarkup(
      READY,
      createComponentSelection(true),
      facts({ hasStates: true }),
    );
    expect(markup).toContain('<strong>Semantics and focus</strong>');
    expect(markup).toContain('<strong>Content</strong>');
    expect(markup).not.toContain('Semantics &amp; focus');
    expect(markup).not.toContain('Content considerations');
  });

  it('makes the whole section label the selection target', () => {
    const markup = componentScrollMarkup(
      READY,
      createComponentSelection(true),
      facts({ hasStates: true }),
    );
    expect(markup).toContain('<label class="sl-choice sl-section-choice">');
    expect(markup).toContain(
      '<span class="sl-choice-copy"><strong>Keyboard</strong></span>' +
      '<span class="sl-badge" data-tone="accent">AI</span></label>',
    );
  });

  it('keeps collapsed section controls out of the accessibility tree', () => {
    const selection = createComponentSelection(true);
    selection.expanded.clear();
    const markup = componentScrollMarkup(READY, selection, facts({ hasStates: true }));
    expect(markup).toContain('id="sl-group-usage" hidden');
    expect(markup).toContain('id="sl-group-specs" hidden');
    expect(markup).toContain('id="sl-group-a11y" hidden');
  });

  it('disables Create docs while extraction is reading', () => {
    expect(componentFooterMarkup({ kind: 'reading', componentName: 'Button' }))
      .toContain('id="sl-create" type="button" disabled');
  });

  it('says Update docs when the component already has a doc, and Create docs otherwise', () => {
    const building = { kind: 'building', componentName: 'Button', action: 'create', phase: 'Composing sections' } as const;
    expect(componentFooterMarkup(READY)).toContain('<span>Create docs</span>');
    expect(componentFooterMarkup(READY, true)).toContain('<span>Update docs</span>');
    expect(componentFooterMarkup(building)).toContain('<span>Creating docs…</span>');
    expect(componentFooterMarkup(building, true)).toContain('<span>Updating docs…</span>');
  });

  it('offers Copy for AI beside Create docs whenever the screen is not busy', () => {
    const ready = componentFooterMarkup(READY);
    expect(ready).toContain('id="sl-copy-component"');
    expect(ready).toContain('Copy for AI');
    expect(ready.indexOf('sl-copy-component')).toBeLessThan(ready.indexOf('id="sl-create"'));
    expect(ready).not.toMatch(/id="sl-copy-component"[^>]*disabled/);
    expect(componentFooterMarkup({ kind: 'reading', componentName: 'Button' }))
      .toMatch(/id="sl-copy-component"[^>]*disabled/);
    expect(componentFooterMarkup({ kind: 'building', componentName: 'Button', action: 'create', phase: 'Composing sections' }))
      .toMatch(/id="sl-copy-component"[^>]*disabled/);
    expect(componentFooterMarkup({ kind: 'empty' })).toBe('');
  });

  it('teaches the first move on the empty screen and offers starts that need no selection', () => {
    const empty = componentScrollMarkup({ kind: 'empty' }, createComponentSelection(true), NO_FACTS);
    expect(empty).toContain('Start with a component');
    expect(empty).toContain('data-empty-nav="foundations"');
    expect(empty).toContain('data-empty-nav="library"');
    // Library is the screen this opens, so it takes the screen's capital.
    expect(empty).toContain('<span>Open Library</span>');
    // Its own attribute: a second [data-view] would compete with the rail's.
    expect(empty).not.toContain('data-view=');
    expect(empty).toContain('aria-hidden="true"');
    expect(empty).not.toContain('—');
  });

  it('shows a skeleton, not the empty state, until the first selection report lands', () => {
    const waiting = componentScrollMarkup({ kind: 'empty', waiting: true }, createComponentSelection(true), NO_FACTS);
    expect(waiting).toContain('aria-busy="true"');
    expect(waiting).not.toContain('Select a component');
    expect(componentFooterMarkup({ kind: 'empty', waiting: true })).toBe('');
  });

  it('renders the selected-component eyebrow and follows the icon contract', () => {
    const header = componentHeaderMarkup(READY);
    const footer = componentFooterMarkup(READY);
    expect(header).toContain('Selected component');
    expect(footer).toContain('id="sl-create"');
    // One glyph per button. "Create docs" carries `filePlus`, the act, not
    // the finished document its old `fileDescription` drew (which was also the
    // sidebar's icon for this screen). "Copy for AI" carries `copy`.
    expect(footer.match(/<svg/g)).toHaveLength(2);
    expect(footer).toContain(ICON_PATHS.filePlus);
    expect(footer).toContain(ICON_PATHS.copy);
    expect(footer).not.toContain(ICON_PATHS.fileDescription);

    // Success draws the same two-button footer: Copy for AI stays available
    // alongside Create docs now that Markdown download is retired.
    const onSuccess = componentFooterMarkup({
      kind: 'success',
      componentName: 'Button',
      replaced: false,
    });
    expect(onSuccess.match(/<svg/g)).toHaveLength(2);
    expect(onSuccess).toContain(ICON_PATHS.filePlus);
  });

  it('keeps the create glyph through busy and blocked states', () => {
    // The glyph names the act, so it does not change with the button's state.
    // The Library primary used to swap `refresh`/`alertCircle`/`check` as its
    // state changed, which is the bug the one-button-one-glyph rule prevents.
    for (const state of [
      READY,
      { kind: 'reading', componentName: 'Button' },
      { kind: 'building', componentName: 'Button', action: 'create', phase: 'Composing sections' },
      { kind: 'error', componentName: 'Button', message: 'nope' },
    ] as ComponentScreenState[]) {
      expect(componentFooterMarkup(state)).toContain(ICON_PATHS.filePlus);
    }
  });

  it('locks component settings while reading or building', () => {
    const selection = createComponentSelection(true);
    expect(componentScrollMarkup(
      { kind: 'reading', componentName: 'Button' },
      selection,
      NO_FACTS,
    )).toContain('disabled aria-busy="true"');
    expect(componentScrollMarkup(
      { kind: 'building', componentName: 'Button', action: 'create', phase: 'Composing sections' },
      selection,
      facts({ hasStates: true }),
    )).toContain('disabled aria-busy="true"');
  });

  it('surfaces the build phase alongside the busy label', () => {
    const footer = componentFooterMarkup({
      kind: 'building',
      componentName: 'Button',
      action: 'create',
      phase: 'Composing sections',
    });
    expect(footer).toContain('Creating docs…');
    expect(footer).toContain('Composing sections');
    expect(footer).toContain('sl-footer-progress');
    // The phase is the whole progress line: there is no fallback label, and
    // the retired download build left no "Preparing documentation" behind.
    expect(footer).not.toContain('documentation');
  });

  it('marks the busy label with an ellipsis', () => {
    // "Creating docs" without one read as a second, differently-worded action
    // rather than the same button working. See docs/plugin-voice-and-copy.md.
    expect(componentFooterMarkup({
      kind: 'building',
      componentName: 'Button',
      action: 'create',
      phase: 'Composing sections',
    })).toContain('<span>Creating docs…</span>');
    expect(componentFooterMarkup({ kind: 'ready', componentName: 'Button' }))
      .toContain('<span>Create docs</span>');
  });

  it('keeps a successful build actionable without rendering a plugin toast', () => {
    const state = { kind: 'success', componentName: 'Button', replaced: false } as const;
    expect(componentStatusMarkup(state)).toBe('');
    expect(componentFooterMarkup(state)).toContain('id="sl-create"');
  });

  it('keeps a failed build on screen until the next action', () => {
    // The Publish footer took this decision first: a toast is gone before
    // the reader looks up from the button. Same slot, same banner.
    const failed = { kind: 'error', componentName: 'Button', message: 'Couldn’t load the Inter font.' } as const;
    const status = componentStatusMarkup(failed);
    expect(status).toContain('sl-banner sl-footer-error');
    expect(status).toContain('role="alert"');
    expect(status).toContain('Couldn’t load the Inter font.');

    const footer = componentFooterMarkup(failed);
    expect(footer.indexOf('sl-footer-progress')).toBeLessThan(footer.indexOf('sl-footer-actions'));
    // Not busy: Create is the retry, and Copy for AI still works.
    expect(footer).toContain('id="sl-create"');
    expect(footer).not.toContain('disabled');

    const scroll = componentScrollMarkup(failed, createComponentSelection(true), NO_FACTS);
    expect(scroll).toContain('class="sl-component-controls has-error"');
    expect(scroll).not.toContain('aria-busy');
    expect(componentStatusMarkup(READY)).toBe('');
  });

  it('reuses the original progress treatment for reading and build phases', () => {
    expect(componentStatusMarkup({
      kind: 'reading',
      componentName: 'Button',
    })).toContain('Reading the selected component');
    expect(componentStatusMarkup({
      kind: 'building',
      componentName: 'Button',
      action: 'create',
      phase: 'Placing the frame on the canvas',
    })).toContain('Placing the frame on the canvas');
    expect(componentFooterMarkup({
      kind: 'building',
      componentName: 'Button',
      action: 'create',
      phase: 'Placing the frame on the canvas',
    })).toContain('sl-footer-progress');
  });
});

/**
 * The build path used to read the section checkboxes straight out of the legacy
 * DOM. These pin the replacement: selection arrives as a value, and the two
 * refusals report through the presenter rather than a hardcoded banner.
 */
describe('createDocFrame', () => {
  function fakePresenter(): BuildPresenter & { errors: string[]; busy: boolean[] } {
    const errors: string[] = [];
    const busy: boolean[] = [];
    return {
      errors,
      busy,
      clear: vi.fn(),
      error: (message: string) => { errors.push(message); },
      info: vi.fn(),
      setBusy: (value: boolean) => { busy.push(value); },
      startProgress: vi.fn(),
      stopProgress: vi.fn(),
    };
  }

  it('does nothing without a component: no message, and never claims to be busy', async () => {
    // The screen only offers Create once a component is on it, so a toast
    // here could never be the answer to anything the user did.
    const ui = fakePresenter();
    await createDocFrame(createState(), { sections: new Set(), variantIds: new Set() }, ui, noDoc);
    expect(ui.errors).toEqual([]);
    expect(ui.busy).toEqual([]);
  });

  it('clears prior status before deciding anything', async () => {
    const ui = fakePresenter();
    await createDocFrame(createState(), { sections: new Set(), variantIds: new Set() }, ui, noDoc);
    expect(ui.clear).toHaveBeenCalled();
  });
});

describe('failedBuildScreen', () => {
  it('holds the message on the component the build was for', () => {
    expect(failedBuildScreen('Button', 'Font not loaded'))
      .toEqual({ kind: 'error', componentName: 'Button', message: 'Font not loaded' });
  });

  it('goes empty when no component is current, rather than name a guess', () => {
    expect(failedBuildScreen('', 'Font not loaded')).toEqual({ kind: 'empty' });
  });
});

describe('selectionOutcome', () => {
  it('keeps a build error through a reselection of the same component, at any elapsed time', () => {
    for (const elapsed of [0, 1499, 1500, 60_000]) {
      expect(selectionOutcome('error', '1:1', '1:1', elapsed)).toBe('keep');
    }
  });

  it('toasts a build error when another component replaces it inside the window', () => {
    expect(FAILED_BUILD_TOAST_WINDOW_MS).toBe(1500);
    expect(selectionOutcome('error', '1:1', '2:2', 0)).toBe('toast');
    expect(selectionOutcome('error', '1:1', '2:2', 1499)).toBe('toast');
  });

  it('replaces silently once the banner has been on screen for the window', () => {
    expect(selectionOutcome('error', '1:1', '2:2', 1500)).toBe('replace');
    expect(selectionOutcome('error', '1:1', null, 1500)).toBe('replace');
    expect(selectionOutcome('error', '1:1', '2:2', 60_000)).toBe('replace');
  });

  it('toasts a build error when the selection empties inside the window', () => {
    expect(selectionOutcome('error', '1:1', null, 0)).toBe('toast');
    expect(selectionOutcome('error', '1:1', undefined, 1499)).toBe('toast');
    // No old node either: nothing to match, so the failure still goes out.
    expect(selectionOutcome('error', undefined, null, 0)).toBe('toast');
  });

  it('replaces every other screen as before, same component or not', () => {
    for (const kind of ['empty', 'reading', 'ready', 'building', 'success'] as const) {
      expect(selectionOutcome(kind, '1:1', '1:1', 0)).toBe('replace');
      expect(selectionOutcome(kind, '1:1', '2:2', 0)).toBe('replace');
      expect(selectionOutcome(kind, '1:1', null, 0)).toBe('replace');
    }
  });
});

describe('exhaustedAiNote', () => {
  const free = (remaining: number, resetsAt = '2026-10-01T00:00:00Z'): AllowanceState =>
    ({ kind: 'free', remaining, limit: 20, resetsAt });

  it('speaks only when the switch is on and the free allowance is spent', () => {
    expect(exhaustedAiNote(true, free(0)))
      .toBe('No free AI uses left until Oct 1. Sections marked AI will be drawn as placeholders.');
    expect(exhaustedAiNote(false, free(0))).toBeNull();
    expect(exhaustedAiNote(true, free(1))).toBeNull();
    expect(exhaustedAiNote(true, { kind: 'pro' })).toBeNull();
    expect(exhaustedAiNote(true, { kind: 'loading' })).toBeNull();
    expect(exhaustedAiNote(true, { kind: 'unknown', message: 'Couldn\u2019t check your plan' })).toBeNull();
  });

  it('leaves the reset date out rather than guess one', () => {
    expect(exhaustedAiNote(true, free(0, '')))
      .toBe('No free AI uses left. Sections marked AI will be drawn as placeholders.');
  });

  it('draws the note under the switch with an upgrade action and keeps the AI badges', () => {
    const selection = createComponentSelection(true);
    const markup = componentScrollMarkup(READY, selection, NO_FACTS, free(0));
    expect(markup).toContain('sl-ai-control-note');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('No free AI uses left until Oct 1.');
    expect(markup).toContain('data-license-open="upgrade"');
    // The note says "sections marked AI", so the marks stay.
    expect(markup).toContain('data-tone="accent">AI<');
    // The note follows the switch, inside the same fieldset.
    expect(markup.indexOf('sl-ai-control"')).toBeLessThan(markup.indexOf('sl-ai-control-note'));

    expect(componentScrollMarkup(READY, selection, NO_FACTS, free(16))).not.toContain('sl-ai-control-note');
    expect(componentScrollMarkup(READY, createComponentSelection(false), NO_FACTS, free(0))).not.toContain('sl-ai-control-note');
    // Callers that pass no allowance (the default) draw nothing extra.
    expect(componentScrollMarkup(READY, selection, NO_FACTS)).not.toContain('sl-ai-control-note');
  });
});

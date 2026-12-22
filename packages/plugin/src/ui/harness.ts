/**
 * Development entry point, never shipped. Mounts the vNext shell outside Figma
 * and drives it from the URL, so any screen in any state opens at 480 x 680
 * (prototype screenshots: docs/plugin-ui-vnext/prototype/).
 *
 *   ui-harness.html?view=library&allowance=exhausted&theme=light
 *   ui-harness.html?view=library&pane=publish&publish=published&format=md
 *   ui-harness.html?view=library&pane=history&history=ready
 *   ui-harness.html?view=settings&tab=export&format=md
 *   ui-harness.html?view=writing&state=confirm (also checking, loading, unknown, empty)
 *
 * It feeds the shapes the real UI receives and must never gain behavior of its
 * own: anything it can do that the plugin cannot is a lie about what we verify.
 */

import type { FoundationSpec, FoundationSelection, VersionLog } from '@spec-layer/extractor';
import {
  THEME_PRESETS,
  parseBrandHex,
  type BrandTheme,
} from '../brandColors';
import type {
  AllowanceState,
  ComponentScreenState,
  FoundationScreenState,
  LicenseState,
  PluginView,
} from './viewModel/contracts';
import { SOURCE_COMPONENT_GONE } from '../docLink';
import type { LibraryEntry } from '../messages';
import type { WritingGap } from '../writingGaps';
import type { GroupId, SectionId } from './docModel';
import { mountShell, setActiveView, wireShellTheme } from './shell/shell';
import { renderAllowance } from './shell/header';
import { createComponentSelection, renderComponentScreen } from './screens/component';
import { renderFoundationScreen } from './screens/foundations';
import { isSettingsTab, renderSettingsScreen, type SettingsScreenState } from './screens/settings';
import { isComponentFormat, storedComponentFormat } from '../componentFormat';
import { renderLibraryScreen, revealLibraryRow } from './screens/library';
import { renderPublishScreen } from './screens/publish';
import { createPublishState, firstPublishProposal, type PublishState } from './publish';
import { renderHistoryScreen } from './screens/history';
import type { HistoryState } from './history';
import type { PublishAllowance } from './viewModel/allowance';
import { globalSearchMarkup, patchGlobalSearch } from './screens/search';
import {
  renderLicenseScreen,
  type LicenseScreenModel,
} from './screens/license';
import {
  clearAll,
  selectAll,
  toggleCollection,
  toggleTextStyles,
} from './foundationState';
import { type ThemeMode } from './theme';
import { NO_FACTS, type ComponentFacts } from './viewModel/componentFacts';
import {
  buildLibraryModel,
  type LibraryChangeResult,
  type LibraryDriftState,
  type LibraryFilter,
} from './viewModel/library';
import { renderWritingScreen } from './screens/writing';
import { buildWritingModel, docTaskKey, writingTaskKey, type TaskRef, type WritingDraft } from './viewModel/writing';
import {
  WRITING_UNKNOWN_OLDER,
  WRITING_UNKNOWN_RUNNING,
  WRITING_UNKNOWN_UNREAD,
} from './writingCopy';
import { setRailBadge } from './shell/sidebar';
import {
  buildSearchModel,
  nextSearchIndex,
  type SearchDocument,
} from './viewModel/search';
import {
  applyGroupBulk,
  applyVariantBulk,
  defaultIncludeHidden,
  sectionGroups,
  unavailableSections,
  variantBulkState,
  variantCountLabel,
} from './viewModel/componentScreen';

/** Each fixture must render the tone it is named after: LOW_REMAINING is 5, so
 *  "normal" needs more than 5. Limits track the free tier, MONTHLY_LIMIT = 20. */
const ALLOWANCES: Record<string, AllowanceState> = {
  loading: { kind: 'loading' },
  normal: { kind: 'free', remaining: 16, limit: 20, resetsAt: '2026-08-01T00:00:00Z' },
  low: { kind: 'free', remaining: 4, limit: 20, resetsAt: '2026-08-01T00:00:00Z' },
  exhausted: { kind: 'free', remaining: 0, limit: 20, resetsAt: '2026-08-01T00:00:00Z' },
  pro: { kind: 'pro' },
  unknown: { kind: 'unknown', message: 'Couldn’t check your plan' },
};

const VIEWS: PluginView[] = ['component', 'foundations', 'library', 'writing', 'settings', 'license'];

function param(name: string, fallback: string): string {
  return new URLSearchParams(window.location.search).get(name) ?? fallback;
}

const view = param('view', 'component') as PluginView;
const refs = mountShell(VIEWS.includes(view) ? view : 'component');

const theme = param('theme', 'dark') as ThemeMode;
// The real wiring, seeded from the URL, so the theme button behaves as shipped.
wireShellTheme(refs, theme === 'light' ? 'light' : 'dark');

setActiveView(refs, VIEWS.includes(view) ? view : 'component');
renderAllowance(refs.header, ALLOWANCES[param('allowance', 'normal')] ?? ALLOWANCES.normal);

/** Keyed for `?state=`. */
const COMPONENT_STATES: Record<string, ComponentScreenState> = {
  empty: { kind: 'empty' },
  waiting: { kind: 'empty', waiting: true },
  reading: { kind: 'reading', componentName: 'buttonPrimary' },
  ready: { kind: 'ready', componentName: 'buttonPrimary' },
  // A generatingMessages phase: the shipped build always sets one.
  building: { kind: 'building', componentName: 'buttonPrimary', action: 'create', phase: 'Composing sections' },
  success: { kind: 'success', componentName: 'buttonPrimary', replaced: false },
  error: {
    kind: 'error',
    componentName: 'buttonPrimary',
    message: 'Frame failed: the component has no variants to read.',
  },
};

/** Canned facts. Real components derive these from the extracted spec. */
const FACTS: Record<string, ComponentFacts> = {
  unknown: NO_FACTS,
  none: { ...NO_FACTS, hasStates: false },
  atom: { ...NO_FACTS, isAtom: true, hasStates: false },
  states: { ...NO_FACTS, hasStates: true },
  variants: {
    ...NO_FACTS,
    hasStates: true,
    hasHiddenParts: true,
    variants: [
      {
        nodeId: '1:1',
        chips: [{ text: 'Small', axis: 'Size', tone: 'value', title: 'Size: Small' }],
      },
      {
        nodeId: '1:2',
        chips: [{ text: 'Large', axis: 'Size', tone: 'value', title: 'Size: Large' }],
      },
      {
        nodeId: '1:3',
        chips: [{ text: 'Disabled', tone: 'flag', title: 'Disabled: true' }],
      },
    ],
    defaultVariantIds: new Set(['1:1']),
  },
  manyVariants: {
    ...NO_FACTS,
    hasStates: true,
    variants: Array.from({ length: 36 }, (_, index) => ({
      nodeId: `many:${index + 1}`,
      chips: [
        {
          text: ['Small', 'Medium', 'Large'][index % 3],
          axis: 'Size',
          tone: 'value' as const,
          title: `Size: ${['Small', 'Medium', 'Large'][index % 3]}`,
        },
        {
          text: ['Default', 'Hover', 'Pressed', 'Disabled'][index % 4],
          axis: 'State',
          tone: 'value' as const,
          title: `State: ${['Default', 'Hover', 'Pressed', 'Disabled'][index % 4]}`,
        },
      ],
    })),
    defaultVariantIds: new Set(['many:1']),
  },
};

if (view === 'component') {
  const screen = COMPONENT_STATES[param('state', 'ready')] ?? COMPONENT_STATES.ready;
  const selection = createComponentSelection(param('ai', 'on') !== 'off');
  // Open groups come from the URL: ?expand=usage,specs
  const expand = param('expand', 'usage').split(',').filter(Boolean);
  selection.expanded = new Set(expand as GroupId[]);
  selection.variantsExpanded = param('variants', 'collapsed') === 'expanded';
  const fallbackFacts = screen.kind === 'reading' ? 'unknown' : 'none';
  const facts = FACTS[param('facts', fallbackFacts)] ?? FACTS[fallbackFacts];
  selection.variantIds = new Set(facts.defaultVariantIds);
  // The same per-component default the real screen seeds.
  selection.includeHidden = defaultIncludeHidden(facts);
  const renderComponentFixture = () => renderComponentScreen(
    refs, screen, selection, facts, false,
    ALLOWANCES[param('allowance', 'normal')] ?? ALLOWANCES.normal,
  );
  const repaintComponentFixture = (selector?: string) => {
    const scrollTop = refs.scroll.scrollTop;
    renderComponentFixture();
    refs.scroll.scrollTop = scrollTop;
    if (selector) {
      document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    }
  };
  const syncVariantFixture = () => {
    const inputs = [
      ...refs.scroll.querySelectorAll<HTMLInputElement>('[data-variant]'),
    ];
    for (const input of inputs) {
      const selected = Boolean(
        input.dataset.variant && selection.variantIds.has(input.dataset.variant),
      );
      input.checked = selected;
      input.closest('.sl-section-row')?.classList.toggle('is-selected', selected);
    }
    const selectedCount = inputs.filter((input) => input.checked).length;
    const count = refs.scroll.querySelector<HTMLElement>('[data-variant-count]');
    if (count) count.textContent = variantCountLabel(selectedCount, inputs.length);
    const bulk = refs.scroll.querySelector<HTMLInputElement>('[data-variants-bulk]');
    if (bulk) {
      const state = variantBulkState(
        selection.variantIds,
        inputs.flatMap((input) => input.dataset.variant ? [input.dataset.variant] : []),
      );
      bulk.checked = state.checked;
      bulk.indeterminate = state.mixed;
      bulk.dataset.mixed = String(state.mixed);
      bulk.setAttribute('aria-checked', state.mixed ? 'mixed' : String(state.checked));
    }
  };
  renderComponentFixture();

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const group = target.closest<HTMLButtonElement>('[data-group]');
    if (group?.dataset.group) {
      const groupId = group.dataset.group as GroupId;
      if (selection.expanded.has(groupId)) selection.expanded.delete(groupId);
      else selection.expanded.add(groupId);
      repaintComponentFixture(`[data-group="${groupId}"]`);
      return;
    }
    if (target.closest('[data-variants]')) {
      selection.variantsExpanded = !selection.variantsExpanded;
      repaintComponentFixture('[data-variants]');
      return;
    }
    const measure = target.closest<HTMLButtonElement>('[data-measure]');
    if (measure?.dataset.measure && measure.getAttribute('aria-disabled') !== 'true') {
      const id = measure.dataset.measure as 'size' | 'padding' | 'spacing';
      if (selection.measureViews.has(id)) selection.measureViews.delete(id);
      else selection.measureViews.add(id);
      repaintComponentFixture(`[data-measure="${id}"]`);
    }
  });

  document.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const groupId = input.dataset.groupBulk as GroupId | undefined;
    if (groupId) {
      const unavailable = unavailableSections(facts);
      const groupState = sectionGroups(
        selection.sections,
        selection.expanded,
        selection.aiEnabled,
        unavailable,
      ).find((item) => item.id === groupId);
      if (!groupState) return;
      applyGroupBulk(
        selection.sections,
        groupId,
        groupState.included < groupState.total,
        unavailable,
      );
      repaintComponentFixture(`[data-group-bulk="${groupId}"]`);
      return;
    }
    if (input.hasAttribute('data-variants-bulk')) {
      const ids = facts.variants.map((variant) => variant.nodeId);
      const state = variantBulkState(selection.variantIds, ids);
      applyVariantBulk(selection.variantIds, ids, !state.checked);
      syncVariantFixture();
      input.focus({ preventScroll: true });
      return;
    }
    if (input.dataset.variant) {
      if (input.checked) selection.variantIds.add(input.dataset.variant);
      else selection.variantIds.delete(input.dataset.variant);
      syncVariantFixture();
      input.focus({ preventScroll: true });
      return;
    }
    if (input.id === 'sl-ai-toggle') {
      selection.aiEnabled = input.checked;
      repaintComponentFixture('#sl-ai-toggle');
      return;
    }
    if (!input.dataset.section) return;
    const sectionId = input.dataset.section as SectionId;
    if (input.checked) selection.sections.add(sectionId);
    else selection.sections.delete(sectionId);
    repaintComponentFixture(`[data-section="${sectionId}"]`);
  });
}

const FOUNDATION_SPEC = {
  collections: [
    {
      id: 'mapped-colors',
      name: 'Mapped Colors',
      defaultModeId: 'light',
      modes: [
        { modeId: 'light', name: 'Light' },
        { modeId: 'dark', name: 'Dark' },
        { modeId: 'contrast', name: 'High contrast' },
      ],
      variables: Array.from({ length: 138 }, (_, index) => ({
        id: `color-${index}`,
        name: `Mapped/Color ${index + 1}`,
        resolvedType: 'COLOR',
        valuesByMode: {},
      })),
    },
    {
      id: 'foundation',
      name: 'Foundation',
      defaultModeId: 'default',
      modes: [{ modeId: 'default', name: 'Default' }],
      variables: Array.from({ length: 178 }, (_, index) => ({
        id: `foundation-${index}`,
        name: `Group ${Math.min(5, Math.floor(index / 36) + 1)}/Token ${index + 1}`,
        resolvedType: 'FLOAT',
        valuesByMode: {},
      })),
    },
    {
      id: 'mapped-density',
      name: 'Mapped Density',
      defaultModeId: 'comfortable',
      modes: [
        { modeId: 'compact', name: 'Compact' },
        { modeId: 'comfortable', name: 'Comfortable' },
        { modeId: 'spacious', name: 'Spacious' },
      ],
      variables: Array.from({ length: 24 }, (_, index) => ({
        id: `density-${index}`,
        name: `Density/Token ${index + 1}`,
        resolvedType: 'FLOAT',
        valuesByMode: {},
      })),
    },
    {
      id: 'mapped-radius',
      name: 'Mapped Radius',
      defaultModeId: 'default',
      modes: [
        { modeId: 'compact', name: 'Compact' },
        { modeId: 'default', name: 'Default' },
        { modeId: 'rounded', name: 'Rounded' },
        { modeId: 'pill', name: 'Pill' },
      ],
      variables: Array.from({ length: 7 }, (_, index) => ({
        id: `radius-${index}`,
        name: `Radius/Token ${index + 1}`,
        resolvedType: 'FLOAT',
        valuesByMode: {},
      })),
    },
  ],
  textStyles: Array.from({ length: 21 }, (_, index) => ({
    id: `style-${index}`,
    name: `Text style ${index + 1}`,
  })),
  // The screen reads every source array; a fixture without one throws.
  effectStyles: [],
} as unknown as FoundationSpec;

const FOUNDATION_SELECTION: FoundationSelection = {
  collections: FOUNDATION_SPEC.collections.map((collection) => ({
    collectionId: collection.id,
    modeIds: collection.modes.slice(0, 4).map((mode) => mode.modeId),
  })),
  textStyles: true,
  effectStyles: false,
};

if (view === 'foundations') {
  const stateName = param('state', 'ready');
  const state: FoundationScreenState =
    stateName === 'loading' ? { kind: 'loading' }
      : stateName === 'error' ? { kind: 'error', message: 'Could not read this file.' }
        : stateName === 'progress' ? { kind: 'generating', done: 2, total: 9 }
          : { kind: 'ready' };
  let foundationSelection = param('selection', 'all') === 'partial'
    ? {
        collections: FOUNDATION_SELECTION.collections.slice(0, 2),
        textStyles: false,
        effectStyles: false,
      }
    : FOUNDATION_SELECTION;
  const refreshing = param('refreshing', '0') === '1';
  // `?empty=1` is a file with no local collections or styles.
  const foundationSpec = param('empty', '0') === '1'
    ? { ...FOUNDATION_SPEC, collections: [], textStyles: [], effectStyles: [] }
    : FOUNDATION_SPEC;
  renderFoundationScreen(refs, state, foundationSpec, foundationSelection, refreshing);

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (target.closest('[data-foundation-bulk]')) {
      const all = foundationSelection.collections.length === FOUNDATION_SPEC.collections.length
        && foundationSelection.textStyles;
      foundationSelection = all ? clearAll() : selectAll(FOUNDATION_SPEC);
      renderFoundationScreen(refs, state, foundationSpec, foundationSelection, refreshing);
      return;
    }

    const source = target.closest<HTMLButtonElement>('[data-foundation-source]');
    if (!source?.dataset.foundationSource) return;
    const checked = source.getAttribute('aria-pressed') !== 'true';
    foundationSelection = source.dataset.textStyles === 'true'
      ? toggleTextStyles(foundationSelection, checked)
      : toggleCollection(
          foundationSelection,
          FOUNDATION_SPEC,
          source.dataset.foundationSource,
          checked,
        );
    renderFoundationScreen(refs, state, foundationSpec, foundationSelection, refreshing);
  });
}

/** One fixture behind both the Library and the search palette, as ui-vnext.ts
 *  has one `libraryEntries`, so a palette result always has a row to open. */
const LIBRARY_NAMES = [
  'buttonPrimary',
  'buttonText',
  'inputField',
  'checkbox',
  'radioGroup',
  'selectMenu',
  'searchField',
  'navigationItem',
  'tooltip',
  'dialog',
  'toast',
  'avatar',
  'badge',
  'pagination',
  'Foundations · Semantic',
  'Foundations · Typography',
];
const LIBRARY_NOW = Date.UTC(2026, 6, 29, 12);
const WRITING_FIXTURE = view === 'writing';
const LIBRARY_ENTRIES: LibraryEntry[] = LIBRARY_NAMES.map((name, index) => ({
  docId: `doc-${index + 1}`,
  kind: name.startsWith('Foundations') ? 'foundation' : 'component',
  label: name,
  componentName: name,
  pageName: name.startsWith('Foundations') ? 'Foundations' : 'Documentation',
  // The shape main.ts sends.
  sourceLabel: name.startsWith('Foundations')
    ? name.replace('Foundations · ', '')
    : 'Components',
  generatedAt: LIBRARY_NOW - (index + 1) * 3_600_000,
  sourceNodeId: name.startsWith('Foundations') ? '' : `source-${index + 1}`,
  sourceExists: true,
  selfEdited: index === 6 || (WRITING_FIXTURE && index === 1),
  storedContentHash: `stored-${index + 1}`,
  ...(name.startsWith('Foundations')
    ? {
      currentContentHash: `stored-${index + 1}`,
      foundationIcon: name.endsWith('Typography')
        ? ('typography' as const)
        : ('color' as const),
      // The scope main sends, so the Foundation row can list its blank variables.
      ...(WRITING_FIXTURE && name.endsWith('Semantic')
        ? {
          foundationScope: {
            target: 'collection' as const,
            collectionId: 'mapped-colors',
            collectionName: 'Mapped Colors',
            modeIds: ['light', 'dark'],
          },
        }
        : {}),
    }
    : {}),
  // The shape main sends: sections drawn as placeholders, and the ticked ones.
  ...(WRITING_FIXTURE && !name.startsWith('Foundations')
    ? index < 2
      ? {
        unwrittenSections: ['whenToUse', 'dosDonts'] as SectionId[],
        sections: ['definition', 'whenToUse', 'dosDonts', 'anatomy'] as SectionId[],
      }
      // Read and nothing unwritten: a known state, as a rebuilt doc reports.
      : { unwrittenSections: [] as SectionId[] }
    : {}),
}));

/** `?view=writing`: the Writing screen. The gaps are the reply main sends
 *  for the first row (`writingGaps`), and the Foundation spec is the one the UI
 *  holds from the `foundation` reply, with one variable left without a
 *  description. */
const WRITING_COMPONENT_GAPS = new Map<string, WritingGap[]>(WRITING_FIXTURE
  ? LIBRARY_ENTRIES.filter((entry) => entry.kind === 'component').map((entry, index) => [
    entry.docId,
    index === 0
      ? [
        { kind: 'component', id: '10:20', name: 'Button' },
        { kind: 'slot', id: '10:20', propertyName: 'Content#1:2', name: 'Button / Content' },
      ]
      : [],
  ])
  : []);
/** A semantic colour collection shaped like a real one: aliases into a
 *  primitive scale, one mode that does not resolve, and one direct colour
 *  with alpha. Eight of its variables are blank. */
const WRITING_PRIMITIVES: Record<string, string> = {
  'colors/blue/25': '#F2F9FF', 'colors/blue/400': '#4E84DA', 'colors/blue/500': '#2E72D1',
  'colors/blue/600': '#1D5FB0', 'colors/blue/700': '#104E8F', 'colors/blue/900': '#002A4D',
  'colors/gray/25': '#F7F8FA', 'colors/gray/300': '#A9AEB8', 'colors/gray/600': '#5B6070',
  'colors/gray/800': '#3B3E4D', 'colors/gray/900': '#1B1D24',
};
const alias = (target: string): unknown => ({
  kind: 'alias', targetName: target, targetCollection: 'Primitives', external: false,
  resolved: { kind: 'color', hex: WRITING_PRIMITIVES[target], alpha: 1 },
});
const WRITING_VARIABLES: [string, unknown, unknown, string][] = [
  ['color/surface/primary/light', alias('colors/blue/25'), alias('colors/blue/900'), ''],
  ['color/surface/primary/default', alias('colors/blue/500'), alias('colors/blue/500'), ''],
  ['color/surface/primary/hover', alias('colors/blue/600'), alias('colors/blue/500'), ''],
  ['color/surface/primary/focus', alias('colors/blue/500'), alias('colors/blue/400'), ''],
  ['color/surface/primary/press', alias('colors/blue/700'), alias('colors/blue/600'), ''],
  ['color/surface/primary/disabled', alias('colors/gray/300'), alias('colors/gray/800'), ''],
  ['color/surface/secondary/default', alias('colors/gray/25'), alias('colors/gray/900'), 'Described.'],
  ['color/text/primary/default', alias('colors/gray/900'), alias('colors/gray/25'), ''],
  ['color/text/primary/muted', alias('colors/gray/600'), { kind: 'unresolved', reason: 'missing' }, ''],
  ['color/border/strong', { kind: 'color', hex: '#000000', alpha: 0.2 }, { kind: 'color', hex: '#FFFFFF', alpha: 0.24 }, 'Described.'],
];
const WRITING_FOUNDATION: FoundationSpec | null = WRITING_FIXTURE
  ? ({
    ...FOUNDATION_SPEC,
    collections: [{
      id: 'mapped-colors', name: 'Mapped Colors', defaultModeId: 'light',
      modes: [{ modeId: 'light', name: 'Light' }, { modeId: 'dark', name: 'Dark' }],
      variables: WRITING_VARIABLES.map(([name, light, dark, description], index) => ({
        id: `writing-${index}`, name, resolvedType: 'COLOR', group: 'Mapped', description,
        provenance: { id: `VariableID:writing-${index}` },
        valuesByMode: { light, dark },
      })),
    }],
  } as unknown as FoundationSpec)
  : null;
const writingVariableKey = (index: number): string => `variable:VariableID:writing-${index}`;
const WRITING_SLOT_KEY = writingTaskKey({ kind: 'slot', id: '10:20', propertyName: 'Content#1:2', name: 'Button / Content' });
/** AI drafts on four tokens and the slot, a person's draft on two. */
const WRITING_DRAFTS = new Map<string, WritingDraft>(WRITING_FIXTURE
  ? [
    [writingVariableKey(0), { text: 'Tinted background for primary content on light surfaces, such as selected rows.', origin: 'ai' }],
    [writingVariableKey(1), { text: 'Fill for primary actions at rest.', origin: 'ai' }],
    [writingVariableKey(2), { text: 'Fill for primary actions under the pointer.', origin: 'ai' }],
    [writingVariableKey(3), { text: 'Fill for primary actions with keyboard focus.', origin: 'ai' }],
    [writingVariableKey(7), { text: 'Body text on any surface.', origin: 'person' }],
    [writingVariableKey(8), { text: 'Secondary text', origin: 'person' }],
    [WRITING_SLOT_KEY, { text: 'Holds the label and an optional leading icon.', origin: 'ai' }],
  ]
  : []);

if (view === 'writing') {
  const stateName = param('state', 'ready');
  const semantic = LIBRARY_ENTRIES.find((entry) => entry.label === 'Foundations · Semantic');
  const semanticId = semantic?.docId ?? '';
  // One closed task per doc that is no longer an open gap, so the done list shows.
  const overviewGap = { kind: 'section' as const, id: 'doc-1', sectionId: 'definition' as SectionId, name: 'Overview' };
  const doneVariable = { kind: 'variable' as const, id: 'VariableID:writing-6', name: 'color/surface/secondary/default' };
  const done = new Map<string, TaskRef>([
    [docTaskKey('doc-1', writingTaskKey(overviewGap)), { gap: overviewGap, docId: 'doc-1' }],
    [docTaskKey(semanticId, writingTaskKey(doneVariable)), { gap: doneVariable, docId: semanticId }],
  ]);
  const none = { groups: [], noDocs: false, openFields: 0, openSections: 0, docsWithOpen: 0, unsaved: 0 };
  if (stateName === 'loading') {
    renderWritingScreen(refs, { ...none, known: true, unknownReasons: [], loading: true, refreshing: true, checkProgress: { label: 'Finding docs in this file' } });
  } else if (stateName === 'unknown') {
    renderWritingScreen(refs, {
      ...none,
      known: false,
      unknownReasons: [WRITING_UNKNOWN_RUNNING, WRITING_UNKNOWN_OLDER, WRITING_UNKNOWN_UNREAD],
      loading: false,
    });
  } else if (stateName === 'empty') {
    renderWritingScreen(refs, { ...none, known: true, unknownReasons: [], loading: false, checkedLabel: 'Checked just now' });
  } else {
    // A save waiting on its check, and one Figma refused.
    const saving = new Map([[docTaskKey(semanticId, writingVariableKey(4)), {
      state: 'checking' as const, text: 'Fill for primary actions while pressed.', origin: 'person' as const,
    }]]);
    const errors = new Map([[docTaskKey(semanticId, writingVariableKey(8)), 'That variable is no longer in this file.']]);
    const model = buildWritingModel(LIBRARY_ENTRIES, {
      drift: new Map<string, LibraryDriftState>(LIBRARY_ENTRIES.map((entry) => [entry.docId, 'inSync'])),
      componentGaps: WRITING_COMPONENT_GAPS,
      foundation: WRITING_FOUNDATION,
      drafts: WRITING_DRAFTS,
      done,
      saving,
      errors,
      doneOpen: new Set(['doc-1']),
    });
    // `?state=checking` shows the subline while a pass is out.
    const checking = stateName === 'checking'
      ? { refreshing: true, checkProgress: { label: 'Checking for source changes', current: 3, total: 9 } }
      : { checkedLabel: 'Checked just now' };
    // The explainer shows as on a first visit; `?why=0` as after it was dismissed.
    renderWritingScreen(refs, {
      ...model, ...checking, loading: false, freeTier: true, confirmDiscard: stateName === 'confirm', why: param('why', '1') !== '0',
    });
  }
}

/** Set by the Library fixture so the palette can hand off to a row; null on
 *  every other screen, as in the plugin. */
let revealLibraryFixtureRow: ((docId: string) => void) | null = null;

if (view === 'library') {
  // `?rebuild=N` marks the N rows after the drifted ones stale.
  const rebuildRows = Number(param('rebuild', '0')) || 0;
  const drift = new Map<string, LibraryDriftState>(
    LIBRARY_ENTRIES.map((entry, index) => [
      entry.docId,
      index < 3 ? 'drifted' : index < 3 + rebuildRows ? 'staleVersion' : 'inSync',
    ]),
  );
  // `?missing=1` orphans three rows: a deleted component, an old one-variable
  // doc, and one whose main thread sent no reason.
  if (param('missing', '0') === '1') {
    const reasons = [
      SOURCE_COMPONENT_GONE,
      'Variables that are not in a group now share one doc. Create the static docs again, then delete this one.',
      undefined,
    ];
    reasons.forEach((reason, index) => {
      Object.assign(LIBRARY_ENTRIES[index + 3], {
        sourceExists: false, ...(reason ? { sourceMissingReason: reason } : {}),
      });
    });
  }
  let libraryFilter: LibraryFilter = param('filter', 'all') as LibraryFilter;
  // The shape componentChangeGroups returns, including a two-line item.
  const changes = new Map<string, LibraryChangeResult>([
    [LIBRARY_ENTRIES[0].docId, { state: 'ready', groups: [
      { label: 'Tokens', items: [
        {
          text: 'Container / fill: color/surface/primary/default changed to colors/gray/1000',
          scope: '1 of 128 variants: type Primary · size Large · others at default',
        },
        {
          text: 'Vector / fill: color/icon/primary/primary changed to color/surface/semantic/informative/press',
          scope: '32 of 128 variants: type Outline · disabled False',
        },
        { text: 'Container / radius: radius/md changed to radius/lg' },
      ] },
      { label: 'Unbound values', items: [{ text: 'Label / padding (hardcoded value): 8 changed to 12' }] },
    ] }],
    [LIBRARY_ENTRIES[1].docId, { state: 'unavailable', reason: 'noBaseline' }],
  ]);
  let expandedDocId: string | null =
    param('state', 'expanded') === 'expanded' ? LIBRARY_ENTRIES[0].docId : null;
  let menuDocId: string | null =
    param('menu', 'closed') === 'open' ? LIBRARY_ENTRIES[0].docId : null;
  // `?reveal=1` marks the row the search palette would have opened.
  let revealedDocId: string | null = param('reveal', '0') === '1'
    ? LIBRARY_ENTRIES[LIBRARY_ENTRIES.length - 1].docId
    : null;
  let refreshing = param('state', 'expanded') === 'refreshing';
  let updatingAll = param('state', 'expanded') === 'updating';
  // `?state=checking` replays a source check: component rows start pending and
  // one settles every 400ms after a 1.5s pause. `?checked=1` starts from a
  // checked Library. A `?rebuild=N` row is never pending (initialLibraryDrift).
  const replayCheck = param('state', 'expanded') === 'checking';
  let checkedLabel: string | null = param('checked', '0') === '1' ? 'Checked 4 min ago' : null;
  const pendingDocs = new Set<string>(replayCheck
    ? LIBRARY_ENTRIES
      .filter((entry) => entry.kind === 'component' && drift.get(entry.docId) !== 'staleVersion')
      .map((entry) => entry.docId)
    : []);
  const pendingTotal = pendingDocs.size;

  /*
   * Synthetic id and key in the real formats (`lib_` + 24 hex, `sl_` + 48
   * hex). Never a live key: a pull key in a dev-only file is still a pull key.
   */
  const PUBLISHED_BASE: PublishState = {
    ...createPublishState(),
    infoKnown: true,
    libraryId: `lib_${'a1b2c3d4'.repeat(3)}`,
    pullKey: `sl_${'0f'.repeat(24)}`,
    lastPublishedAt: '2026-09-01T09:12:00.000Z',
    version: '1.4.2',
  };
  const IDLE_BASE: PublishState = { ...createPublishState() };

  const PUBLISH_FIXTURES: Record<string, PublishState> = {
    // The only fixture with infoKnown false.
    checking: { ...IDLE_BASE },
    collecting: { ...IDLE_BASE, infoKnown: true, status: 'collecting' },
    uploading: {
      ...IDLE_BASE,
      infoKnown: true,
      status: 'uploading',
      libraryId: `lib_${'a1b2c3d4'.repeat(3)}`,
      pullKey: `sl_${'0f'.repeat(24)}`,
      lastPublishedAt: '2026-08-30T09:12:00.000Z',
      version: '1.4.2',
    },
    // No message (success is a toast), and the proposal a real publish leaves
    // behind (publishedProposal).
    published: {
      ...PUBLISHED_BASE,
      status: 'done',
      proposal: {
        currentVersion: '1.4.2', unchanged: true, minimumBump: null, proposedVersion: null,
        counts: { major: 0, minor: 0, patch: 0 }, changes: [], changesTruncated: false,
      },
    },
    // A second device: the id is in the file, the key is not on this machine.
    idOnly: {
      ...PUBLISHED_BASE,
      status: 'idle',
      pullKey: null,
      lastPublishedAt: '2026-08-30T09:12:00.000Z',
    },
    // Published by a build that stored no date: the status block says so.
    unrecorded: { ...PUBLISHED_BASE, status: 'idle', lastPublishedAt: null },
    error: {
      ...IDLE_BASE,
      infoKnown: true,
      status: 'error',
      message: 'Couldn’t reach Spec Layer. Check your connection and try again.',
    },
    // A failed republish under the setup blocks.
    publishedError: {
      ...PUBLISHED_BASE,
      status: 'error',
      message: 'Nothing was published. This file has no local variables or styles and no component docs yet. '
        + 'Add a variable or style, or create a doc, then try again.',
    },
    // The dry run answered: current, next, reason, raise control, note.
    proposal: {
      ...PUBLISHED_BASE,
      status: 'idle',
      proposal: {
        currentVersion: '1.4.2', unchanged: false, minimumBump: 'minor', proposedVersion: '1.5.0',
        counts: { major: 0, minor: 2, patch: 5 },
        changes: [
          { kind: 'added', entity: 'property', component: 'Button', id: 'icon', name: 'icon', from: null, to: 'instanceSwap', scope: null, bump: 'minor' },
          { kind: 'added', entity: 'state', component: 'Button', id: 'Pressed', name: 'Pressed', from: null, to: null, scope: null, bump: 'minor' },
          { kind: 'changed', entity: 'token_value', component: null, id: 'VariableID:1', name: 'color/primary', from: '#6750a4', to: '#5b438f', scope: 'Light', bump: 'patch' },
        ],
        changesTruncated: false,
      },
    },
    // No library id yet: the local 1.0.0 proposal, no proxy round trip.
    firstVersion: { ...IDLE_BASE, infoKnown: true, proposal: firstPublishProposal() },
    // The dry run answered, but the publisher tried to pick a bump under it.
    belowMinimum: {
      ...PUBLISHED_BASE,
      status: 'error',
      message: 'The changes need at least a minor bump.',
      proposal: {
        currentVersion: '1.4.2', unchanged: false, minimumBump: 'minor', proposedVersion: '1.5.0',
        counts: { major: 0, minor: 1, patch: 0 }, changes: [], changesTruncated: false,
      },
    },
    // The dry run round trip failed: the minimum bump still applies on publish.
    dryRunFailed: { ...PUBLISHED_BASE, status: 'idle', proposalStatus: 'failed' },
  };

  // The same shape as historyScreen.test.ts's LOG.
  const HISTORY_LOG: VersionLog = { v: 1, records: [
    {
      version: '2.0.0', publishedAt: '2026-09-12T10:00:00.000Z', bump: 'major', minimumBump: 'minor',
      note: 'Card is new API and the old icon slot is gone.', contentHash: 'c2', bundleHash: 'b2',
      extractorVersion: '2', pluginVersion: '5.1.0',
      counts: { major: 1, minor: 1, patch: 1 },
      changes: [
        { kind: 'removed', entity: 'property', component: 'Button', id: 'icon', name: 'icon', from: 'instanceSwap', to: null, scope: null, bump: 'major' },
        { kind: 'added', entity: 'component', component: 'Card', id: 'key-card', name: 'Card', from: null, to: null, scope: null, bump: 'minor' },
        { kind: 'changed', entity: 'token_value', component: null, id: 'V1', name: 'color/primary', from: '#6750a4', to: '#5b438f', scope: 'Light', bump: 'patch' },
      ],
      changesTruncated: false,
    },
    {
      version: '1.0.0', publishedAt: '2026-09-01T10:00:00.000Z', bump: 'initial', minimumBump: null, note: null,
      contentHash: 'c1', bundleHash: 'b1', extractorVersion: '2', pluginVersion: '5.0.0',
      counts: { major: 0, minor: 0, patch: 0 }, changes: [], changesTruncated: false,
    },
  ] };

  const HISTORY_FIXTURES: Record<string, HistoryState> = {
    // The newest record starts expanded.
    ready: { status: 'ready', log: HISTORY_LOG, etag: null, message: null, expanded: '2.0.0' },
    loading: { status: 'loading', log: null, etag: null, message: null, expanded: null },
    empty: { status: 'ready', log: { v: 1, records: [] }, etag: null, message: null, expanded: null },
    noLibrary: { status: 'noLibrary', log: null, etag: null, message: null, expanded: null },
    noKey: { status: 'noKey', log: null, etag: null, message: null, expanded: null },
    error: {
      status: 'error', log: null, etag: null, expanded: null,
      message: 'Couldn’t reach Spec Layer. Check your connection and try again.',
    },
    gone: { status: 'gone', log: null, etag: null, message: null, expanded: null },
  };
  let historyFixture: HistoryState =
    { ...(HISTORY_FIXTURES[param('history', 'ready')] ?? HISTORY_FIXTURES.ready) };

  let libraryPane: 'list' | 'publish' | 'history' =
    param('pane', 'list') === 'history' ? 'history' : param('pane', 'list') === 'publish' ? 'publish' : 'list';
  const publishFixture =
    PUBLISH_FIXTURES[param('publish', 'published')] ?? PUBLISH_FIXTURES.published;
  // `?plan=free` shows the free plan's updates line. Its own param, since the
  // allowance crosses every publish state.
  const publishAllowanceFixture: PublishAllowance =
    param('plan', 'pro') === 'free'
      ? { kind: 'free', remaining: 3, limit: 10, resetsAt: '2026-10-01T00:00:00.000Z' }
      : { kind: 'hidden' };

  const renderLibraryFixture = () => {
    if (libraryPane === 'history') {
      renderHistoryScreen(refs, historyFixture);
      return;
    }
    if (libraryPane === 'publish') {
      renderPublishScreen(refs, publishFixture, publishAllowanceFixture, storedComponentFormat(param('format', 'md')));
      return;
    }
    const shownDrift = pendingDocs.size === 0
      ? drift
      : new Map([...drift].map(([docId, state]) => [docId, pendingDocs.has(docId) ? 'pending' as const : state]));
    const checking = refreshing || pendingDocs.size > 0;
    // `?empty=1` is a file with no docs yet.
    const model = buildLibraryModel(param('empty', '0') === '1' ? [] : LIBRARY_ENTRIES, {
      drift: shownDrift,
      changes,
      filter: libraryFilter,
      expandedDocId,
      now: LIBRARY_NOW,
    });
    // Boolean, not a count.
    setRailBadge(refs.sidebar, 'library', model.counts.updates > 0);
    renderLibraryScreen(refs, {
      ...model,
      menuDocId,
      revealedDocId,
      refreshing: checking,
      checkedLabel,
      updatingAll,
      // As in ui-vnext.ts.
      progress: updatingAll
        ? {
            label: 'Updating docs',
            current: 0,
            total: 3,
          }
        : null,
      checkProgress: pendingDocs.size > 0
        ? {
            label: 'Checking for source changes',
            current: pendingTotal - pendingDocs.size,
            total: pendingTotal,
          }
        : refreshing
          ? {
              label: 'Checking for source changes',
              current: 3,
              total: LIBRARY_ENTRIES.length,
            }
          : null,
    });
  };
  renderLibraryFixture();

  if (replayCheck) {
    const settleNext = (): void => {
      const [next] = pendingDocs;
      if (next === undefined) return;
      pendingDocs.delete(next);
      if (pendingDocs.size === 0) checkedLabel = 'Checked just now';
      renderLibraryFixture();
      if (pendingDocs.size > 0) window.setTimeout(settleNext, 400);
    };
    window.setTimeout(settleNext, 1500);
  }

  revealLibraryFixtureRow = (docId: string) => {
    libraryPane = 'list';
    menuDocId = null;
    expandedDocId = null;
    revealedDocId = docId;
    renderLibraryFixture();
    revealLibraryRow(refs, docId);
  };

  /** Mirrors ui-vnext.ts's setLibraryPane, including where focus lands. */
  const setPane = (next: 'list' | 'publish' | 'history', focusSelector: string) => {
    libraryPane = next;
    menuDocId = null;
    renderLibraryFixture();
    document.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  };

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (libraryPane === 'history') {
      event.preventDefault();
      setPane('publish', '[data-publish-history]');
      return;
    }
    if (libraryPane !== 'publish') return;
    event.preventDefault();
    setPane('list', '[data-publish-open]');
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-publish-open]')) {
      setPane('publish', '[data-publish-back]');
      return;
    }
    if (target.closest('[data-publish-back]')) {
      setPane('list', '[data-publish-open]');
      return;
    }
    if (target.closest('[data-publish-history]')) {
      setPane('history', '[data-history-back]');
      return;
    }
    if (target.closest('[data-history-back]')) {
      setPane('publish', '[data-publish-history]');
      return;
    }
    const historyDisclosure = target.closest<HTMLButtonElement>('[data-history-disclosure]');
    if (historyDisclosure?.dataset.historyDisclosure) {
      const version = historyDisclosure.dataset.historyDisclosure;
      historyFixture = { ...historyFixture, expanded: historyFixture.expanded === version ? null : version };
      renderLibraryFixture();
      return;
    }
    const filterButton = target.closest<HTMLButtonElement>('[data-library-filter]');
    if (filterButton?.dataset.libraryFilter) {
      libraryFilter = filterButton.dataset.libraryFilter as LibraryFilter;
      expandedDocId = null;
      menuDocId = null;
      renderLibraryFixture();
      return;
    }
    const disclosure = target.closest<HTMLButtonElement>('[data-library-disclosure]');
    if (disclosure?.dataset.libraryDisclosure) {
      const docId = disclosure.dataset.libraryDisclosure;
      expandedDocId = expandedDocId === docId ? null : docId;
      renderLibraryFixture();
      return;
    }
    const menu = target.closest<HTMLButtonElement>('[data-library-menu]');
    if (menu?.dataset.libraryMenu) {
      menuDocId = menuDocId === menu.dataset.libraryMenu
        ? null
        : menu.dataset.libraryMenu;
      renderLibraryFixture();
      return;
    }
    if (target.closest('[data-library-menu-close]')) {
      menuDocId = null;
      renderLibraryFixture();
      return;
    }
    if (target.closest('[data-library-refresh]')) {
      refreshing = true;
      renderLibraryFixture();
      window.setTimeout(() => {
        refreshing = false;
        renderLibraryFixture();
      }, 450);
      return;
    }
    const batch = target.closest('[data-library-update-all], [data-library-rebuild-all]');
    if (batch) {
      const rebuildOnly = batch.matches('[data-library-rebuild-all]');
      updatingAll = true;
      renderLibraryFixture();
      window.setTimeout(() => {
        for (const [docId, status] of drift) {
          if (status === 'staleVersion' || (!rebuildOnly && status === 'drifted')) drift.set(docId, 'inSync');
        }
        updatingAll = false;
        expandedDocId = null;
        renderLibraryFixture();
      }, 650);
      return;
    }
    const action = target.closest<HTMLButtonElement>('[data-library-action]');
    if (!action?.dataset.libraryAction || !action.dataset.docId) return;
    const docId = action.dataset.docId;
    menuDocId = null;
    if (action.dataset.libraryAction === 'review') {
      expandedDocId = expandedDocId === docId ? null : docId;
    } else if (action.dataset.libraryAction === 'update') {
      drift.set(docId, 'inSync');
      expandedDocId = null;
    } else if (action.dataset.libraryAction === 'remove') {
      const index = LIBRARY_ENTRIES.findIndex((entry) => entry.docId === docId);
      if (index >= 0) LIBRARY_ENTRIES.splice(index, 1);
      drift.delete(docId);
    }
    renderLibraryFixture();
  });
}

if (view === 'settings') {
  const frameTheme = param('frameTheme', 'tech');
  const fixtureTheme = frameTheme === 'custom'
    ? THEME_PRESETS[0].theme
    : THEME_PRESETS.find((item) => item.name.toLowerCase() === frameTheme)?.theme
      ?? THEME_PRESETS[2].theme;
  const tabParam = param('tab', 'frames');
  let settingsState: SettingsScreenState = {
    theme: { ...fixtureTheme },
    customMode: frameTheme === 'custom',
    logoAttached: param('logo', 'empty') === 'attached',
    // `?version=` with no value shows the unstamped branch.
    pluginVersion: param('version', '5.0.0') || null,
    tab: isSettingsTab(tabParam) ? tabParam : 'frames',
    componentFormat: storedComponentFormat(param('format', 'md')),
    // `?usage=off` shows the switch off; the harness sends no events either way.
    usageDataEnabled: param('usage', 'on') !== 'off',
  };
  let customDraft: BrandTheme = { ...THEME_PRESETS[0].theme };
  const renderSettingsFixture = () => renderSettingsScreen(refs, settingsState);
  renderSettingsFixture();

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const tabButton = target.closest<HTMLElement>('[data-settings-tab]');
    const tabId = tabButton?.dataset.settingsTab;
    if (tabId && isSettingsTab(tabId)) {
      settingsState = { ...settingsState, tab: tabId };
      renderSettingsFixture();
      document.querySelector<HTMLElement>(`[data-settings-tab="${tabId}"]`)?.focus();
      return;
    }
    const formatButton = target.closest<HTMLElement>('[data-component-format]');
    const formatValue = formatButton?.dataset.componentFormat;
    if (formatValue && isComponentFormat(formatValue)) {
      settingsState = { ...settingsState, componentFormat: formatValue };
      renderSettingsFixture();
      document.querySelector<HTMLElement>(`[data-component-format="${formatValue}"]`)?.focus();
      return;
    }
    if (target.closest('[data-theme-preset="__custom__"]')) {
      settingsState = {
        ...settingsState,
        theme: { ...customDraft },
        customMode: true,
      };
      renderSettingsFixture();
      document.querySelector<HTMLElement>('[data-theme-preset="__custom__"]')?.focus();
      return;
    }
    const choice = target.closest<HTMLButtonElement>('[data-theme-preset]');
    if (choice?.dataset.themePreset) {
      const preset = THEME_PRESETS.find((item) => item.name === choice.dataset.themePreset);
      if (!preset) return;
      settingsState = {
        ...settingsState,
        theme: { ...preset.theme },
        customMode: false,
        colorError: undefined,
        fontWarning: undefined,
      };
      renderSettingsFixture();
      document.querySelector<HTMLElement>(
        `[data-theme-preset="${choice.dataset.themePreset}"]`,
      )?.focus();
      return;
    }
    if (target.closest('[data-settings-logo-capture]')) {
      settingsState = { ...settingsState, logoAttached: true, logoError: undefined };
      renderSettingsFixture();
      return;
    }
    if (target.closest('[data-settings-logo-remove]')) {
      settingsState = { ...settingsState, logoAttached: false, logoError: undefined };
      renderSettingsFixture();
    }
  });

  document.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const colorField = input.dataset.themeField as
      | 'headerBg'
      | 'accent'
      | 'bodyText'
      | 'tableHeadBg'
      | undefined;
    if (colorField) {
      const value = parseBrandHex(input.value);
      if (!value) {
        settingsState = {
          ...settingsState,
          colorError: 'Enter a 6-digit hex color, e.g. #0d2436.',
        };
      } else {
        customDraft = {
          ...settingsState.theme,
          [colorField]: value,
        } as BrandTheme;
        settingsState = {
          ...settingsState,
          theme: { ...customDraft },
          colorError: undefined,
        };
      }
      renderSettingsFixture();
      return;
    }
    const fontField = input.dataset.themeFont as 'headingFont' | 'bodyFont' | undefined;
    if (fontField) {
      customDraft = {
        ...settingsState.theme,
        [fontField]: input.value.trim() || null,
      };
      settingsState = {
        ...settingsState,
        theme: { ...customDraft },
      };
      renderSettingsFixture();
    }
  });

  document.addEventListener('input', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const colorField = input.dataset.themeField as
      | 'headerBg'
      | 'accent'
      | 'bodyText'
      | 'tableHeadBg'
      | undefined;
    if (!colorField) return;
    const value = parseBrandHex(input.value);
    if (!value) {
      const hint = document.querySelector<HTMLElement>('[data-settings-color-hint]');
      if (hint) hint.textContent = 'Enter a 6-digit hex color, e.g. #0d2436.';
      return;
    }
    customDraft = {
      ...settingsState.theme,
      [colorField]: value,
    } as BrandTheme;
    settingsState = {
      ...settingsState,
      theme: { ...customDraft },
      colorError: undefined,
    };
    renderSettingsFixture();
    document.querySelector<HTMLInputElement>(`[data-theme-field="${colorField}"]`)?.focus();
  });
}

if (view === 'license') {
  let licenseState = param('licenseState', 'free') as LicenseState;
  const stored = ['pro', 'expired', 'inactive', 'unknown', 'removing'].includes(licenseState);
  const failedAttempt = [
    'invalid',
    'disabled',
    'device-limit',
    'unreachable',
  ].includes(licenseState);
  const fixtureKey = stored
    ? 'SPEC-PRO-DEMO-64PN'
    : failedAttempt
      ? `SPEC-${licenseState.toUpperCase()}-DEMO`
      : '';
  let licenseModel: LicenseScreenModel = {
    state: licenseState,
    licenseKey: stored ? fixtureKey : '',
    input: fixtureKey,
    remaining: Number(param('remaining', '4')),
    limit: Number(param('limit', '20')),
    resetsAt: '2026-08-01T00:00:00Z',
  };
  const renderLicenseFixture = () => {
    renderAllowance(
      refs.header,
      licenseModel.state === 'pro' || licenseModel.state === 'removing'
        ? { kind: 'pro' }
        : licenseModel.state === 'unknown'
          ? { kind: 'unknown', message: 'Couldn’t check your plan' }
          : {
              kind: 'free',
              remaining: licenseModel.remaining,
              limit: licenseModel.limit,
              resetsAt: licenseModel.resetsAt,
            },
    );
    renderLicenseScreen(refs, licenseModel);
  };
  renderLicenseFixture();

  document.addEventListener('input', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches('[data-license-input]')) return;
    licenseModel = {
      ...licenseModel,
      input: input.value,
      state: ['invalid', 'disabled', 'device-limit', 'unreachable', 'removed'].includes(
        licenseModel.state,
      )
        ? 'free'
        : licenseModel.state,
    };
    const activate = document.querySelector<HTMLButtonElement>('[data-license-activate]');
    if (activate) activate.disabled = !input.value.trim();
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-license-form]')) return;
    event.preventDefault();
    const key = licenseModel.input.trim();
    if (!key) return;
    const normalized = key.toUpperCase();
    licenseState = normalized.includes('EXPIRED')
      ? 'expired'
      : normalized.includes('INACTIVE')
        ? 'inactive'
        : normalized.includes('DISABLED')
          ? 'disabled'
          : normalized.includes('DEVICE')
            ? 'device-limit'
            : normalized.includes('OFFLINE')
              ? 'unreachable'
              : normalized.startsWith('SPEC-PRO')
                ? 'pro'
                : 'invalid';
    licenseModel = {
      ...licenseModel,
      state: licenseState,
      licenseKey: ['pro', 'expired', 'inactive'].includes(licenseState) ? key : '',
    };
    renderLicenseFixture();
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-license-retry]')) {
      licenseModel = { ...licenseModel, state: 'inactive', input: licenseModel.licenseKey };
      renderLicenseFixture();
      return;
    }
    if (target.closest('[data-license-remove]')) {
      licenseModel = {
        ...licenseModel,
        state: 'removed',
        licenseKey: '',
        input: '',
      };
      renderLicenseFixture();
    }
  });
}

// The projection ui-vnext.ts's currentSearchModel builds, re-derived per
// render so a doc removed in the Library fixture leaves the palette too.
const searchDocuments = (): SearchDocument[] => LIBRARY_ENTRIES.map((entry) => ({
  docId: entry.docId,
  kind: entry.kind,
  label: entry.label,
  sourceLabel: entry.sourceLabel,
  generatedAt: entry.generatedAt,
}));
let harnessSearchOpen = param('search', 'closed') === 'open';
let harnessSearchQuery = param('query', '');
let harnessSearchIndex = Number(param('active', '0')) || 0;

// Mount once, patch after, as ui-vnext.ts does: replacing the layer per
// keystroke restarts the entry animation.
const renderHarnessSearch = (focusInput = false) => {
  const mounted = refs.root.querySelector('[data-global-search-dialog]');
  if (!harnessSearchOpen) {
    mounted?.remove();
    return;
  }
  const model = buildSearchModel(
    searchDocuments(),
    harnessSearchQuery,
    harnessSearchIndex,
  );
  harnessSearchIndex = model.activeIndex;
  if (mounted) patchGlobalSearch(refs.root, model);
  else refs.root.insertAdjacentHTML('beforeend', globalSearchMarkup(model));
  if (focusInput) {
    requestAnimationFrame(() => {
      const input = refs.root.querySelector<HTMLInputElement>('[data-global-search-input]');
      if (!input || document.activeElement === input) return;
      input.focus();
      input.setSelectionRange(harnessSearchQuery.length, harnessSearchQuery.length);
    });
  }
};

const closeHarnessSearch = () => {
  harnessSearchOpen = false;
  renderHarnessSearch();
  requestAnimationFrame(() => refs.searchButton.focus());
};

// An in-place patch, as for typing, so the input keeps focus and caret.
const setHarnessSearchIndex = (index: number) => {
  harnessSearchIndex = index;
  renderHarnessSearch();
};

refs.searchButton.addEventListener('click', () => {
  harnessSearchOpen = true;
  harnessSearchQuery = '';
  harnessSearchIndex = 0;
  renderHarnessSearch(true);
});

document.addEventListener('input', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches('[data-global-search-input]')) return;
  harnessSearchQuery = input.value;
  harnessSearchIndex = 0;
  renderHarnessSearch(true);
});

document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element) || !harnessSearchOpen) return;
  if (target.closest('[data-search-close]')) {
    closeHarnessSearch();
    return;
  }
  if (target.closest('[data-search-clear]')) {
    harnessSearchQuery = '';
    harnessSearchIndex = 0;
    renderHarnessSearch(true);
    return;
  }
  const result = target.closest<HTMLButtonElement>('[data-search-index]');
  if (!result) return;
  const docId = result.dataset.searchDocId;
  closeHarnessSearch();
  setActiveView(refs, 'library');
  if (docId) revealLibraryFixtureRow?.(docId);
});

document.addEventListener('keydown', (event) => {
  if (
    !event.repeat &&
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'k'
  ) {
    event.preventDefault();
    if (harnessSearchOpen) closeHarnessSearch();
    else {
      harnessSearchOpen = true;
      harnessSearchQuery = '';
      harnessSearchIndex = 0;
      renderHarnessSearch(true);
    }
    return;
  }
  if (!harnessSearchOpen) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeHarnessSearch();
    return;
  }
  if (event.key === 'Tab') {
    const dialog = refs.root.querySelector<HTMLElement>('[data-global-search-dialog]');
    const focusable = dialog
      ? [...dialog.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]):not([tabindex="-1"])',
        )].filter((element) => element.offsetParent !== null)
      : [];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
    return;
  }
  const input = event.target instanceof HTMLInputElement
    && event.target.matches('[data-global-search-input]');
  if (!input) return;
  const model = buildSearchModel(
    searchDocuments(),
    harnessSearchQuery,
    harnessSearchIndex,
  );
  if (
    event.key === 'ArrowDown' ||
    event.key === 'ArrowUp' ||
    event.key === 'Home' ||
    event.key === 'End'
  ) {
    event.preventDefault();
    harnessSearchIndex = nextSearchIndex(
      harnessSearchIndex,
      event.key,
      model.results.length,
    );
    renderHarnessSearch(true);
  } else if (event.key === 'Enter' && model.results.length) {
    event.preventDefault();
    const picked = model.results[model.activeIndex];
    closeHarnessSearch();
    setActiveView(refs, 'library');
    revealLibraryFixtureRow?.(picked.docId);
  }
});

const syncHarnessSearchPointer = (target: EventTarget | null) => {
  if (!harnessSearchOpen || !(target instanceof Element)) return;
  const result = target.closest<HTMLElement>('[data-search-index]');
  if (!result?.dataset.searchIndex) return;
  setHarnessSearchIndex(Number(result.dataset.searchIndex));
};

document.addEventListener('pointerover', (event) => {
  syncHarnessSearchPointer(event.target);
});

document.addEventListener('focusin', (event) => {
  syncHarnessSearchPointer(event.target);
});

renderHarnessSearch(harnessSearchOpen);

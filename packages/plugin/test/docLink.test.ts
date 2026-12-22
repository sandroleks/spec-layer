import { describe, it, expect, vi } from 'vitest';
import { EXTRACTOR_VERSION, buildFoundation, type ProseV2, type SpecHashProjection, type FoundationUnitContent } from '@spec-layer/extractor';
import {
  serializeDocLink, parseDocLink, serializeRegistry, parseRegistry,
  addDoc, removeDoc, pruneRegistry, textContentHash, resolveStatus,
  isFoundationLink, foundationScopeKey, retargetScope, mergeFoundationGroupDescriptions, missingScopeReason, SOURCE_COMPONENT_GONE,
  DOC_LINK_KEY, DOC_PROSE_KEY, DOC_BASELINE_KEY, BASELINE_BUDGET_BYTES,
  serializeProse, parseProse, PROSE_BUDGET_BYTES,
  serializeBaseline, parseBaseline, baselineFor,
  type DocLinkData, type FoundationDocLink, type ComponentDocLink,
  type DocBaseline, type ComponentDocBaseline, type FoundationDocBaseline,
} from '../src/docLink';

const DATA: DocLinkData = {
  v: 1, sourceNodeId: '10:2', contentHash: 'abc', selfHash: 'def',
  config: { sections: ['definition', 'anatomy'], variantIds: ['1:1'], aiEnabled: true, anatomyView: 'diagram', measureViews: ['size', 'padding', 'spacing'], includeHidden: false },
  generatedAt: 1720000000000, pluginVersion: '3.0.0',
};

describe('docLink data', () => {
  it('round-trips DocLinkData', () => {
    expect(parseDocLink(serializeDocLink(DATA))).toEqual(DATA);
  });
  it('round-trips extractorVersion, so a freshly generated doc reads its own EXTRACTOR_VERSION back', () => {
    // Regression guard: the main thread must stamp specVersion onto every
    // ComponentDocLink it persists (main.ts's renderDocFrame handler), or a
    // doc generated today reads back with no specVersion at all and shows
    // "Rebuild needed" forever, exactly like a genuinely stale pre-0.2 doc
    // (see the specVersion doc comment on ComponentDocLink above). This
    // exercises the same serialize -> pluginData string -> parse round trip
    // the plugin actually performs, not just the type-level field.
    const fresh: DocLinkData = { ...DATA, extractorVersion: EXTRACTOR_VERSION };
    const parsed = parseDocLink(serializeDocLink(fresh)) as ComponentDocLink;
    expect(parsed.extractorVersion).toBe(EXTRACTOR_VERSION);
  });
  it('parseDocLink returns null on garbage / wrong shape / empty', () => {
    expect(parseDocLink('')).toBeNull();
    expect(parseDocLink('not json')).toBeNull();
    expect(parseDocLink(JSON.stringify({ v: 2 }))).toBeNull();
    expect(parseDocLink(JSON.stringify({ v: 1, sourceNodeId: 5 }))).toBeNull();
  });
  it('normalizes missing/invalid config sub-fields to safe defaults', () => {
    const raw = JSON.stringify({
      ...DATA,
      config: { sections: ['definition', 42, 'anatomy'], anatomyView: 'bogus' },
    });
    const parsed = parseDocLink(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.config).toEqual({
      sections: ['definition', 'anatomy'], // non-string dropped
      variantIds: [],                       // missing → default
      aiEnabled: false,                     // missing → default
      anatomyView: 'diagram',               // all links normalize to diagram
      measureViews: [],                     // missing → default
      includeHidden: false,                  // missing → default
    });
  });
  it('reads includeHidden as false unless stored as exactly true', () => {
    const on = JSON.stringify({ ...DATA, config: { ...DATA.config, includeHidden: true } });
    expect((parseDocLink(on) as ComponentDocLink).config.includeHidden).toBe(true);
    const junk = JSON.stringify({ ...DATA, config: { ...DATA.config, includeHidden: 'yes' } });
    expect((parseDocLink(junk) as ComponentDocLink).config.includeHidden).toBe(false);
  });
  it('normalizes legacy anatomy table/both links to diagram', () => {
    const raw = JSON.stringify({
      ...DATA,
      config: { ...DATA.config, anatomyView: 'both' },
    });
    expect((parseDocLink(raw) as ComponentDocLink).config.anatomyView).toBe('diagram');
  });
  it('drops invalid measureViews entries but keeps valid ones', () => {
    const raw = JSON.stringify({
      ...DATA,
      config: { ...DATA.config, measureViews: ['size', 'nope', 'spacing'] },
    });
    expect((parseDocLink(raw) as ComponentDocLink).config.measureViews).toEqual(['size', 'spacing']);
  });
  it('drops a stored section id that no longer exists', () => {
    const blob = JSON.stringify({
      v: 1, kind: 'component', sourceNodeId: '1:2', contentHash: 'h', selfHash: 's',
      generatedAt: 0, pluginVersion: '2.0.0',
      config: { sections: ['definition', 'contrast', 'tokens'], variantIds: [], aiEnabled: false,
                anatomyView: 'diagram', measureViews: [] },
    });
    const parsed = parseDocLink(blob);
    expect(parsed).not.toBeNull();
    expect((parsed as ComponentDocLink).config.sections).toEqual(['definition', 'tokens']);
  });
});

describe('parseDocLink legacy section ids', () => {
  const link = (sections: string[]): string => JSON.stringify({
    v: 1, sourceNodeId: '1:1', contentHash: 'h', selfHash: 's', generatedAt: 1, pluginVersion: '5.1.0',
    extractorVersion: '2',
    config: { sections, variantIds: [], aiEnabled: true, anatomyView: 'diagram', measureViews: ['size'], includeHidden: false },
  });

  it('maps configuration to properties and interactions to pointer plus keyboard', () => {
    const parsed = parseDocLink(link(['definition', 'configuration', 'interactions', 'tokens']));
    expect(parsed && !isFoundationLink(parsed) ? parsed.config.sections : null)
      .toEqual(['definition', 'properties', 'pointer', 'keyboard', 'tokens']);
  });

  it('drops an id nobody knows and never duplicates a mapped one', () => {
    const parsed = parseDocLink(link(['contrast', 'properties', 'configuration']));
    expect(parsed && !isFoundationLink(parsed) ? parsed.config.sections : null).toEqual(['properties']);
  });
});

describe('registry', () => {
  it('parses empty/garbage to an empty registry', () => {
    expect(parseRegistry('')).toEqual({ v: 1, docIds: [] });
    expect(parseRegistry('{oops')).toEqual({ v: 1, docIds: [] });
  });
  it('round-trips and add is idempotent', () => {
    let r = parseRegistry(serializeRegistry({ v: 1, docIds: ['a'] }));
    r = addDoc(r, 'b');
    r = addDoc(r, 'b'); // no dup
    expect(r.docIds).toEqual(['a', 'b']);
  });
  it('removeDoc drops the id', () => {
    expect(removeDoc({ v: 1, docIds: ['a', 'b'] }, 'a').docIds).toEqual(['b']);
  });
  it('pruneRegistry keeps only surviving ids (self-heal)', () => {
    expect(pruneRegistry({ v: 1, docIds: ['a', 'b', 'c'] }, new Set(['b'])).docIds).toEqual(['b']);
  });
});

describe('textContentHash', () => {
  it('is order-sensitive and stable', () => {
    const h = textContentHash(['One', 'Two']);
    expect(h).toBe(textContentHash(['One', 'Two']));
    expect(h).not.toBe(textContentHash(['Two', 'One']));
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('resolveStatus (priority: orphaned > updateAvailable > edited > inSync)', () => {
  const f = (o: Partial<{ e: boolean; d: boolean; s: boolean }>) => ({
    sourceExists: o.e ?? true, sourceDrifted: o.d ?? false, selfEdited: o.s ?? false,
  });
  it('orphaned when source gone (even if drifted+edited)', () => {
    expect(resolveStatus(f({ e: false, d: true, s: true }))).toBe('orphaned');
  });
  it('updateAvailable outranks edited', () => {
    expect(resolveStatus(f({ d: true, s: true }))).toBe('updateAvailable');
  });
  it('edited when only edited', () => {
    expect(resolveStatus(f({ s: true }))).toBe('edited');
  });
  it('inSync when all clear', () => {
    expect(resolveStatus(f({}))).toBe('inSync');
  });
});

const FOUNDATION: FoundationDocLink = {
  v: 1, kind: 'foundation',
  scope: {
    target: 'collection', collectionId: 'c1', collectionName: 'Semantic',
    modeIds: ['s1', 's2'],
  },
  contentHash: 'fhash', selfHash: 'fself',
  config: { includeDescriptions: true, aiNotes: false, includeContrast: false },
  generatedAt: 1720000000000, pluginVersion: '3.0.0',
};

describe('docLink foundation variant', () => {
  it('round-trips a foundation link', () => {
    expect(parseDocLink(serializeDocLink(FOUNDATION))).toEqual(FOUNDATION);
  });

  it('round-trips a packed scope on every target', () => {
    for (const scope of [
      { ...FOUNDATION.scope, groups: ['', 'Button', 'Menu'] },
      { target: 'textStyles' as const, groups: ['Heading', 'Body'] },
      { target: 'effectStyles' as const, groups: ['Elevation'] },
    ]) {
      const d: FoundationDocLink = { ...FOUNDATION, scope };
      expect(parseDocLink(serializeDocLink(d))).toEqual(d);
    }
  });

  it('round-trips a text-styles scope', () => {
    const d: FoundationDocLink = { ...FOUNDATION, scope: { target: 'textStyles', group: 'Heading' } };
    expect(parseDocLink(serializeDocLink(d))).toEqual(d);
  });

  it('round-trips an effect-styles link and retargets it unchanged', () => {
    const d: FoundationDocLink = { ...FOUNDATION, scope: { target: 'effectStyles', group: 'Elevation' } };
    const parsed = parseDocLink(serializeDocLink(d));
    expect(parsed).toEqual(d);
    expect(retargetScope(d.scope, [{ id: 'x', name: 'Elevation' }])).toEqual(d.scope);
  });

  it('parses a legacy blob with no kind exactly as a component link', () => {
    const legacy = parseDocLink(serializeDocLink(DATA));
    expect(legacy).toEqual(DATA);
    expect(isFoundationLink(legacy!)).toBe(false);
    expect(legacy && 'kind' in legacy && legacy.kind).toBeFalsy();
  });

  it('narrows with isFoundationLink', () => {
    expect(isFoundationLink(FOUNDATION)).toBe(true);
    expect(isFoundationLink(DATA)).toBe(false);
  });

  it('rejects a foundation blob with an unknown scope target', () => {
    const raw = JSON.stringify({ ...FOUNDATION, scope: { target: 'bogus' } });
    expect(parseDocLink(raw)).toBeNull();
  });

  it('rejects a foundation blob with a missing scope', () => {
    const noScope = { ...FOUNDATION } as Record<string, unknown>;
    delete noScope.scope;
    expect(parseDocLink(JSON.stringify(noScope))).toBeNull();
  });

  it('rejects a collection scope with a non-string collectionId', () => {
    const raw = JSON.stringify({
      ...FOUNDATION,
      scope: { target: 'collection', collectionId: 7, collectionName: 'X', modeIds: [] },
    });
    expect(parseDocLink(raw)).toBeNull();
  });

  it('filters non-string modeIds instead of rejecting the blob', () => {
    const raw = JSON.stringify({
      ...FOUNDATION,
      scope: { ...FOUNDATION.scope, modeIds: ['s1', 42, 's2'] },
    });
    const parsed = parseDocLink(raw);
    expect(parsed).not.toBeNull();
    expect(isFoundationLink(parsed!) && parsed.scope.target === 'collection'
      && parsed.scope.modeIds).toEqual(['s1', 's2']);
  });

  it('normalizes missing foundation config fields to safe defaults', () => {
    const raw = JSON.stringify({ ...FOUNDATION, config: {} });
    const parsed = parseDocLink(raw);
    expect(isFoundationLink(parsed!) && parsed.config)
      .toEqual({ includeDescriptions: true, aiNotes: false, includeContrast: false });
  });

  it('does not require sourceNodeId on a foundation blob', () => {
    const raw = JSON.stringify(FOUNDATION);
    expect(raw).not.toContain('sourceNodeId');
    expect(parseDocLink(raw)).not.toBeNull();
  });

  it('defaults includeContrast to false on a link written before it existed', () => {
    const blob = JSON.stringify({
      v: 1, kind: 'foundation', generatedAt: 0, pluginVersion: '2.0.0',
      contentHash: 'h', selfHash: 's',
      scope: { target: 'collection', collectionId: 'c1', collectionName: 'Semantic', modeIds: ['m1'] },
      config: { includeDescriptions: true, aiNotes: false },
    });
    const parsed = parseDocLink(blob);
    expect(parsed).not.toBeNull();
    expect((parsed as FoundationDocLink).config.includeContrast).toBe(false);
  });

  it('round-trips includeContrast when set', () => {
    const blob = JSON.stringify({
      v: 1, kind: 'foundation', generatedAt: 0, pluginVersion: '2.0.0',
      contentHash: 'h', selfHash: 's',
      scope: { target: 'textStyles' },
      config: { includeDescriptions: false, aiNotes: false, includeContrast: true },
    });
    expect((parseDocLink(blob) as FoundationDocLink).config.includeContrast).toBe(true);
  });

  it('round-trips a foundation collection overview and omits it when absent', () => {
    const withOverview: FoundationDocLink = {
      ...FOUNDATION, collectionOverview: 'Semantic colours for surfaces and text.',
    };
    expect(parseDocLink(serializeDocLink(withOverview))).toEqual(withOverview);
    const parsed = parseDocLink(serializeDocLink(FOUNDATION));
    expect(parsed && 'collectionOverview' in parsed).toBe(false);
  });
});

describe('mergeFoundationGroupDescriptions', () => {
  it('nests a link\'s descriptions under its collection name', () => {
    const link: FoundationDocLink = {
      ...FOUNDATION,
      groupDescriptions: { 'color/surface': 'Surfaces you paint panels with.' },
    };
    expect(mergeFoundationGroupDescriptions([link])).toEqual({
      Semantic: { 'color/surface': 'Surfaces you paint panels with.' },
    });
  });

  it('merges folders from two links that name the same collection (its groups split across docs)', () => {
    const a: FoundationDocLink = {
      ...FOUNDATION,
      scope: { ...FOUNDATION.scope, group: 'color' } as FoundationDocLink['scope'],
      groupDescriptions: { 'color/surface': 'From the color unit.' },
    };
    const b: FoundationDocLink = {
      ...FOUNDATION,
      scope: { ...FOUNDATION.scope, group: 'spacing' } as FoundationDocLink['scope'],
      groupDescriptions: { 'spacing/gap': 'From the spacing unit.' },
    };
    expect(mergeFoundationGroupDescriptions([a, b])).toEqual({
      Semantic: {
        'color/surface': 'From the color unit.',
        'spacing/gap': 'From the spacing unit.',
      },
    });
  });

  it('keeps two DIFFERENT collections that share a folder name from colliding', () => {
    const a: FoundationDocLink = {
      ...FOUNDATION,
      scope: { target: 'collection', collectionId: 'cA', collectionName: 'A', modeIds: [] },
      groupDescriptions: { color: 'From A.' },
    };
    const b: FoundationDocLink = {
      ...FOUNDATION,
      scope: { target: 'collection', collectionId: 'cB', collectionName: 'B', modeIds: [] },
      groupDescriptions: { color: 'From B.' },
    };
    expect(mergeFoundationGroupDescriptions([a, b])).toEqual({
      A: { color: 'From A.' },
      B: { color: 'From B.' },
    });
  });

  it('skips a textStyles-target link rather than inventing a key', () => {
    const link: FoundationDocLink = {
      ...FOUNDATION,
      scope: { target: 'textStyles', group: 'Heading' },
      groupDescriptions: { Heading: 'Large display text.' },
    };
    expect(mergeFoundationGroupDescriptions([link])).toEqual({});
  });

  it('drops a link with no descriptions', () => {
    const link: FoundationDocLink = { ...FOUNDATION };
    delete (link as { groupDescriptions?: unknown }).groupDescriptions;
    expect(mergeFoundationGroupDescriptions([link])).toEqual({});
  });

  it('drops a link whose description map is present but empty', () => {
    const link: FoundationDocLink = { ...FOUNDATION, groupDescriptions: {} };
    expect(mergeFoundationGroupDescriptions([link])).toEqual({});
  });

  it('returns an empty map for no links', () => {
    expect(mergeFoundationGroupDescriptions([])).toEqual({});
  });
});

describe('missingScopeReason', () => {
  const dump = (names: string[], styles: string[] = [], collectionName = 'static') => buildFoundation({
    fileKey: 'F', extractedAt: '2026-11-06T00:00:00.000Z', externals: [], effectStyles: [],
    textStyles: styles.map((name, i) => ({
      id: `s${i}`, name, description: '', fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'AUTO' as const }, letterSpacing: { unit: 'PIXELS' as const, value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE', boundVariables: {},
    })),
    collections: [{ id: 'c1', name: collectionName, defaultModeId: 'm1', modes: [{ modeId: 'm1', name: 'Light' }],
      variables: names.map((name, i) => ({ id: `v${i}`, name, resolvedType: 'FLOAT' as const,
        description: '', codeSyntax: {}, valuesByMode: { m1: i } })) }],
  });
  const whole = {
    target: 'collection' as const, collectionId: 'c1', collectionName: 'static', modeIds: ['m1'],
  };
  const scope = (group: string) => ({ ...whole, group });

  it('explains a one-variable doc from before folderless variables were pooled', () => {
    expect(missingScopeReason(dump(['tooltipPadding', 'color/x']), scope('tooltipPadding')))
      .toBe('Variables that are not in a group now share one doc. Create the static docs again, then delete this one.');
  });

  it('explains the same for a one-style doc', () => {
    expect(missingScopeReason(dump([], ['Body']), { target: 'textStyles', group: 'Body' }))
      .toBe('Styles that are not in a group now share one doc. Create the text styles doc again, then delete this one.');
  });

  it('names the collection as it is called now, since that is what the Foundations list shows', () => {
    expect(missingScopeReason(dump(['tooltipPadding'], [], 'Static tokens'), scope('tooltipPadding')))
      .toContain('Create the Static tokens docs again');
  });

  it('says the collection is gone', () => {
    expect(missingScopeReason(dump(['color/x']), { ...whole, collectionId: 'gone' }))
      .toBe('Its collection is no longer in this file.');
    expect(missingScopeReason(dump(['color/x']), { ...scope('color'), collectionId: 'gone' }))
      .toBe('Its collection is no longer in this file.');
  });

  // Only the doc's own source was searched: another collection may still have
  // a group of that name, so "in this file" would claim too much.
  it('says a group is gone from its source, not from the whole file', () => {
    expect(missingScopeReason(dump(['color/x']), scope('space')))
      .toBe('No group named “space” is in the static collection anymore.');
    expect(missingScopeReason(dump([], ['Body/S']), { target: 'textStyles', group: 'Heading' }))
      .toBe('No group named “Heading” is in this file’s text styles anymore.');
    expect(missingScopeReason(dump([]), { target: 'effectStyles', group: 'Elevation' }))
      .toBe('No group named “Elevation” is in this file’s effect styles anymore.');
  });

  it('says a pack is gone when none of its groups is left', () => {
    expect(missingScopeReason(dump(['color/x']), { ...whole, groups: ['space', 'radius'] }))
      .toBe('None of its groups are in the static collection anymore.');
  });

  it('never quotes an empty name for the doc of ungrouped names', () => {
    const reason = 'Everything it covered in the static collection has been moved into a group or deleted.';
    expect(missingScopeReason(dump(['color/x']), scope(''))).toBe(reason);
    expect(missingScopeReason(dump(['color/x']), { ...whole, groups: [''] })).toBe(reason);
  });

  it('never contains an em or en dash, or claims an Update was tried', () => {
    const spec = dump(['a']);
    for (const s of [scope('a'), scope('b'), scope(''), { ...whole, groups: ['b'] }, { ...whole, collectionId: 'x' }]) {
      expect(missingScopeReason(spec, s)).not.toMatch(/[\u2013\u2014]|Couldn/);
    }
    expect(SOURCE_COMPONENT_GONE).not.toMatch(/[\u2013\u2014]|Couldn/);
  });
});

describe('foundationScopeKey', () => {
  it('keys a collection scope by collection id and group', () => {
    expect(foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'Semantic', modeIds: [] }))
      .toBe('coll:c1');
    expect(foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'Semantic', group: 'color', modeIds: [] }))
      .toBe('coll:c1:group:color');
  });

  it('keys a text-styles scope by group alone, distinct from any collection key', () => {
    expect(foundationScopeKey({ target: 'textStyles' })).toBe('text');
    expect(foundationScopeKey({ target: 'textStyles', group: 'Heading' })).toBe('text:group:Heading');
  });

  it('keys an effect-styles scope apart from text styles and collections', () => {
    expect(foundationScopeKey({ target: 'effectStyles' })).toBe('effect');
    expect(foundationScopeKey({ target: 'effectStyles', group: 'Elevation' })).toBe('effect:group:Elevation');
  });

  it('keys a pack by its groups, apart from a legacy single group', () => {
    const base = { target: 'collection' as const, collectionId: 'c1', collectionName: 'X', modeIds: [] };
    expect(foundationScopeKey({ ...base, groups: ['Button', 'Menu'] }))
      .toBe(foundationScopeKey({ ...base, groups: ['Button', 'Menu'] }));
    expect(foundationScopeKey({ ...base, groups: ['Button'] })).not.toBe(foundationScopeKey({ ...base, group: 'Button' }));
    expect(foundationScopeKey({ ...base, groups: ['Button', 'Menu'] }))
      .not.toBe(foundationScopeKey({ ...base, groups: ['Button'] }));
  });

  it('keeps the root group apart from the whole source', () => {
    // The root group '' is one part of a split source; no group is all of it.
    // Matching one to the other on regenerate would reuse the wrong Section.
    const whole = { target: 'collection' as const, collectionId: 'c1', collectionName: 'X', modeIds: [] };
    expect(foundationScopeKey({ ...whole, group: '' })).not.toBe(foundationScopeKey(whole));
    expect(foundationScopeKey({ target: 'textStyles', group: '' })).not.toBe(foundationScopeKey({ target: 'textStyles' }));
    expect(foundationScopeKey({ target: 'effectStyles', group: '' })).not.toBe(foundationScopeKey({ target: 'effectStyles' }));
  });

  it('treats two collection scopes with the same id but different groups as distinct', () => {
    const a = foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'X', group: 'color', modeIds: [] });
    const b = foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'X', group: 'spacing', modeIds: [] });
    expect(a).not.toBe(b);
  });

  it('is stable regardless of collectionName or modeIds, which are not part of identity', () => {
    const a = foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'Old name', modeIds: ['m1'] });
    const b = foundationScopeKey({ target: 'collection', collectionId: 'c1', collectionName: 'New name', modeIds: ['m1', 'm2'] });
    expect(a).toBe(b);
  });
});

describe('retargetScope', () => {
  const scope = {
    target: 'collection' as const,
    collectionId: 'dead', collectionName: 'Semantic', modeIds: ['m1'],
  };

  it('leaves a scope alone when its collection id still resolves', () => {
    const live = [{ id: 'dead', name: 'Renamed since' }, { id: 'other', name: 'Semantic' }];
    expect(retargetScope(scope, live)).toBe(scope);
  });

  it('retargets to the one live collection sharing the stored name', () => {
    const live = [{ id: 'fresh', name: 'Semantic' }, { id: 'other', name: 'Primitives' }];
    expect(retargetScope(scope, live)).toEqual({ ...scope, collectionId: 'fresh' });
  });

  it('refuses to guess when two live collections share the stored name', () => {
    // Figma allows duplicate collection names. The documented collection may
    // simply be gone, so binding to one of these at random would rebuild the
    // doc from unrelated variables and stamp the wrong id in.
    const live = [{ id: 'a', name: 'Semantic' }, { id: 'b', name: 'Semantic' }];
    expect(retargetScope(scope, live)).toBe(scope);
  });

  it('leaves the scope unresolved when no live collection matches the name', () => {
    expect(retargetScope(scope, [{ id: 'a', name: 'Primitives' }])).toBe(scope);
    expect(retargetScope(scope, [])).toBe(scope);
  });

  it('never touches a text-styles scope', () => {
    const text = { target: 'textStyles' as const, group: 'Heading' };
    expect(retargetScope(text, [{ id: 'a', name: 'Heading' }])).toBe(text);
  });
});

const PROSE: ProseV2 = {
  v: 2,
  overview: { lede: 'A button triggers an action.', body: ['Use it for the main action.'] },
  semantics: ['Always give it an accessible name.'],
  guidelines: [{ do: { rule: 'Use sentence case.', reason: 'It reads faster.' }, dont: { rule: 'Do not nest buttons.', reason: '' } }],
  pointer: ['Hover raises the surface.'],
  keyboard: [{ keys: ['Enter', 'Space'], action: 'Activates the button.' }],
};

describe('prose storage', () => {
  it('uses a key distinct from the doc link, so the library scan never reads it', () => {
    expect(DOC_PROSE_KEY).not.toBe('specLayerDoc');
  });

  it('round-trips every populated v2 field', () => {
    expect(parseProse(serializeProse(PROSE))).toEqual(PROSE);
  });

  it('round-trips the authored list, normalized, and omits it when empty', () => {
    const authored: ProseV2 = { ...PROSE, authored: ['keyboard', 'pointer'] };
    expect(parseProse(serializeProse(authored))).toEqual(authored);
    const junk = JSON.stringify({ ...PROSE, authored: ['pointer', 'bogus', 'pointer', 7, 'overview'] });
    expect(parseProse(junk)?.authored).toEqual(['overview', 'pointer']);
    for (const empty of [[], 'pointer', null]) {
      const parsed = parseProse(JSON.stringify({ ...PROSE, authored: empty }));
      expect(parsed && 'authored' in parsed).toBe(false);
    }
    // Authorship alone is not prose.
    expect(parseProse(JSON.stringify({ v: 2, authored: ['pointer'] }))).toBeNull();
  });

  it('upgrades a stored v1 blob on read', () => {
    const v1 = JSON.stringify({
      definition: 'A button triggers an action. Use it for the main action.',
      accessibility: '- Always give it an accessible name.',
      dos: ['**Use sentence case.** It reads faster.'],
      donts: ['Do not nest buttons.'],
      interactions: '### Keyboard\n- Enter or Space activates the button.\n### Mouse\n- Hover raises the surface.',
    });
    expect(parseProse(v1)).toEqual({
      v: 2,
      overview: { lede: 'A button triggers an action.', body: ['Use it for the main action.'] },
      semantics: ['Always give it an accessible name.'],
      guidelines: [{ do: { rule: 'Use sentence case.', reason: 'It reads faster.' }, dont: { rule: 'Do not nest buttons.', reason: '' } }],
      keyboard: [{ keys: ['Enter', 'Space'], action: 'Activates the button.' }],
      pointer: ['Hover raises the surface.'],
    });
  });

  it('drops a v1 designConsiderations field: Docs 2.0 retires it because no section ever rendered it', () => {
    const v1 = JSON.stringify({
      definition: 'A button triggers an action.',
      accessibility: 'Always give it an accessible name.',
      dos: [],
      donts: [],
      designConsiderations: 'Keep the label short.',
    });
    const parsed = parseProse(v1);
    expect(parsed).not.toBeNull();
    expect(parsed && 'designConsiderations' in parsed).toBe(false);
    expect(parsed?.overview?.lede).toBe('A button triggers an action.');
  });

  it('returns null for absent, unparseable, empty, or unknown-shape data', () => {
    expect(parseProse('')).toBeNull();
    expect(parseProse('not json')).toBeNull();
    expect(parseProse('[]')).toBeNull();
    expect(parseProse('{"v":2}')).toBeNull();
    expect(parseProse('{"v":3,"overview":{"lede":"x","body":[]}}')).toBeNull();
  });

  it('drops a payload over budget rather than writing a truncated document', () => {
    const huge: ProseV2 = { ...PROSE, overview: { lede: 'x'.repeat(PROSE_BUDGET_BYTES + 1), body: [] } };
    expect(serializeProse(huge)).toBe('');
  });

  it('logs the drop instead of dropping silently, naming the size and the budget', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const huge: ProseV2 = { ...PROSE, overview: { lede: 'x'.repeat(PROSE_BUDGET_BYTES + 1), body: [] } };
      serializeProse(huge);
      expect(warn).toHaveBeenCalledTimes(1);
      const [message] = warn.mock.calls[0];
      expect(message).toContain(String(PROSE_BUDGET_BYTES));
      expect(message).toMatch(/\d+ bytes/);
    } finally {
      warn.mockRestore();
    }
  });

  it('works in a realm with no TextEncoder, which is the Figma main thread', () => {
    // serializeProse is called ONLY from main.ts, which runs in Figma's plugin
    // sandbox: a bare JS realm with the figma API and no browser globals. Node
    // provides TextEncoder, so every other test in this file exercises the
    // function in a realm it never actually ships to. Deleting the global is
    // the only way a Node test can reproduce the sandbox.
    const g = globalThis as Record<string, unknown>;
    const saved = g.TextEncoder;
    delete g.TextEncoder;
    try {
      expect(() => serializeProse(PROSE)).not.toThrow();
      expect(parseProse(serializeProse(PROSE))).toEqual(PROSE);
    } finally {
      g.TextEncoder = saved;
    }
  });

  it('counts UTF-8 bytes, not UTF-16 units, for multi-byte and astral text', () => {
    // The budget is a BYTE budget because Figma stores pluginData as UTF-8.
    // Measuring string length instead would let a payload of emoji or CJK sail
    // past a limit it actually exceeds by up to 4x.
    const g = globalThis as Record<string, unknown>;
    const saved = g.TextEncoder;
    delete g.TextEncoder;
    try {
      // Each rocket is 4 UTF-8 bytes but only 2 UTF-16 units, so a string of
      // them sized to just clear the budget in bytes must be dropped.
      const rockets = '\u{1F680}'.repeat(Math.ceil(PROSE_BUDGET_BYTES / 4) + 10);
      expect(serializeProse({ ...PROSE, overview: { lede: rockets, body: [] } })).toBe('');
      // A 3-byte-per-char CJK string just under budget must survive.
      const cjk = '中'.repeat(Math.floor(PROSE_BUDGET_BYTES / 3) - 200);
      expect(serializeProse({ ...PROSE, overview: { lede: cjk, body: [] } })).not.toBe('');
    } finally {
      g.TextEncoder = saved;
    }
  });

  it('does not log anything for a payload within budget', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      serializeProse(PROSE);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('omits absent optional keys instead of writing empty strings or arrays', () => {
    const minimal: ProseV2 = { v: 2, overview: { lede: 'D', body: [] } };
    const raw = serializeProse(minimal);
    expect(raw).not.toContain('semantics');
    expect(raw).not.toContain('guidelines');
    const parsed = parseProse(raw);
    expect(parsed).toEqual(minimal);
    expect(parsed && 'semantics' in parsed).toBe(false);
    expect(parsed && 'guidelines' in parsed).toBe(false);
  });
});

describe('baseline storage', () => {
  const PROJECTION: SpecHashProjection = {
    name: 'Button', figmaKey: 'k', figmaFile: 'F', figmaNode: '1:1',
    description: '',
    anatomyComponentId: '1:2',
    anatomy: [{ id: '1:3', name: 'Label', type: 'TEXT', nested: false }],
    props: [], variants: [], variantInstances: [], states: [],
    tokens: [{ part: 'Label', property: 'fill', conditions: {}, token: 'color.primary' }],
    related: [], gaps: [], layout: [],
  };
  const UNIT: FoundationUnitContent = {
    collectionName: 'Semantic', modeNames: ['Light'], omittedModeNames: [],
    rows: [{ kind: 'variable', name: 'bg/brand', description: '', resolvedType: 'COLOR',
      codeSyntax: {}, glyph: null,
      cells: [{ modeName: 'Light', value: { kind: 'color', hex: '#0055FF', alpha: 1 } }] }],
  };
  const COMPONENT: ComponentDocBaseline = { v: 1, kind: 'component', contentHash: 'abc', projection: PROJECTION };
  const FOUNDATION: FoundationDocBaseline = { v: 1, kind: 'foundation', contentHash: 'fh', projection: UNIT };
  const FOUNDATION_LINK: FoundationDocLink = {
    v: 1, kind: 'foundation',
    scope: { target: 'collection', collectionId: 'c1', collectionName: 'Semantic', modeIds: ['m1'] },
    contentHash: 'fh', selfHash: 's',
    config: { includeDescriptions: true, aiNotes: false, includeContrast: false },
    generatedAt: 1, pluginVersion: '5.0.0',
  };

  it('uses its own plugin data key, so it never crowds the link or the prose', () => {
    expect(DOC_BASELINE_KEY).toBe('specLayerBaseline');
    expect(new Set([DOC_LINK_KEY, DOC_PROSE_KEY, DOC_BASELINE_KEY]).size).toBe(3);
  });

  it('round-trips a component and a foundation baseline', () => {
    expect(parseBaseline(serializeBaseline(COMPONENT))).toEqual(COMPONENT);
    expect(parseBaseline(serializeBaseline(FOUNDATION))).toEqual(FOUNDATION);
  });

  it('returns null on empty, malformed, wrong version, wrong kind, or a non-object projection', () => {
    expect(parseBaseline('')).toBeNull();
    expect(parseBaseline('not json')).toBeNull();
    expect(parseBaseline('[]')).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, v: 2 }))).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, kind: 'prose' }))).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, contentHash: 5 }))).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, projection: [] }))).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, projection: 'x' }))).toBeNull();
    expect(parseBaseline(JSON.stringify({ ...COMPONENT, projection: null }))).toBeNull();
  });

  it('does not validate the projection interior: the diff treats unknown shapes as absent lists', () => {
    const parsed = parseBaseline(JSON.stringify({ ...COMPONENT, projection: { name: 'only' } }));
    expect(parsed?.kind).toBe('component');
  });

  it('drops a baseline over budget whole and logs the size', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const huge: ComponentDocBaseline = {
        ...COMPONENT,
        projection: { ...PROJECTION, name: 'x'.repeat(BASELINE_BUDGET_BYTES + 1) },
      };
      expect(serializeBaseline(huge)).toBe('');
      expect(warn).toHaveBeenCalledTimes(1);
      const [message] = warn.mock.calls[0];
      expect(message).toContain(String(BASELINE_BUDGET_BYTES));
      expect(message).toMatch(/\d+ bytes/);
    } finally {
      warn.mockRestore();
    }
  });

  it('has a 90 kB budget, under Figma\'s 100 kB per-entry cap', () => {
    expect(BASELINE_BUDGET_BYTES).toBe(90 * 1024);
  });

  it('works in a realm with no TextEncoder, which is the Figma main thread', () => {
    const g = globalThis as Record<string, unknown>;
    const saved = g.TextEncoder;
    delete g.TextEncoder;
    try {
      expect(() => serializeBaseline(COMPONENT)).not.toThrow();
      expect(parseBaseline(serializeBaseline(FOUNDATION))).toEqual(FOUNDATION);
    } finally {
      g.TextEncoder = saved;
    }
  });

  it('baselineFor returns the baseline only when kind and hash match the link', () => {
    const componentLink: ComponentDocLink = { ...DATA, contentHash: 'abc' } as ComponentDocLink;
    expect(baselineFor(componentLink, serializeBaseline(COMPONENT))).toEqual(COMPONENT);
    expect(baselineFor(FOUNDATION_LINK, serializeBaseline(FOUNDATION))).toEqual(FOUNDATION);
  });

  it('baselineFor rejects a stale baseline whose hash no longer matches the link', () => {
    const componentLink: ComponentDocLink = { ...DATA, contentHash: 'newer' } as ComponentDocLink;
    expect(baselineFor(componentLink, serializeBaseline(COMPONENT))).toBeNull();
  });

  it('baselineFor rejects a baseline of the other kind even when the hash matches', () => {
    const componentLink: ComponentDocLink = { ...DATA, contentHash: 'fh' } as ComponentDocLink;
    expect(baselineFor(componentLink, serializeBaseline(FOUNDATION))).toBeNull();
    const foundationLink: FoundationDocLink = { ...FOUNDATION_LINK, contentHash: 'abc' };
    expect(baselineFor(foundationLink, serializeBaseline(COMPONENT))).toBeNull();
  });

  it('baselineFor returns null for empty or unparseable data', () => {
    expect(baselineFor(DATA, '')).toBeNull();
    expect(baselineFor(DATA, '{')).toBeNull();
  });

  it('DocBaseline narrows on kind', () => {
    const b: DocBaseline = FOUNDATION;
    if (b.kind === 'foundation') expect(b.projection.modeNames).toEqual(['Light']);
  });
});

const COMPONENT_LINK = {
  v: 1, sourceNodeId: '1:1', contentHash: 'h', selfHash: 's', generatedAt: 1, pluginVersion: '7.0.0', extractorVersion: '4',
  config: { sections: ['definition', 'keyboard'], variantIds: [], aiEnabled: false, anatomyView: 'diagram', measureViews: [], includeHidden: false },
};

describe('unwrittenSections', () => {
  it('round-trips the placeholder sections, dropping unknown ids', () => {
    const raw = { ...COMPONENT_LINK, unwrittenSections: ['definition', 'nope', 'keyboard'] };
    const parsed = parseDocLink(JSON.stringify(raw));
    expect(parsed?.kind !== 'foundation' && parsed?.unwrittenSections).toEqual(['definition', 'keyboard']);
  });
  it('leaves the field absent on an older link, so it reads as unknown', () => {
    const parsed = parseDocLink(JSON.stringify(COMPONENT_LINK));
    expect(parsed && 'unwrittenSections' in parsed).toBe(false);
  });
});

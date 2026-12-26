import { describe, it, expect } from 'vitest';
import {
  buildFoundation, groupOf, groupRowsByFolder, type SerializedFoundation,
  planFoundationUnits, unitContent, SPLIT_THRESHOLD, MAX_MODE_COLUMNS,
  foundationUnitTitle, groupTitle, groupTitles,
  glyphForScopes, packGroups,
  type FoundationSelection,
} from '../src/foundation';

/** Minimal dump with one single-mode collection holding one variable per type. */
function dumpOneOfEach(): SerializedFoundation {
  return {
    fileKey: 'FILE1',
    extractedAt: '2026-07-25T00:00:00.000Z',
    externals: [],
    textStyles: [],
    effectStyles: [],
    collections: [{
      id: 'c1',
      name: 'Primitives',
      defaultModeId: 'm1',
      modes: [{ modeId: 'm1', name: 'Value' }],
      variables: [
        { id: 'v1', name: 'color/blue/500', resolvedType: 'COLOR', description: 'Brand blue.',
          codeSyntax: { WEB: '--blue-500' },
          valuesByMode: { m1: { r: 0.145, g: 0.388, b: 0.921, a: 1 } } },
        { id: 'v2', name: 'space/4', resolvedType: 'FLOAT', description: '',
          codeSyntax: {}, valuesByMode: { m1: 16 } },
        { id: 'v3', name: 'brand/name', resolvedType: 'STRING', description: '',
          codeSyntax: {}, valuesByMode: { m1: 'Acme' } },
        { id: 'v4', name: 'flags/beta', resolvedType: 'BOOLEAN', description: '',
          codeSyntax: {}, valuesByMode: { m1: true } },
        { id: 'v5', name: 'standalone', resolvedType: 'FLOAT', description: '',
          codeSyntax: {}, valuesByMode: { m1: 2 } },
      ],
    }],
  };
}

describe('groupOf', () => {
  it('takes the segment before the first slash', () => {
    expect(groupOf('color/bg/brand')).toBe('color');
  });
  it('returns the root group, an empty string, when there is no slash', () => {
    // Every folderless name shares one group, so a split never makes a
    // document per variable.
    expect(groupOf('standalone')).toBe('');
  });
  it('handles a leading slash without producing an empty group', () => {
    expect(groupOf('/odd')).toBe('/odd');
  });
});

describe('packGroups', () => {
  it('keeps groups whole and in first-appearance order', () => {
    const names = ['a/1', 'b/1', 'a/2', 'c/1', 'c/2', 'c/3'];
    expect(packGroups(names, 3)).toEqual([['a', 'b'], ['c']]);
  });
  it('gives a group larger than the limit a pack of its own', () => {
    expect(packGroups(['a/1', 'b/1', 'b/2', 'b/3', 'c/1'], 2)).toEqual([['a'], ['b'], ['c']]);
  });
  it('packs the root group like any other', () => {
    expect(packGroups(['x', 'y', 'a/1'], 3)).toEqual([['', 'a']]);
  });
});

describe('groupRowsByFolder', () => {
  it('groups by folder in first-appearance order and keeps row order inside a group', () => {
    const rows = [
      { name: 'color/bg/a' }, { name: 'space/1' }, { name: 'color/bg/b' },
      { name: 'color/fg/a' }, { name: 'standalone' },
    ];
    expect(groupRowsByFolder(rows)).toEqual([
      { folder: 'color/bg', rows: [{ name: 'color/bg/a' }, { name: 'color/bg/b' }] },
      { folder: 'space', rows: [{ name: 'space/1' }] },
      { folder: 'color/fg', rows: [{ name: 'color/fg/a' }] },
      // A folderless name groups under '' and the renderer draws no heading.
      { folder: '', rows: [{ name: 'standalone' }] },
    ]);
  });

  it('returns no groups for no rows', () => {
    expect(groupRowsByFolder([])).toEqual([]);
  });
});

describe('buildFoundation — non-alias values', () => {
  it('carries file identity and collection shape through', () => {
    const spec = buildFoundation(dumpOneOfEach());
    expect(spec.fileKey).toBe('FILE1');
    expect(spec.extractedAt).toBe('2026-07-25T00:00:00.000Z');
    expect(spec.collections).toHaveLength(1);
    expect(spec.collections[0].name).toBe('Primitives');
    expect(spec.collections[0].modes).toEqual([{ modeId: 'm1', name: 'Value' }]);
    expect(spec.collections[0].defaultModeId).toBe('m1');
  });

  it('converts a color to hex plus alpha', () => {
    const spec = buildFoundation(dumpOneOfEach());
    const v = spec.collections[0].variables[0];
    expect(v.name).toBe('color/blue/500');
    expect(v.group).toBe('color');
    expect(v.description).toBe('Brand blue.');
    expect(v.codeSyntax).toEqual({ WEB: '--blue-500' });
    expect(v.valuesByMode.m1).toEqual({ kind: 'color', hex: '#2563eb', alpha: 1 });
  });

  it('retains stable variable identity and scopes outside the render projection', () => {
    const dump = dumpOneOfEach();
    dump.fileName = 'Company DS';
    dump.unavailableSources = ['Library:1'];
    dump.collections[0].variables[0].scopes = ['FRAME_FILL', 'SHAPE_FILL'];
    const spec = buildFoundation(dump);
    const variable = spec.collections[0].variables[0];
    expect(spec.fileName).toBe('Company DS');
    expect(spec.unavailableSources).toEqual(['Library:1']);
    expect(variable.provenance.id).toBe('v1');
    expect(variable.provenance.scopes).toEqual(['FRAME_FILL', 'SHAPE_FILL']);
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives',
      modeIds: ['m1'],
    });
    expect(JSON.stringify(content)).not.toContain('FRAME_FILL');
    expect(JSON.stringify(content)).not.toContain('"v1"');
  });

  it('keeps lossy source color channels, omits redundant ones, and rejects invalid channels', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].variables[0].valuesByMode.m1 = {
      r: 0.5, g: 0.1, b: 0, a: 0.125,
    };
    const lossy = buildFoundation(dump).collections[0].variables[0];
    expect(lossy.provenance.valuesByMode.m1).toEqual({
      kind: 'color', hex: '#801a00', alpha: 0.125, channels: [0.5, 0.1, 0],
    });
    expect(lossy.valuesByMode.m1).toEqual({ kind: 'color', hex: '#801a00', alpha: 0.125 });

    dump.collections[0].variables[0].valuesByMode.m1 = { r: 1, g: 0, b: 0, a: 1 };
    const exact = buildFoundation(dump).collections[0].variables[0];
    expect(exact.provenance.valuesByMode.m1).toEqual({
      kind: 'color', hex: '#ff0000', alpha: 1,
    });

    dump.collections[0].variables[0].valuesByMode.m1 = { r: 1.2, g: 0, b: 0, a: 1 };
    const invalid = buildFoundation(dump).collections[0].variables[0];
    expect(invalid.provenance.valuesByMode.m1)
      .toEqual({ kind: 'unresolved', reason: 'invalid_source_value' });
    expect(invalid.valuesByMode.m1).toEqual({ kind: 'unresolved', reason: 'missing' });
  });

  it('keeps duplicate display-name modes distinct by stable mode id', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].modes = [
      { modeId: 'm1', name: 'Value' }, { modeId: 'm2', name: 'Value' },
    ];
    dump.collections[0].variables[1].valuesByMode = { m1: 8, m2: 16 };
    const variable = buildFoundation(dump).collections[0].variables[1];
    expect(variable.provenance.valuesByMode).toEqual({
      m1: { kind: 'number', value: 8 },
      m2: { kind: 'number', value: 16 },
    });
  });

  it('retains stale raw mode ids as source issues without rendering them', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].variables[0].valuesByMode.m9 = { r: 1, g: 0, b: 0, a: 1 };
    const spec = buildFoundation(dump);
    const variable = spec.collections[0].variables[0];
    expect(variable.provenance.staleModeIds).toEqual(['m9']);
    expect(spec.sourceIssues).toEqual([{
      kind: 'stale_mode_value', collectionId: 'c1', tokenId: 'v1',
      modeId: 'm9', declaredModeIds: ['m1'],
    }]);
    expect('m9' in variable.valuesByMode).toBe(false);
    expect('m9' in variable.provenance.valuesByMode).toBe(false);
  });

  it('preserves fractional alpha', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].variables[0].valuesByMode.m1 = { r: 0, g: 0, b: 0, a: 0.5 };
    const spec = buildFoundation(dump);
    expect(spec.collections[0].variables[0].valuesByMode.m1)
      .toEqual({ kind: 'color', hex: '#000000', alpha: 0.5 });
  });

  it('converts number, string, and boolean values', () => {
    const spec = buildFoundation(dumpOneOfEach());
    const [, num, str, bool] = spec.collections[0].variables;
    expect(num.valuesByMode.m1).toEqual({ kind: 'number', value: 16 });
    expect(str.valuesByMode.m1).toEqual({ kind: 'string', value: 'Acme' });
    expect(bool.valuesByMode.m1).toEqual({ kind: 'boolean', value: true });
  });

  it('puts a name with no slash in the root group', () => {
    const spec = buildFoundation(dumpOneOfEach());
    expect(spec.collections[0].variables[4].group).toBe('');
  });

  it('marks a mode with no value as missing rather than dropping the row', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].modes.push({ modeId: 'm2', name: 'Other' });
    const spec = buildFoundation(dump);
    expect(spec.collections[0].variables[1].valuesByMode.m2)
      .toEqual({ kind: 'unresolved', reason: 'missing' });
  });

  it('builds text styles with group and full metrics', () => {
    const dump = dumpOneOfEach();
    dump.textStyles = [{
      name: 'Heading/XL', description: 'Page titles.',
      fontFamily: 'Inter', fontStyle: 'Bold', fontSize: 32,
      lineHeight: { unit: 'PIXELS', value: 40 },
      letterSpacing: { unit: 'PERCENT', value: -2 },
      paragraphSpacing: 0, paragraphIndent: 0,
      textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: { fontSize: 'type/size/xl' },
    }];
    const spec = buildFoundation(dump);
    expect(spec.textStyles).toHaveLength(1);
    expect(spec.textStyles[0].group).toBe('Heading');
    expect(spec.textStyles[0].fontSize).toBe(32);
    expect(spec.textStyles[0].lineHeight).toEqual({ unit: 'PIXELS', value: 40 });
    expect(spec.textStyles[0].boundVariables).toEqual({ fontSize: 'type/size/xl' });
  });
});

/** Two collections: Primitives (single mode) and Semantic (Light/Dark) aliasing it. */
function dumpWithAliases(): SerializedFoundation {
  return {
    fileKey: 'FILE1',
    extractedAt: '2026-07-25T00:00:00.000Z',
    externals: [],
    textStyles: [],
    effectStyles: [],
    collections: [
      {
        id: 'c1', name: 'Primitives', defaultModeId: 'p1',
        modes: [{ modeId: 'p1', name: 'Value' }],
        variables: [
          { id: 'blue', name: 'color/blue/500', resolvedType: 'COLOR', description: '',
            codeSyntax: {}, valuesByMode: { p1: { r: 0, g: 0, b: 1, a: 1 } } },
          { id: 'navy', name: 'color/navy/900', resolvedType: 'COLOR', description: '',
            codeSyntax: {}, valuesByMode: { p1: { r: 0, g: 0, b: 0.2, a: 1 } } },
        ],
      },
      {
        id: 'c2', name: 'Semantic', defaultModeId: 's1',
        modes: [{ modeId: 's1', name: 'Light' }, { modeId: 's2', name: 'Dark' }],
        variables: [
          { id: 'bg', name: 'bg/brand', resolvedType: 'COLOR', description: '',
            codeSyntax: {}, valuesByMode: {
              s1: { type: 'VARIABLE_ALIAS', id: 'blue' },
              s2: { type: 'VARIABLE_ALIAS', id: 'navy' },
            } },
        ],
      },
    ],
  };
}

describe('buildFoundation — alias resolution', () => {
  it('resolves an alias to its target name, collection, and value', () => {
    const spec = buildFoundation(dumpWithAliases());
    const bg = spec.collections[1].variables[0];
    expect(bg.valuesByMode.s1).toEqual({
      kind: 'alias', targetName: 'color/blue/500', targetCollection: 'Primitives',
      external: false, resolved: { kind: 'color', hex: '#0000ff', alpha: 1 },
    });
  });

  it('follows a different target per mode', () => {
    const spec = buildFoundation(dumpWithAliases());
    const bg = spec.collections[1].variables[0];
    expect(bg.valuesByMode.s2).toMatchObject({ targetName: 'color/navy/900' });
    expect(bg.valuesByMode.s2).toMatchObject({ resolved: { kind: 'color', hex: '#000033', alpha: 1 } });
    expect(bg.valuesByMode.s2).not.toEqual(bg.valuesByMode.s1);
  });

  it('prefers the target mode whose name matches the source mode name', () => {
    const dump = dumpWithAliases();
    // Give Primitives its own Light/Dark so name matching has something to do.
    dump.collections[0].modes = [{ modeId: 'p1', name: 'Light' }, { modeId: 'p2', name: 'Dark' }];
    dump.collections[0].variables[0].valuesByMode = {
      p1: { r: 0, g: 0, b: 1, a: 1 },
      p2: { r: 1, g: 1, b: 1, a: 1 },
    };
    dump.collections[1].variables[0].valuesByMode.s2 = { type: 'VARIABLE_ALIAS', id: 'blue' };
    const spec = buildFoundation(dump);
    const bg = spec.collections[1].variables[0];
    // Light → Light (#0000ff), Dark → Dark (#ffffff)
    expect(bg.valuesByMode.s1).toMatchObject({ resolved: { kind: 'color', hex: '#0000ff', alpha: 1 } });
    expect(bg.valuesByMode.s2).toMatchObject({ resolved: { kind: 'color', hex: '#ffffff', alpha: 1 } });
    expect(bg.provenance.valuesByMode.s2).toMatchObject({
      chain: [{ tokenId: 'blue', modeId: 'p2' }],
      resolved: { kind: 'color', hex: '#ffffff', alpha: 1 },
    });
  });

  it('falls back to the target default mode when no name matches', () => {
    const spec = buildFoundation(dumpWithAliases());
    // Primitives has only "Value"; Semantic modes are Light/Dark. Default used.
    expect(spec.collections[1].variables[0].valuesByMode.s1)
      .toMatchObject({ resolved: { kind: 'color', hex: '#0000ff', alpha: 1 } });
    expect(spec.collections[1].variables[0].provenance.valuesByMode.s1)
      .toMatchObject({ chain: [{ tokenId: 'blue', modeId: 'p1' }] });
  });

  it('preserves the source mode id at every same-collection hop', () => {
    const dump = dumpWithAliases();
    dump.collections[0].modes = [
      { modeId: 'p1', name: 'Light' }, { modeId: 'p2', name: 'Dark' },
    ];
    dump.collections[0].variables = [
      { id: 'a', name: 'a', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'b' }, p2: { type: 'VARIABLE_ALIAS', id: 'b' } } },
      { id: 'b', name: 'b', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'c' }, p2: { type: 'VARIABLE_ALIAS', id: 'c' } } },
      { id: 'c', name: 'c', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { r: 1, g: 1, b: 1, a: 1 }, p2: { r: 0, g: 0, b: 0, a: 1 } } },
    ];
    const value = buildFoundation(dump).collections[0].variables[0]
      .provenance.valuesByMode.p2;
    expect(value).toMatchObject({
      chain: [{ tokenId: 'b', modeId: 'p2' }, { tokenId: 'c', modeId: 'p2' }],
      resolved: { kind: 'color', hex: '#000000', alpha: 1 },
    });
  });

  it('does not pick the first of duplicate exact-name target modes', () => {
    const dump = dumpWithAliases();
    dump.collections[0].modes = [
      { modeId: 'p1', name: 'Light' }, { modeId: 'p2', name: 'Light' },
    ];
    dump.collections[0].variables[0].valuesByMode = {
      p1: { r: 1, g: 0, b: 0, a: 1 }, p2: { r: 0, g: 1, b: 0, a: 1 },
    };
    const value = buildFoundation(dump).collections[1].variables[0]
      .provenance.valuesByMode.s1;
    expect(value).toMatchObject({
      resolved: { kind: 'unresolved', reason: 'target_mode_unresolvable' },
      chain: [],
    });
  });

  it('follows a chain of three hops', () => {
    const dump = dumpWithAliases();
    dump.collections[0].variables.push(
      { id: 'mid', name: 'color/mid', resolvedType: 'COLOR', description: '',
        codeSyntax: {}, valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'blue' } } },
    );
    dump.collections[1].variables[0].valuesByMode.s1 = { type: 'VARIABLE_ALIAS', id: 'mid' };
    const spec = buildFoundation(dump);
    expect(spec.collections[1].variables[0].valuesByMode.s1).toEqual({
      kind: 'alias', targetName: 'color/mid', targetCollection: 'Primitives',
      external: false, resolved: { kind: 'color', hex: '#0000ff', alpha: 1 },
    });
    expect(spec.collections[1].variables[0].provenance.valuesByMode.s1)
      .toMatchObject({
        chain: [{ tokenId: 'mid', modeId: 'p1' }, { tokenId: 'blue', modeId: 'p1' }],
        resolved: { kind: 'color', hex: '#0000ff', alpha: 1 },
      });
  });

  it('reports a cycle instead of looping forever', () => {
    const dump = dumpWithAliases();
    dump.collections[0].variables[0].valuesByMode.p1 = { type: 'VARIABLE_ALIAS', id: 'navy' };
    dump.collections[0].variables[1].valuesByMode.p1 = { type: 'VARIABLE_ALIAS', id: 'blue' };
    const spec = buildFoundation(dump);
    expect(spec.collections[0].variables[0].valuesByMode.p1)
      .toMatchObject({ kind: 'alias', resolved: { kind: 'unresolved', reason: 'cycle' } });
    expect(spec.collections[0].variables[0].provenance.valuesByMode.p1)
      .toMatchObject({
        resolved: { kind: 'unresolved', reason: 'cycle' },
        chain: [{ tokenId: 'navy', modeId: 'p1' }, { tokenId: 'blue', modeId: 'p1' }],
      });
  });

  it('reports configured depth overflow without imposing the old four-hop ceiling', () => {
    const dump = dumpWithAliases();
    // a → b → c → d → e → value: five hops, over MAX_ALIAS_DEPTH of 4.
    dump.collections[0].variables = [
      { id: 'a', name: 'a', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'b' } } },
      { id: 'b', name: 'b', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'c' } } },
      { id: 'c', name: 'c', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'd' } } },
      { id: 'd', name: 'd', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'e' } } },
      { id: 'e', name: 'e', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { r: 1, g: 0, b: 0, a: 1 } } },
    ];
    dump.collections[1].variables[0].valuesByMode.s1 = { type: 'VARIABLE_ALIAS', id: 'a' };
    const spec = buildFoundation(dump, { maxAliasDepth: 4 });
    const value = spec.collections[1].variables[0].valuesByMode.s1;
    expect(value).toMatchObject({ kind: 'alias', targetName: 'a' });
    expect(JSON.stringify(value)).toContain('"reason":"depth"');
  });

  it('resolves a chain of exactly four hops', () => {
    const dump = dumpWithAliases();
    // a → b → c → d → value: four hops, at MAX_ALIAS_DEPTH of 4, must not error.
    dump.collections[0].variables = [
      { id: 'a', name: 'a', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'b' } } },
      { id: 'b', name: 'b', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'c' } } },
      { id: 'c', name: 'c', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { type: 'VARIABLE_ALIAS', id: 'd' } } },
      { id: 'd', name: 'd', resolvedType: 'COLOR', description: '', codeSyntax: {},
        valuesByMode: { p1: { r: 1, g: 0, b: 0, a: 1 } } },
    ];
    dump.collections[1].variables[0].valuesByMode.s1 = { type: 'VARIABLE_ALIAS', id: 'a' };
    const spec = buildFoundation(dump);
    const value = spec.collections[1].variables[0].valuesByMode.s1;
    expect(value).toEqual({
      kind: 'alias', targetName: 'a', targetCollection: 'Primitives',
      external: false, resolved: { kind: 'color', hex: '#ff0000', alpha: 1 },
    });
    expect(JSON.stringify(value)).not.toContain('"reason":"depth"');
  });

  it('marks a library target as external with a real name and no value', () => {
    const dump = dumpWithAliases();
    dump.externals = [{
      id: 'lib1', name: 'core/blue/500', collectionId: 'remote-c1',
      collectionName: 'Core Library', remote: true, external: true,
    }];
    dump.collections[1].variables[0].valuesByMode.s1 = { type: 'VARIABLE_ALIAS', id: 'lib1' };
    const spec = buildFoundation(dump);
    expect(spec.collections[1].variables[0].valuesByMode.s1).toEqual({
      kind: 'alias', targetName: 'core/blue/500', targetCollection: 'Core Library',
      external: true, resolved: null,
    });
  });

  it('reports a dangling target as missing', () => {
    const dump = dumpWithAliases();
    dump.collections[1].variables[0].valuesByMode.s1 = { type: 'VARIABLE_ALIAS', id: 'ghost' };
    const spec = buildFoundation(dump);
    expect(spec.collections[1].variables[0].valuesByMode.s1)
      .toEqual({ kind: 'unresolved', reason: 'missing' });
    expect(spec.collections[1].variables[0].provenance.valuesByMode.s1)
      .toMatchObject({ resolved: { kind: 'unresolved', reason: 'missing' } });
  });

  it('distinguishes missing target values, invalid defaults, and type mismatches', () => {
    const missingValue = dumpWithAliases();
    delete missingValue.collections[0].variables[0].valuesByMode.p1;
    expect(buildFoundation(missingValue).collections[1].variables[0]
      .provenance.valuesByMode.s1).toMatchObject({
      resolved: { kind: 'unresolved', reason: 'target_mode_value_missing' },
    });

    const invalidDefault = dumpWithAliases();
    invalidDefault.collections[0].defaultModeId = 'gone';
    expect(buildFoundation(invalidDefault).collections[1].variables[0]
      .provenance.valuesByMode.s1).toMatchObject({
      resolved: { kind: 'unresolved', reason: 'target_mode_unresolvable' },
    });

    const mismatch = dumpWithAliases();
    mismatch.collections[0].variables[0].resolvedType = 'FLOAT';
    expect(buildFoundation(mismatch).collections[1].variables[0]
      .provenance.valuesByMode.s1).toMatchObject({
      resolved: { kind: 'unresolved', reason: 'type_mismatch' },
    });
  });

  it('keeps an external alias outside the graph even when its path matches locally', () => {
    const dump = dumpWithAliases();
    dump.externals = [{
      id: 'lib-blue', name: 'color/blue/500', collectionId: 'remote-c1',
      collectionName: 'Core', remote: true, external: true,
    }];
    dump.collections[1].variables[0].valuesByMode.s1 = {
      type: 'VARIABLE_ALIAS', id: 'lib-blue',
    };
    const value = buildFoundation(dump).collections[1].variables[0]
      .provenance.valuesByMode.s1;
    expect(value).toMatchObject({
      kind: 'alias', targetId: 'lib-blue', external: true, resolved: null, chain: [],
    });
  });

  it('resolves 5,000 hops iteratively and reads each token/mode only a constant number of times', () => {
    const hopCount = 5_000;
    let reads = 0;
    const variables = Array.from({ length: hopCount + 1 }, (_, index) => {
      const values = index === hopCount
        ? { m1: { r: 1, g: 0, b: 0, a: 1 } }
        : { m1: { type: 'VARIABLE_ALIAS' as const, id: `v${index + 1}` } };
      return {
        id: `v${index}`, name: `v${index}`, resolvedType: 'COLOR' as const,
        description: '', codeSyntax: {},
        valuesByMode: new Proxy(values, {
          get(target, property, receiver) {
            if (property === 'm1') reads += 1;
            return Reflect.get(target, property, receiver);
          },
        }),
      };
    });
    const dump: SerializedFoundation = {
      fileKey: 'F', extractedAt: 'T', externals: [], textStyles: [], effectStyles: [],
      collections: [{
        id: 'c1', name: 'Long', defaultModeId: 'm1',
        modes: [{ modeId: 'm1', name: 'Value' }], variables,
      }],
    };
    const first = buildFoundation(dump).collections[0].variables[0]
      .provenance.valuesByMode.m1;
    expect(first).toMatchObject({
      resolved: { kind: 'color', hex: '#ff0000', alpha: 1 },
    });
    if (first.kind !== 'alias') throw new Error('expected alias');
    expect(first.chain).toHaveLength(hopCount);
    expect(reads).toBeLessThanOrEqual((hopCount + 1) * 3);
  });
});

/** A collection with `count` COLOR variables spread over the given groups. */
function bigDump(count: number, groups: string[]): SerializedFoundation {
  const variables = Array.from({ length: count }, (_, i) => ({
    id: `v${i}`,
    name: `${groups[i % groups.length]}/item${i}`,
    resolvedType: 'COLOR' as const,
    description: '',
    codeSyntax: {},
    valuesByMode: { m1: { r: 0, g: 0, b: 0, a: 1 } },
  }));
  return {
    fileKey: 'FILE1', extractedAt: '2026-07-25T00:00:00.000Z', externals: [], textStyles: [], effectStyles: [],
    collections: [{
      id: 'c1', name: 'Primitives', defaultModeId: 'm1',
      modes: [{ modeId: 'm1', name: 'Value' }],
      variables,
    }],
  };
}

const allOf = (dump: SerializedFoundation): FoundationSelection => ({
  collections: dump.collections.map((c) => ({
    collectionId: c.id, modeIds: c.modes.map((m) => m.modeId),
  })),
  textStyles: dump.textStyles.length > 0,
  effectStyles: dump.effectStyles.length > 0,
});

describe('planFoundationUnits', () => {
  it('produces one unit for a collection at the threshold', () => {
    const dump = bigDump(SPLIT_THRESHOLD, ['color']);
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    expect(units).toHaveLength(1);
    expect(units[0].title).toBe('Primitives');
    expect(units[0].rowCount).toBe(SPLIT_THRESHOLD);
    expect(units[0].scope).toEqual({
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m1'],
    });
  });

  it('splits by top-level group past the threshold', () => {
    const dump = bigDump(SPLIT_THRESHOLD + 1, ['color', 'space']);
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    expect(units).toHaveLength(2);
    expect(units.map((u) => u.title)).toEqual(['Primitives · color', 'Primitives · space']);
    expect(units.reduce((n, u) => n + u.rowCount, 0)).toBe(SPLIT_THRESHOLD + 1);
    // 76 + 75 rows: no two groups fit in one pack, so each gets its own.
    expect(units[0].scope).toMatchObject({ groups: ['color'] });
  });

  it('leaves a single-group oversized collection as one tall unit', () => {
    const dump = bigDump(SPLIT_THRESHOLD + 50, ['color']);
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    expect(units).toHaveLength(1);
    expect(units[0].rowCount).toBe(SPLIT_THRESHOLD + 50);
    expect(units[0].title).toBe('Primitives');
    expect(units[0].scope).not.toHaveProperty('group');
  });

  it('packs whole groups, in order, into units of at most the threshold', () => {
    // Ant Design's `components` collection: 645 rows in 57 small groups once
    // made 57 docs. Twenty groups of ten rows pack into two units.
    const groups = Array.from({ length: 20 }, (_, i) => `g${i}`);
    const dump = bigDump(200, groups);
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    expect(units.map((u) => u.rowCount)).toEqual([150, 50]);
    expect(units.map((u) => u.title)).toEqual(['Primitives · g0 to g14', 'Primitives · g15 to g19']);
    expect(units[0].scope).toMatchObject({ groups: groups.slice(0, 15) });
    expect(units[0].scope).not.toHaveProperty('group');

    const second = unitContent(spec, units[1].scope)!;
    expect(second.groups).toEqual(groups.slice(15));
    expect(second.part).toEqual({ index: 1, total: 2 });
    expect(second.rows).toHaveLength(50);
    expect(foundationUnitTitle(units[1].scope, second)).toBe('Primitives · g15 to g19');
  });

  it('still reads a single-group scope from a doc made before packing', () => {
    const dump = bigDump(200, Array.from({ length: 20 }, (_, i) => `g${i}`));
    const spec = buildFoundation(dump);
    const legacy = unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', group: 'g3', modeIds: ['m1'],
    })!;
    expect(legacy.group).toBe('g3');
    expect(legacy).not.toHaveProperty('groups');
    expect(legacy.rows).toHaveLength(10);
    expect(legacy.part).toEqual({ index: 3, total: 20 });
  });

  it('numbers an old per-group document as the split that made it did, slashless names included', () => {
    // That split gave every slashless name a document, so its footer counted
    // them. Counting them as today's one root group changes the drawn "Part 2
    // of 24" and its hash, and every such document falsely asks for an update.
    const dump = dumpOneOfEach();
    dump.collections[0].variables = Array.from({ length: 200 }, (_, i) => ({
      id: `v${i}`, name: i % 10 === 0 ? `flat${i}` : `g${i % 4}/n${i}`, resolvedType: 'FLOAT' as const, description: '',
      codeSyntax: {}, valuesByMode: { m1: i },
    }));
    const content = unitContent(buildFoundation(dump), {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', group: 'g1', modeIds: ['m1'],
    });
    expect(content!.part).toEqual({ index: 1, total: 24 });
  });

  it('drops the part note when the live packing no longer matches the stored groups', () => {
    const groups = Array.from({ length: 20 }, (_, i) => `g${i}`);
    const dump = bigDump(200, groups);
    const spec = buildFoundation(dump);
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives',
      groups: groups.slice(0, 10), modeIds: ['m1'],
    })!;
    expect(content.rows).toHaveLength(100);
    expect(content).not.toHaveProperty('part');
  });

  it('returns null when none of a pack\'s groups is left', () => {
    const spec = buildFoundation(bigDump(200, ['a', 'b']));
    expect(unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', groups: ['x', 'y'], modeIds: ['m1'],
    })).toBeNull();
  });

  it('keeps an oversized collection of folderless variables as one unit', () => {
    // Ant Design's `static` collection: 179 flat names once made 179 one-row docs.
    const dump = bigDump(SPLIT_THRESHOLD + 29, ['color']);
    dump.collections[0].variables.forEach((v, i) => { v.name = `token${i}`; });
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    expect(units).toHaveLength(1);
    expect(units[0].title).toBe('Primitives');
    expect(units[0].rowCount).toBe(SPLIT_THRESHOLD + 29);
    expect(units[0].scope).not.toHaveProperty('group');
  });

  it('packs folderless variables as one group beside the folder groups', () => {
    const dump = bigDump(SPLIT_THRESHOLD + 4, ['color', 'space']);
    // Four folderless names at the front: the root group appears first.
    dump.collections[0].variables.slice(0, 4).forEach((v, i) => { v.name = `flat${i}`; });
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    // The root group (4) and color (75) share a pack; space (75) would overflow it.
    expect(units.map((u) => u.title)).toEqual(['Primitives · color', 'Primitives · space']);
    expect(units[0].scope).toMatchObject({ groups: ['', 'color'] });
    expect(units[0].rowCount).toBe(79);
    expect(units.reduce((n, u) => n + u.rowCount, 0)).toBe(SPLIT_THRESHOLD + 4);

    const first = unitContent(spec, units[0].scope)!;
    expect(first.groups).toEqual(['', 'color']);
    expect(first.part).toEqual({ index: 0, total: 2 });
    expect(first.rows.slice(0, 4).map((r) => r.name)).toEqual(['flat0', 'flat1', 'flat2', 'flat3']);
  });

  it('keeps an oversized set of folderless text styles as one unit', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = Array.from({ length: SPLIT_THRESHOLD + 10 }, (_, i) => ({
      name: `style${i}`, description: '', fontFamily: 'Inter', fontStyle: 'Regular',
      fontSize: 16, lineHeight: { unit: 'PIXELS' as const, value: 24 },
      letterSpacing: { unit: 'PERCENT' as const, value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }));
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    const textUnits = units.filter((u) => u.scope.target === 'textStyles');
    expect(textUnits).toHaveLength(1);
    expect(textUnits[0].scope).toEqual({ target: 'textStyles' });
  });

  it('leaves a single-group oversized text-styles set as one tall unit', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = Array.from({ length: SPLIT_THRESHOLD + 10 }, (_, i) => ({
      name: `Body/item${i}`, description: '', fontFamily: 'Inter', fontStyle: 'Regular',
      fontSize: 16, lineHeight: { unit: 'PIXELS' as const, value: 24 },
      letterSpacing: { unit: 'PERCENT' as const, value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }));
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    const textUnits = units.filter((u) => u.scope.target === 'textStyles');
    expect(textUnits).toHaveLength(1);
    expect(textUnits[0].title).toBe('Text styles');
    expect(textUnits[0].scope).toEqual({ target: 'textStyles' });
  });

  it('orders split groups by first appearance, stably', () => {
    const dump = bigDump(SPLIT_THRESHOLD + 3, ['radius', 'color', 'space']);
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    // 51 rows each: radius and color fill the first pack, space starts the next.
    expect(units.map((u) => u.title))
      .toEqual(['Primitives · radius to color', 'Primitives · space']);
  });

  it('omits unselected collections', () => {
    const dump = bigDump(3, ['color']);
    const units = planFoundationUnits(buildFoundation(dump), { collections: [], textStyles: false, effectStyles: false });
    expect(units).toEqual([]);
  });

  it('caps mode columns and reports the omitted mode names', () => {
    const dump = bigDump(3, ['color']);
    dump.collections[0].modes = ['A', 'B', 'C', 'D', 'E', 'F']
      .map((name, i) => ({ modeId: `m${i}`, name }));
    dump.collections[0].defaultModeId = 'm0';
    for (const v of dump.collections[0].variables) {
      v.valuesByMode = Object.fromEntries(
        dump.collections[0].modes.map((m) => [m.modeId, { r: 0, g: 0, b: 0, a: 1 }]),
      );
    }
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    expect(units[0].scope).toMatchObject({ modeIds: ['m0', 'm1', 'm2', 'm3'] });
    expect(units[0].omittedModeNames).toEqual(['E', 'F']);
    expect(units[0].scope.target === 'collection' && units[0].scope.modeIds.length)
      .toBe(MAX_MODE_COLUMNS);
  });

  it('honors an explicit mode selection over collection order', () => {
    const dump = bigDump(3, ['color']);
    dump.collections[0].modes = ['A', 'B', 'C'].map((name, i) => ({ modeId: `m${i}`, name }));
    dump.collections[0].defaultModeId = 'm0';
    const units = planFoundationUnits(buildFoundation(dump), {
      collections: [{ collectionId: 'c1', modeIds: ['m2'] }], textStyles: false, effectStyles: false,
    });
    expect(units[0].scope).toMatchObject({ modeIds: ['m2'] });
    expect(units[0].omittedModeNames).toEqual(['A', 'B']);
  });

  it('adds a text styles unit when selected', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = [{
      name: 'Body/M', description: '', fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'PIXELS', value: 24 }, letterSpacing: { unit: 'PERCENT', value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }];
    const units = planFoundationUnits(buildFoundation(dump), allOf(dump));
    expect(units.map((u) => u.title)).toEqual(['Primitives', 'Text styles']);
    expect(units[1].scope).toEqual({ target: 'textStyles' });
  });
});

describe('unitContent', () => {
  it('builds variable rows with one cell per included mode, keyed by mode name', () => {
    const dump = dumpWithAliases();
    const spec = buildFoundation(dump);
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c2', collectionName: 'Semantic', modeIds: ['s1', 's2'],
    });
    expect(content).not.toBeNull();
    expect(content!.modeNames).toEqual(['Light', 'Dark']);
    expect(content!.rows).toHaveLength(1);
    const row = content!.rows[0];
    expect(row.kind).toBe('variable');
    expect(row.kind === 'variable' && row.name).toBe('bg/brand');
    expect(row.kind === 'variable' && row.cells.map((c) => c.modeName)).toEqual(['Light', 'Dark']);
  });

  it('filters rows to the scope group', () => {
    const dump = bigDump(SPLIT_THRESHOLD + 2, ['color', 'space']);
    const spec = buildFoundation(dump);
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives',
      group: 'space', modeIds: ['m1'],
    });
    // Groups alternate by index over SPLIT_THRESHOLD + 2 (152) variables, so
    // 'space' (odd indices) has exactly 76 rows.
    expect(content!.rows).toHaveLength(76);
    expect(content!.rows.every((r) => r.kind === 'variable' && r.name.startsWith('space/'))).toBe(true);
  });

  it('drops mode ids that no longer exist', () => {
    const spec = buildFoundation(dumpWithAliases());
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c2', collectionName: 'Semantic',
      modeIds: ['s1', 'gone'],
    });
    expect(content!.modeNames).toEqual(['Light']);
  });

  it('returns null for a collection that is gone', () => {
    const spec = buildFoundation(dumpWithAliases());
    expect(unitContent(spec, {
      target: 'collection', collectionId: 'nope', collectionName: 'Nope', modeIds: [],
    })).toBeNull();
  });

  it('reports omitted mode names for a collection scope that excludes some modes', () => {
    const dump = bigDump(1, ['color']);
    dump.collections[0].modes = ['A', 'B', 'C'].map((name, i) => ({ modeId: `m${i}`, name }));
    dump.collections[0].defaultModeId = 'm0';
    dump.collections[0].variables[0].valuesByMode = Object.fromEntries(
      dump.collections[0].modes.map((m) => [m.modeId, { r: 0, g: 0, b: 0, a: 1 }]),
    );
    const spec = buildFoundation(dump);
    const content = unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m0'],
    });
    expect(content!.omittedModeNames).toEqual(['B', 'C']);
  });

  it('reports no omitted mode names for a text-styles scope', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = [{
      name: 'Body/M', description: '', fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'PIXELS', value: 24 }, letterSpacing: { unit: 'PERCENT', value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }];
    const content = unitContent(buildFoundation(dump), { target: 'textStyles' });
    expect(content!.omittedModeNames).toEqual([]);
  });

  it('builds text style rows with every metric the specimen list draws, and the bound token names', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = [{
      name: 'Body/M', description: 'Default body.', fontFamily: 'Inter', fontStyle: 'Regular',
      fontSize: 16, lineHeight: { unit: 'PIXELS', value: 24 },
      letterSpacing: { unit: 'PERCENT', value: 0 }, paragraphSpacing: 8, paragraphIndent: 0,
      textCase: 'UPPER', textDecoration: 'NONE',
      boundVariables: { fontSize: 'type/md', paragraphIndent: 'type/indent', fills: 'color/ink' },
    }];
    const spec = buildFoundation(dump);
    const content = unitContent(spec, { target: 'textStyles' });
    expect(content!.modeNames).toEqual([]);
    expect(content!.rows).toEqual([{
      kind: 'textStyle', name: 'Body/M', description: 'Default body.',
      metrics: {
        fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
        lineHeight: { unit: 'PIXELS', value: 24 },
        letterSpacing: { unit: 'PERCENT', value: 0 },
        paragraphSpacing: 8, textCase: 'UPPER', textDecoration: 'NONE',
        // Only metrics the line draws: paragraphIndent and fills are drawn nowhere.
        boundTokens: { fontSize: 'type/md' },
      },
    }]);
  });

  it('returns null for a group-scoped collection unit whose group has vanished', () => {
    // A split collection's color/* variables get renamed to colour/*. The doc
    // scoped to group 'color' now matches nothing. Reporting a valid empty
    // unit would let it read "In sync" while rebuilding to a headed, rowless
    // frame; null is what makes My Library say "Source missing".
    const dump = bigDump(SPLIT_THRESHOLD + 2, ['color', 'space']);
    for (const v of dump.collections[0].variables) {
      v.name = v.name.replace(/^color\//, 'colour/');
    }
    const spec = buildFoundation(dump);
    expect(unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives',
      group: 'color', modeIds: ['m1'],
    })).toBeNull();
    // The surviving group still resolves, so only the vanished doc is affected.
    expect(unitContent(spec, {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives',
      group: 'space', modeIds: ['m1'],
    })).not.toBeNull();
  });

  it('returns null for a group-scoped text-styles unit whose group has vanished', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = [{
      name: 'Body/M', description: '', fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'PIXELS', value: 24 }, letterSpacing: { unit: 'PERCENT', value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }];
    const spec = buildFoundation(dump);
    expect(unitContent(spec, { target: 'textStyles', group: 'Heading' })).toBeNull();
    expect(unitContent(spec, { target: 'textStyles', group: 'Body' })).not.toBeNull();
  });

  it('still builds an empty unit for a collection that genuinely has no variables', () => {
    // No group named, so zero rows is a real, legitimate state (an emptied
    // collection) rather than evidence that the scope's source is gone.
    const dump = bigDump(1, ['color']);
    dump.collections[0].variables = [];
    const content = unitContent(buildFoundation(dump), {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m1'],
    });
    expect(content).not.toBeNull();
    expect(content!.rows).toEqual([]);
    expect(content!.collectionName).toBe('Primitives');
    expect(content!.modeNames).toEqual(['Value']);
    expect(content!.part).toBeUndefined();
  });

  it('reports an unselected text-styles set as an empty unit, not as missing', () => {
    const dump = bigDump(1, ['color']);
    const content = unitContent(buildFoundation(dump), { target: 'textStyles' });
    expect(content).not.toBeNull();
    expect(content!.rows).toEqual([]);
  });
});

describe('unitContent — part numbering', () => {
  /**
   * Two collections that each split: c1 into 3 parts, c2 into 2. 100 rows per
   * group, so no two groups share a pack and each part is one group.
   */
  function twoSplitCollections(): SerializedFoundation {
    const varsFor = (prefix: string, groups: string[]) =>
      Array.from({ length: 100 * groups.length }, (_, i) => ({
        id: `${prefix}${i}`,
        name: `${groups[i % groups.length]}/item${i}`,
        resolvedType: 'COLOR' as const,
        description: '',
        codeSyntax: {},
        valuesByMode: { [`${prefix}m1`]: { r: 0, g: 0, b: 0, a: 1 } },
      }));
    return {
      fileKey: 'FILE1', extractedAt: '2026-07-25T00:00:00.000Z', externals: [], textStyles: [], effectStyles: [],
      collections: [
        { id: 'c1', name: 'Primitives', defaultModeId: 'am1',
          modes: [{ modeId: 'am1', name: 'Value' }],
          variables: varsFor('a', ['color', 'space', 'radius']) },
        { id: 'c2', name: 'Semantic', defaultModeId: 'bm1',
          modes: [{ modeId: 'bm1', name: 'Value' }],
          variables: varsFor('b', ['bg', 'text']) },
      ],
    };
  }

  it('numbers parts per collection, not across the whole batch', () => {
    const dump = twoSplitCollections();
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    // Five frames in one batch: 3 from Primitives, 2 from Semantic. Numbering
    // that counted the batch would read 1..5 of 5.
    expect(units).toHaveLength(5);
    const parts = units.map((u) => unitContent(spec, u.scope)!.part);
    expect(parts).toEqual([
      { index: 0, total: 3 }, { index: 1, total: 3 }, { index: 2, total: 3 },
      { index: 0, total: 2 }, { index: 1, total: 2 },
    ]);
  });

  it('reproduces the same part for a single-doc rebuild with no batch around it', () => {
    // The batch render: five units planned together.
    const batchSpec = buildFoundation(twoSplitCollections());
    const batchUnits = planFoundationUnits(batchSpec, allOf(twoSplitCollections()));
    const rendered = batchUnits.map((u) => unitContent(batchSpec, u.scope)!.part);

    // updateFoundationDoc later re-extracts the file and rebuilds ONE doc from
    // its stored scope, with no batch and no planFoundationUnits call to
    // supply numbering. Every doc must come back with the number it was made
    // with, or Update silently rewrites the footer note.
    const rebuiltSpec = buildFoundation(twoSplitCollections());
    const rebuilt = batchUnits.map((u) => unitContent(rebuiltSpec, u.scope)!.part);
    expect(rebuilt).toEqual(rendered);
    expect(rebuilt[3]).toEqual({ index: 0, total: 2 });
  });

  it('leaves part undefined for an unsplit, whole-collection unit', () => {
    const dump = bigDump(3, ['color', 'space']);
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump));
    expect(units).toHaveLength(1);
    expect(unitContent(spec, units[0].scope)!.part).toBeUndefined();
  });

  it('numbers split text-style parts from the full style list', () => {
    const dump = bigDump(1, ['color']);
    dump.textStyles = Array.from({ length: SPLIT_THRESHOLD + 2 }, (_, i) => ({
      name: `${['Heading', 'Body'][i % 2]}/item${i}`, description: '',
      fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'PIXELS' as const, value: 24 },
      letterSpacing: { unit: 'PERCENT' as const, value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL', textDecoration: 'NONE',
      boundVariables: {},
    }));
    const spec = buildFoundation(dump);
    const units = planFoundationUnits(spec, allOf(dump))
      .filter((u) => u.scope.target === 'textStyles');
    expect(units).toHaveLength(2);
    expect(units.map((u) => unitContent(spec, u.scope)!.part))
      .toEqual([{ index: 0, total: 2 }, { index: 1, total: 2 }]);
  });

  it('renumbers surviving parts when a group is added to the collection', () => {
    // The stale-part-numbers case: a new top-level group shifts every later
    // frame's "of N". Because part now lives in unitContent, this moves the
    // hash and the affected docs offer an Update.
    const before = buildFoundation(twoSplitCollections());
    const withNewGroup = twoSplitCollections();
    withNewGroup.collections[0].variables.push({
      id: 'extra', name: 'shadow/sm', resolvedType: 'COLOR', description: '',
      codeSyntax: {}, valuesByMode: { am1: { r: 0, g: 0, b: 0, a: 1 } },
    });
    const after = buildFoundation(withNewGroup);
    const scope = {
      target: 'collection' as const, collectionId: 'c1', collectionName: 'Primitives',
      group: 'space', modeIds: ['am1'],
    };
    expect(unitContent(before, scope)!.part).toEqual({ index: 1, total: 3 });
    expect(unitContent(after, scope)!.part).toEqual({ index: 1, total: 4 });
  });
});

// ---------------------------------------------------------------------------
// Titles. Three places need a document's title: planFoundationUnits when
// building a batch, the renderer when drawing the header band, and the plugin's
// updateFoundationDoc when rebuilding one doc from its stored scope with no
// batch around it. They used to derive it separately, in three copies of the
// same string format. These tests pin them to one answer.
// ---------------------------------------------------------------------------

/** A text-style dump with `count` styles spread over `groups`. */
function textStyleDump(count: number, groups: string[]): SerializedFoundation {
  return {
    fileKey: 'FILE1', extractedAt: '2026-07-25T00:00:00.000Z', externals: [],
    collections: [], effectStyles: [],
    textStyles: Array.from({ length: count }, (_, i) => ({
      name: `${groups[i % groups.length]}/style${i}`,
      description: '', fontFamily: 'Inter', fontStyle: 'Regular', fontSize: 16,
      lineHeight: { unit: 'AUTO' as const },
      letterSpacing: { unit: 'PERCENT' as const, value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0,
      textCase: 'ORIGINAL', textDecoration: 'NONE', boundVariables: {},
    })),
  };
}

describe('foundationUnitTitle', () => {
  /** Every unit's planned title beside the one derived from its content. */
  function compare(dump: SerializedFoundation): { planned: string; derived: string }[] {
    const spec = buildFoundation(dump);
    return planFoundationUnits(spec, allOf(dump)).map((unit) => ({
      planned: unit.title,
      derived: foundationUnitTitle(unit.scope, unitContent(spec, unit.scope)!),
    }));
  }

  it('names an unsplit collection after the collection', () => {
    const rows = compare(dumpOneOfEach());
    expect(rows.map((r) => r.planned)).toEqual(['Primitives']);
    for (const r of rows) expect(r.derived).toBe(r.planned);
  });

  it('appends the group to every part of a split collection', () => {
    const rows = compare(bigDump(SPLIT_THRESHOLD + 2, ['color', 'space']));
    expect(rows.map((r) => r.planned))
      .toEqual(['Primitives · color', 'Primitives · space']);
    for (const r of rows) expect(r.derived).toBe(r.planned);
  });

  it('names the text-styles document without a collection to borrow from', () => {
    const rows = compare(textStyleDump(3, ['heading']));
    expect(rows.map((r) => r.planned)).toEqual(['Text styles']);
    for (const r of rows) expect(r.derived).toBe(r.planned);
  });

  it('appends the group to every part of split text styles', () => {
    const rows = compare(textStyleDump(SPLIT_THRESHOLD + 2, ['heading', 'body']));
    expect(rows.map((r) => r.planned))
      .toEqual(['Text styles · heading', 'Text styles · body']);
    for (const r of rows) expect(r.derived).toBe(r.planned);
  });

  it('derives from content, so a renamed collection retitles its document', () => {
    // A doc keeps its stored scope across a rename; the scope's collectionName
    // is the stale one, and the title has to follow the file, not the stamp.
    const dump = dumpOneOfEach();
    const spec = buildFoundation(dump);
    const stale = {
      target: 'collection' as const,
      collectionId: 'c1',
      collectionName: 'Old name',
      modeIds: ['m1'],
    };
    expect(foundationUnitTitle(stale, unitContent(spec, stale)!)).toBe('Primitives');
  });

  it('contains no em dash', () => {
    for (const r of compare(bigDump(SPLIT_THRESHOLD + 2, ['color', 'space']))) {
      expect(r.derived).not.toContain('—');
    }
  });
});

describe('groupTitle / groupTitles', () => {
  it('reads the final folder segment, capitalized', () => {
    expect(groupTitle('colors/blue')).toBe('Blue');
    expect(groupTitle('color/surface')).toBe('Surface');
    expect(groupTitle('spacing')).toBe('Spacing');
  });

  it('capitalizes the first character and leaves the rest alone', () => {
    // Only the first character, so a compound name keeps its shape rather than
    // becoming LIGHT-PRESS.
    expect(groupTitle('state/light-press')).toBe('Light-press');
    expect(groupTitle('size/xSmall')).toBe('XSmall');
    // The honest cost of the rule: a deliberately lowercase name does get its
    // first letter raised, so "iOS" reads as "IOS". Judged worth it, since
    // leaving folder names uncapitalized is the far more common case.
    expect(groupTitle('platform/iOS')).toBe('IOS');
  });

  it('is empty for a folderless name', () => {
    expect(groupTitle('')).toBe('');
  });

  it('leaves distinct titles alone', () => {
    expect(groupTitles(['color/surface', 'color/text', 'color/border']))
      .toEqual(['Surface', 'Text', 'Border']);
  });

  it('widens every title when two would collide', () => {
    expect(groupTitles(['color/surface', 'brand/surface']))
      .toEqual(['Color / Surface', 'Brand / Surface']);
  });

  it('keeps widening until the titles are distinct', () => {
    expect(groupTitles(['a/x/surface', 'b/x/surface']))
      .toEqual(['A / X / Surface', 'B / X / Surface']);
  });

  it('stops widening at the longest path rather than looping', () => {
    // Identical folders cannot occur (groupRowsByFolder dedupes), but the
    // function must terminate rather than spin if they ever did.
    expect(groupTitles(['same', 'same'])).toEqual(['Same', 'Same']);
  });

  it('handles one group', () => {
    expect(groupTitles(['colors/blue'])).toEqual(['Blue']);
    expect(groupTitles([])).toEqual([]);
  });
});

describe('effect styles', () => {
  const withEffects = (): SerializedFoundation => ({
    fileKey: 'FILE1', extractedAt: 'T', externals: [], collections: [],
    textStyles: [{
      name: 'Body/M', description: '', fontFamily: 'Inter', fontStyle: 'Regular',
      fontSize: 16, lineHeight: { unit: 'AUTO' }, letterSpacing: { unit: 'PIXELS', value: 0 },
      paragraphSpacing: 0, paragraphIndent: 0, textCase: 'ORIGINAL',
      textDecoration: 'NONE', boundVariables: {},
    }],
    effectStyles: [{
      name: 'Focused/Primary', description: 'Focus ring.',
      effects: [{
        type: 'drop-shadow', visible: true, blendMode: 'NORMAL',
        color: { hex: '#722ed1', alpha: 0.2 }, offset: { x: 0, y: 0 },
        radius: 4, spread: 2,
      }],
    }],
  });

  it('groups an effect style by its top-level path segment', () => {
    const spec = buildFoundation(withEffects());
    expect(spec.effectStyles[0].group).toBe('Focused');
    expect(spec.effectStyles[0].effects[0].type).toBe('drop-shadow');
  });
});

describe('glyphForScopes', () => {
  it('follows the priority table, first match wins', () => {
    expect(glyphForScopes(['GAP'], 'FLOAT')).toBe('bar');
    expect(glyphForScopes(['WIDTH_HEIGHT'], 'FLOAT')).toBe('bar');
    expect(glyphForScopes(['PARAGRAPH_SPACING'], 'FLOAT')).toBe('bar');
    expect(glyphForScopes(['PARAGRAPH_INDENT'], 'FLOAT')).toBe('bar');
    expect(glyphForScopes(['CORNER_RADIUS'], 'FLOAT')).toBe('radius');
    expect(glyphForScopes(['STROKE_FLOAT'], 'FLOAT')).toBe('stroke');
    expect(glyphForScopes(['OPACITY'], 'FLOAT')).toBe('opacity');
    expect(glyphForScopes(['FONT_SIZE'], 'FLOAT')).toBe('fontSize');
    expect(glyphForScopes(['LINE_HEIGHT'], 'FLOAT')).toBe('lineHeight');
    expect(glyphForScopes(['LETTER_SPACING'], 'FLOAT')).toBe('letterSpacing');
    // Priority is the table's row order, not the scope list's order.
    expect(glyphForScopes(['FONT_SIZE', 'CORNER_RADIUS'], 'FLOAT')).toBe('radius');
    expect(glyphForScopes(['OPACITY', 'GAP'], 'FLOAT')).toBe('bar');
  });

  it('draws nothing for ALL_SCOPES, no scopes, unlisted scopes, or a non-number', () => {
    expect(glyphForScopes(['ALL_SCOPES'], 'FLOAT')).toBeNull();
    expect(glyphForScopes([], 'FLOAT')).toBeNull();
    expect(glyphForScopes(['EFFECT_FLOAT'], 'FLOAT')).toBeNull();
    expect(glyphForScopes(['GAP'], 'COLOR')).toBeNull();
    expect(glyphForScopes(['GAP'], 'STRING')).toBeNull();
  });
});

describe('unitContent — reference names and glyphs', () => {
  it('projects only the code syntax Figma defined, and the derived glyph', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].variables[1].scopes = ['GAP'];
    dump.collections[0].variables[1].codeSyntax = { WEB: '--space-4', ANDROID: 'space_4' };
    const content = unitContent(buildFoundation(dump), {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m1'],
    });
    if (!content) throw new Error('expected content');
    const rows = content.rows as Array<Extract<typeof content.rows[number], { kind: 'variable' }>>;
    expect(rows[0]).toMatchObject({ name: 'color/blue/500', codeSyntax: { WEB: '--blue-500' }, glyph: null });
    expect(rows[1]).toMatchObject({ name: 'space/4', codeSyntax: { WEB: '--space-4', ANDROID: 'space_4' }, glyph: 'bar' });
    expect(rows[2]).toMatchObject({ name: 'brand/name', codeSyntax: {}, glyph: null });
  });

  it('does not carry the raw scope list, so an unrelated scope change moves nothing', () => {
    const dump = dumpOneOfEach();
    dump.collections[0].variables[1].scopes = ['GAP'];
    const a = unitContent(buildFoundation(dump), {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m1'],
    });
    dump.collections[0].variables[1].scopes = ['GAP', 'WIDTH_HEIGHT'];
    const b = unitContent(buildFoundation(dump), {
      target: 'collection', collectionId: 'c1', collectionName: 'Primitives', modeIds: ['m1'],
    });
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toContain('scopes');
  });
});

function effectDump(): SerializedFoundation {
  const dump = dumpOneOfEach();
  dump.collections[0].variables.push({
    id: 'v6', name: 'shadow/blur', resolvedType: 'FLOAT', description: '', codeSyntax: {}, valuesByMode: { m1: 12 },
  });
  dump.effectStyles = [
    {
      id: 'e1', name: 'Elevation/Low', description: 'Cards at rest.',
      effects: [{
        type: 'drop-shadow', visible: true, blendMode: 'NORMAL',
        color: { hex: '#0f172a', alpha: 0.16 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0,
        bindings: { radius: { kind: 'variable', id: 'v6' } as never },
      }],
      bindings: [{ property: 'effects[0].blur', tokenId: 'v6' }, { property: 'effects[0].color', tokenId: 'gone' }],
    },
    {
      id: 'e2', name: 'Glass/Frosted', description: '',
      effects: [{ type: 'background-blur', blurType: 'normal', visible: true, radius: 20 }],
    },
  ];
  return dump;
}

describe('effect styles unit', () => {
  it('plans one unit when effect styles are selected and the file has any', () => {
    const spec = buildFoundation(effectDump());
    const units = planFoundationUnits(spec, { collections: [], textStyles: false, effectStyles: true });
    expect(units).toEqual([{
      scope: { target: 'effectStyles' }, title: 'Effect styles', rowCount: 2, omittedModeNames: [],
    }]);
    expect(planFoundationUnits(buildFoundation(dumpOneOfEach()), { collections: [], textStyles: false, effectStyles: true })).toEqual([]);
    expect(planFoundationUnits(spec, { collections: [], textStyles: false, effectStyles: false })).toEqual([]);
  });

  it('projects each style as its layers, stripped of binding ids, plus the bound token names it can resolve', () => {
    const content = unitContent(buildFoundation(effectDump()), { target: 'effectStyles' });
    expect(content!.collectionName).toBe('');
    expect(content!.modeNames).toEqual([]);
    expect(content!.rows).toEqual([
      {
        kind: 'effectStyle', name: 'Elevation/Low', description: 'Cards at rest.',
        layers: [{
          type: 'drop-shadow', visible: true, blendMode: 'NORMAL',
          color: { hex: '#0f172a', alpha: 0.16 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0,
        }],
        // 'gone' resolves to no local variable, so it is omitted rather than guessed.
        boundTokens: { 'effects[0].blur': 'shadow/blur' },
      },
      {
        kind: 'effectStyle', name: 'Glass/Frosted', description: '',
        layers: [{ type: 'background-blur', blurType: 'normal', visible: true, radius: 20 }],
        boundTokens: {},
      },
    ]);
    expect(JSON.stringify(content)).not.toContain('"bindings"');
  });

  it('titles the unit and its split parts like text styles', () => {
    const spec = buildFoundation(effectDump());
    const whole = unitContent(spec, { target: 'effectStyles' })!;
    expect(foundationUnitTitle({ target: 'effectStyles' }, whole)).toBe('Effect styles');
    const part = unitContent(spec, { target: 'effectStyles', group: 'Glass' })!;
    expect(foundationUnitTitle({ target: 'effectStyles', group: 'Glass' }, part)).toBe('Effect styles · Glass');
    expect(part.part).toEqual({ index: 1, total: 2 });
    expect(unitContent(spec, { target: 'effectStyles', group: 'Nope' })).toBeNull();
  });

  it('splits a large effect set by group, like text styles', () => {
    const dump = effectDump();
    dump.effectStyles = Array.from({ length: SPLIT_THRESHOLD + 2 }, (_, i) => ({
      id: `e${i}`, name: `${i % 2 ? 'Shadow' : 'Blur'}/S${i}`, description: '', effects: [],
    }));
    const units = planFoundationUnits(buildFoundation(dump), { collections: [], textStyles: false, effectStyles: true });
    expect(units.map((u) => u.title)).toEqual(['Effect styles · Blur', 'Effect styles · Shadow']);
  });
});

describe('motion variables', () => {
  function motionDump(): SerializedFoundation {
    return {
      fileKey: 'FILE1', extractedAt: '2026-10-03T00:00:00.000Z', externals: [], textStyles: [], effectStyles: [],
      collections: [{
        id: 'c1', name: 'Motion', defaultModeId: 'm1', modes: [{ modeId: 'm1', name: 'Value' }],
        variables: [
          { id: 'fast', name: 'motion/duration/fast', resolvedType: 'TIMING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: 0.30000001192092896 } },
          { id: 'alias', name: 'motion/duration/button', resolvedType: 'TIMING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: { type: 'VARIABLE_ALIAS', id: 'fast' } } },
          { id: 'mismatch', name: 'motion/duration/wrong', resolvedType: 'TIMING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: { type: 'VARIABLE_ALIAS', id: 'space' } } },
          { id: 'space', name: 'space/4', resolvedType: 'FLOAT', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: 16 } },
          { id: 'standard', name: 'motion/ease/standard', resolvedType: 'EASING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: { type: 'EASE_OUT' } } },
          { id: 'custom', name: 'motion/ease/custom', resolvedType: 'EASING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: { type: 'CUSTOM_CUBIC_BEZIER', easingFunctionCubicBezier: { x1: 0.2, y1: 0, x2: 0, y2: 1 } } } },
          { id: 'unknown', name: 'motion/ease/unknown', resolvedType: 'EASING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: { type: 'WOBBLE' } } },
          { id: 'bad-timing', name: 'motion/duration/bad', resolvedType: 'TIMING', description: '', codeSyntax: {}, scopes: [],
            valuesByMode: { m1: 'soon' } },
        ],
      }],
    };
  }

  it('reads TIMING as a duration in seconds and EASING as an easing', () => {
    const spec = buildFoundation(motionDump());
    const byName = Object.fromEntries(spec.collections[0].variables.map((v) => [v.name, v]));
    expect(byName['motion/duration/fast'].valuesByMode.m1).toEqual({ kind: 'duration', seconds: 0.3 });
    expect(byName['motion/duration/fast'].provenance.valuesByMode.m1).toEqual({ kind: 'duration', seconds: 0.3 });
    expect(byName['motion/ease/standard'].valuesByMode.m1).toEqual({ kind: 'easing', easing: { type: 'named', name: 'ease_out' } });
    expect(byName['motion/ease/custom'].valuesByMode.m1).toEqual({ kind: 'easing', easing: { type: 'cubic_bezier', value: [0.2, 0, 0, 1] } });
  });

  it('resolves a TIMING alias to the duration and a cross-kind alias to type_mismatch', () => {
    const spec = buildFoundation(motionDump());
    const byName = Object.fromEntries(spec.collections[0].variables.map((v) => [v.name, v]));
    const alias = byName['motion/duration/button'].valuesByMode.m1;
    expect(alias.kind).toBe('alias');
    if (alias.kind === 'alias') expect(alias.resolved).toEqual({ kind: 'duration', seconds: 0.3 });
    const wrong = byName['motion/duration/wrong'].provenance.valuesByMode.m1;
    expect(wrong.kind === 'alias' && wrong.resolved).toEqual({ kind: 'unresolved', reason: 'type_mismatch' });
  });

  it('records a value it cannot model as invalid, naming what Figma returned', () => {
    const spec = buildFoundation(motionDump());
    const byName = Object.fromEntries(spec.collections[0].variables.map((v) => [v.name, v]));
    expect(byName['motion/ease/unknown'].provenance.valuesByMode.m1)
      .toEqual({ kind: 'unresolved', reason: 'invalid_source_value', detail: 'WOBBLE' });
    expect(byName['motion/ease/unknown'].valuesByMode.m1).toEqual({ kind: 'unresolved', reason: 'missing' });
    expect(byName['motion/duration/bad'].provenance.valuesByMode.m1)
      .toEqual({ kind: 'unresolved', reason: 'invalid_source_value', detail: 'soon' });
  });

  it('omits detail when Figma returned nothing printable, and for colour and FLOAT values', () => {
    const dump = motionDump();
    const vars = dump.collections[0].variables;
    const set = (id: string, value: unknown) => { vars.find((v) => v.id === id)!.valuesByMode.m1 = value as never; };
    set('unknown', { type: 42 });
    set('bad-timing', { type: 'EASE_OUT' });
    const byName = () => Object.fromEntries(buildFoundation(dump).collections[0].variables.map((v) => [v.name, v]));
    const first = byName();
    for (const name of ['motion/ease/unknown', 'motion/duration/bad']) {
      const value = first[name].provenance.valuesByMode.m1;
      expect(value).toEqual({ kind: 'unresolved', reason: 'invalid_source_value' });
      expect('detail' in value).toBe(false);
    }
    set('unknown', undefined);
    expect('detail' in byName()['motion/ease/unknown'].provenance.valuesByMode.m1).toBe(false);

    vars.push(
      { id: 'badcolor', name: 'c/bad', resolvedType: 'COLOR', description: '', codeSyntax: {}, scopes: [],
        valuesByMode: { m1: { r: 1.2, g: 0, b: 0, a: 1 } } },
      { id: 'nan', name: 'n/nan', resolvedType: 'FLOAT', description: '', codeSyntax: {}, scopes: [],
        valuesByMode: { m1: Number.NaN } },
    );
    const second = byName();
    for (const name of ['c/bad', 'n/nan']) {
      const value = second[name].provenance.valuesByMode.m1;
      expect(value).toEqual({ kind: 'unresolved', reason: 'invalid_source_value' });
      expect('detail' in value).toBe(false);
    }
  });
});

import { describe, it, expect } from 'vitest';
import type { ProseV2 } from '@spec-layer/extractor';
import {
  SLOT_KEY, SLOT_PART_KEY, LINE_KEY, PLACEHOLDER_KEY, PLACEHOLDER_TAG_KEY, GUIDELINE_LABEL, isUnfilledPlaceholder,
  readCanvasProse, mergeProse, collectGeneratedText, textToMarkdown,
  type ProseNodeLike,
} from '../src/canvasProse';

// --- node builders ----------------------------------------------------------

type Font = { family: string; style: string };
const REGULAR: Font = { family: 'Inter', style: 'Regular' };
const BOLD: Font = { family: 'Inter', style: 'Bold' };

interface Seg { characters: string; fontName: Font }

function text(chars: string, opts: { segments?: Seg[] | undefined; data?: Record<string, string> } = {}): ProseNodeLike {
  const data = opts.data ?? {};
  return {
    type: 'TEXT',
    characters: chars,
    getPluginData: (k: string) => data[k] ?? '',
    ...(opts.segments
      ? { getStyledTextSegments: () => opts.segments as Seg[] }
      : {}),
  };
}

function frame(children: ProseNodeLike[], data: Record<string, string> = {}, type = 'FRAME'): ProseNodeLike {
  return { type, children, getPluginData: (k: string) => data[k] ?? '' };
}

const slot = (name: string, extra: Record<string, string> = {}) => ({ [SLOT_KEY]: name, ...extra });
const line = (kind: string) => ({ [LINE_KEY]: kind });

/** A bullet row as makeBulletRow builds it: marker text, then content text. */
function bulletRow(content: string, segments?: Seg[]): ProseNodeLike {
  return frame([text('•'), text(content, { segments })], line('bullet'));
}

// --- textToMarkdown ---------------------------------------------------------

describe('textToMarkdown', () => {
  it('returns the characters when the node cannot report segments', () => {
    expect(textToMarkdown(text('Plain words'))).toBe('Plain words');
  });

  it('wraps bold segments in double asterisks', () => {
    const node = text('Keyboard: focusable', {
      segments: [
        { characters: 'Keyboard:', fontName: BOLD },
        { characters: ' focusable', fontName: REGULAR },
      ],
    });
    expect(textToMarkdown(node)).toBe('**Keyboard:** focusable');
  });

  it('does not wrap whitespace-only bold segments', () => {
    const node = text('a b', {
      segments: [
        { characters: 'a', fontName: REGULAR },
        { characters: ' ', fontName: BOLD },
        { characters: 'b', fontName: REGULAR },
      ],
    });
    expect(textToMarkdown(node)).toBe('a b');
  });
});

const MEDIUM: Font = { family: 'Inter', style: 'Medium' };

describe('textToMarkdown code runs', () => {
  it('reads a Medium segment back as a code span', () => {
    const node = text('Set aria-checked now', {
      segments: [
        { characters: 'Set ', fontName: REGULAR },
        { characters: 'aria-checked', fontName: MEDIUM },
        { characters: ' now', fontName: REGULAR },
      ],
    });
    expect(textToMarkdown(node)).toBe('Set `aria-checked` now');
  });
});

/** A container of tagged lines, as buildProseSlot renders one. */
const block = (slotName: string, lines: ProseNodeLike[]) => frame(lines, slot(slotName));
const keyed = (slotName: string, key: string, children: ProseNodeLike[]) =>
  frame(children, { ...slot(slotName), [SLOT_PART_KEY]: key });

describe('readCanvasProse', () => {
  it('reads every slot of a v2 document', () => {
    const doc = frame([
      text('A box.', { data: slot('definitionLead') }),
      block('definition', [text('Use it in forms.', { data: line('paragraph') })]),
      block('whenToUse', [bulletRow('Several options.')]),
      block('whenNotToUse', [bulletRow('One option. Use a Radio.')]),
      block('variantsIntro', [text('Style sets weight.', { data: line('paragraph') })]),
      keyed('variantsGuide', 'Filled', [text('Filled: the default.')]),
      text('A box and a label.', { data: slot('anatomySummary') }),
      keyed('anatomyPart', 'Label', [text('Label: Names the option.')]),
      keyed('propertyDescription', 'showLabel', [text('Hides the label.')]),
      keyed('keyboardRow', 'Enter + Space', [text('Enter'), text('Space'), text('Toggles it.')]),
      block('pointer', [bulletRow('Clicking toggles.')]),
      block('semantics', [bulletRow('Name: the label.', [{ characters: 'Name:', fontName: BOLD }, { characters: ' the label.', fontName: REGULAR }])]),
      block('content', [bulletRow('Write statements.')]),
      keyed('guidelinePair', '0', [
        frame([text('Pair it with a label.'), text('It widens the target.')], slot('guidelineDo')),
        frame([text('Do not use it for one choice.'), text('')], slot('guidelineDont')),
      ]),
      keyed('guidelinePair', '1', [
        frame([text('Keep labels short.'), text('')], slot('guidelineDo')),
      ]),
    ]);
    expect(readCanvasProse(doc)).toEqual({
      overview: { lede: 'A box.', body: ['Use it in forms.'] },
      whenToUse: ['Several options.'],
      whenNotToUse: ['One option. Use a Radio.'],
      variantsIntro: 'Style sets weight.',
      variantsGuide: [{ name: 'Filled', guidance: 'the default.' }],
      anatomySummary: 'A box and a label.',
      anatomyParts: [{ name: 'Label', role: 'Names the option.' }],
      properties: [{ name: 'showLabel', description: 'Hides the label.' }],
      keyboard: [{ keys: ['Enter', 'Space'], action: 'Toggles it.' }],
      pointer: ['Clicking toggles.'],
      semantics: ['**Name:** the label.'],
      content: ['Write statements.'],
      guidelines: [
        { do: { rule: 'Pair it with a label.', reason: 'It widens the target.' }, dont: { rule: 'Do not use it for one choice.', reason: '' } },
        { do: { rule: 'Keep labels short.', reason: '' }, dont: null },
      ],
    });
  });

  it('reads an undescribed anatomy row as no role and an edited description by the tagged name', () => {
    const doc = frame([
      keyed('anatomyPart', 'Icon: Left', [text('Icon: Left  ·  Icon')]),
      keyed('anatomyPart', 'Label', [text('Label: Names it.')]),
    ]);
    expect(readCanvasProse(doc).anatomyParts).toEqual([{ name: 'Label', role: 'Names it.' }]);
  });

  it('reads a revealed part\'s role without the "Shown when" note the legend appends', () => {
    const doc = frame([
      keyed('anatomyPart', 'Required', [text('Required: Marks the field as mandatory.  ·  Shown when isRequired is true')]),
      // No note, and a role that merely ends in "is true": nothing to strip.
      keyed('anatomyPart', 'Label', [text('Label: Reads back when the statement is true')]),
    ]);
    expect(readCanvasProse(doc).anatomyParts).toEqual([
      { name: 'Required', role: 'Marks the field as mandatory.' },
      { name: 'Label', role: 'Reads back when the statement is true' },
    ]);
  });

  it('reads a slot part\'s role without the "Slot" note, so an update never repeats it', () => {
    const doc = frame([
      keyed('anatomyPart', 'Content', [text('Content: Holds the body.  ·  Slot')]),
      keyed('anatomyPart', 'Body area', [text('Body area: Holds the body.  ·  Slot: Body  ·  Shown when Show body is true')]),
      keyed('anatomyPart', 'Footer', [text('Footer  ·  Slot')]),
    ]);
    expect(readCanvasProse(doc).anatomyParts).toEqual([
      { name: 'Content', role: 'Holds the body.' },
      { name: 'Body area', role: 'Holds the body.' },
    ]);
  });

  it('does not invent a role from a nested part whose component name contains a colon', () => {
    // The legend prints the DISPLAY name ("Icon leading") while the tag keeps
    // the raw key ("iconLeading"); the nested note here ("Icon: 24") itself
    // contains ": ", which used to fool the loose fallback into reading "24"
    // as an authored role.
    const doc = frame([
      keyed('anatomyPart', 'iconLeading', [text('Icon leading  ·  Icon: 24')]),
    ]);
    expect(readCanvasProse(doc).anatomyParts).toEqual([]);
  });

  it('skips instance subtrees and leaves an unknown slot alone', () => {
    const doc = frame([
      frame([text('Label', { data: slot('definitionLead') })], {}, 'INSTANCE'),
      frame([text('future')], slot('somethingNew')),
    ]);
    expect(readCanvasProse(doc)).toEqual({});
  });

  it('accumulates a repeated block rather than overwriting it', () => {
    const doc = frame([
      block('pointer', [bulletRow('One.')]),
      block('pointer', [bulletRow('Two.')]),
    ]);
    expect(readCanvasProse(doc).pointer).toEqual(['One.', 'Two.']);
  });

  it('orders guideline pairs by their index key whatever the canvas order', () => {
    const doc = frame([
      keyed('guidelinePair', '1', [frame([text('B'), text('')], slot('guidelineDo'))]),
      keyed('guidelinePair', '0', [frame([text('A'), text('')], slot('guidelineDo'))]),
    ]);
    expect(readCanvasProse(doc).guidelines?.map((g) => g.do?.rule)).toEqual(['A', 'B']);
  });

  it('keeps both pairs of a duplicated row, in canvas order, still sorted by index', () => {
    const doc = frame([
      keyed('guidelinePair', '1', [frame([text('C'), text('')], slot('guidelineDo'))]),
      keyed('guidelinePair', '0', [frame([text('A'), text('')], slot('guidelineDo'))]),
      // A duplicate of pair 0, edited: it carries the same index key.
      keyed('guidelinePair', '0', [frame([text('B'), text('')], slot('guidelineDo'))]),
    ]);
    expect(readCanvasProse(doc).guidelines?.map((g) => g.do?.rule)).toEqual(['A', 'B', 'C']);
  });

  it('reads a three-node guideline card as plain text, ignoring the leading DO/DONT label', () => {
    const doc = frame([
      keyed('guidelinePair', '0', [
        frame([
          text('DO', { segments: [{ characters: 'DO', fontName: MEDIUM }] }),
          text('Pair it with a label.', { segments: [{ characters: 'Pair it with a label.', fontName: BOLD }] }),
          text('It widens the target.'),
        ], slot('guidelineDo')),
      ]),
    ]);
    expect(readCanvasProse(doc).guidelines).toEqual([
      { do: { rule: 'Pair it with a label.', reason: 'It widens the target.' }, dont: null },
    ]);
  });
});

// --- placeholders -------------------------------------------------------------

const stamp = (guidance: string) => ({ [PLACEHOLDER_KEY]: guidance });
/** A guidance text node as docBlocks draws it, optionally typed over. */
const guidance = (g: string, typed?: string) => text(typed ?? g, { data: stamp(g) });

describe('isUnfilledPlaceholder', () => {
  it('is true while the node still shows its guidance, ignoring outer whitespace', () => {
    expect(isUnfilledPlaceholder(guidance('Say why.'))).toBe(true);
    expect(isUnfilledPlaceholder(text('  Say why. ', { data: stamp('Say why.') }))).toBe(true);
  });
  it('is false once someone typed over it, and for a node that was never a placeholder', () => {
    expect(isUnfilledPlaceholder(guidance('Say why.', 'Because it is clear.'))).toBe(false);
    expect(isUnfilledPlaceholder(text('Say why.'))).toBe(false);
  });
});

describe('readCanvasProse placeholders', () => {
  const box = (...children: ProseNodeLike[]) => frame([text('Placeholder'), ...children]);

  it('reads an untouched placeholder of every shape as nothing', () => {
    const root = frame([
      box(frame([guidance('Describe what this component is and what it is for.')], slot('definition'))),
      box(frame([frame([guidance('Describe what hover, press, and drag do.')])], slot('pointer'))),
      box(frame([
        frame([text('When to use'), frame([frame([guidance('A.')])], slot('whenToUse'))]),
        frame([text('When not to use'), frame([frame([guidance('B.')])], slot('whenNotToUse'))]),
      ])),
      box(frame([
        frame([text('DO'), guidance('Describe a correct use.'), guidance('Say why it works.')], slot('guidelineDo')),
        frame([text('DON’T'), guidance('Describe a misuse to avoid.'), guidance('Say what goes wrong.')], slot('guidelineDont')),
      ], slot('guidelinePair', { [SLOT_PART_KEY]: '0' }))),
      box(frame([text('KEY'), text('ACTION')]), frame([guidance('Key'), guidance('Describe what this key does.')], slot('keyboardRow'))),
    ]);
    expect(readCanvasProse(root)).toEqual({});
  });

  it('reads what someone typed over the guidance as prose', () => {
    const root = frame([
      box(frame([guidance('Describe it.', 'A checkbox selects options.')], slot('definition'))),
      box(frame([
        frame([guidance('Describe hover.', 'Hover darkens the box.')]),
        frame([guidance('Describe hover.', 'Clicking the label toggles it.')]), // a duplicated row
      ], slot('pointer'))),
      box(frame([
        frame([text('DO'), guidance('Describe a correct use.', 'Pair it with a label.'), guidance('Say why it works.')], slot('guidelineDo')),
        frame([text('DON’T'), guidance('Describe a misuse to avoid.'), guidance('Say what goes wrong.')], slot('guidelineDont')),
      ], slot('guidelinePair', { [SLOT_PART_KEY]: '0' }))),
      box(frame([guidance('Key', 'Shift + Tab'), guidance('Describe it.', 'Moves focus back.')], slot('keyboardRow'))),
    ]);
    expect(readCanvasProse(root)).toEqual({
      overview: { body: ['A checkbox selects options.'] },
      pointer: ['Hover darkens the box.', 'Clicking the label toggles it.'],
      guidelines: [{ do: { rule: 'Pair it with a label.', reason: '' }, dont: null }],
      keyboard: [{ keys: ['Shift+Tab'], action: 'Moves focus back.' }],
      authored: ['overview', 'keyboard', 'pointer', 'guidelines'],
    });
  });

  it('marks as authored only the keys whose content came from a placeholder someone typed over', () => {
    const root = frame([
      box(frame([
        frame([text('When to use'), frame([frame([guidance('A.', 'In forms.')])], slot('whenToUse'))]),
        frame([text('When not to use'), frame([frame([guidance('B.')])], slot('whenNotToUse'))]),
      ])),
      // Written by the AI, never a placeholder: content, but not authored.
      block('semantics', [bulletRow('Name: the label.')]),
      // Only the action typed: the row is dropped, so keyboard is not authored.
      box(frame([guidance('Key'), guidance('Describe it.', 'Moves focus.')], slot('keyboardRow'))),
    ]);
    const read = readCanvasProse(root);
    expect(read.whenToUse).toEqual(['In forms.']);
    expect(read.semantics).toEqual(['Name: the label.']);
    expect(read.authored).toEqual(['whenToUse']);
  });

  it('reports no authored list when nothing was typed over a placeholder', () => {
    const root = frame([block('pointer', [bulletRow('Clicking toggles.')])]);
    expect('authored' in readCanvasProse(root)).toBe(false);
  });

  it('reads a typed key cell as alternatives on or, comma and slash, each one key however its + is spaced', () => {
    const row = (typed: string) => frame([frame([guidance('Key', typed), guidance('Describe it.', 'Does it.')], slot('keyboardRow'))]);
    expect(readCanvasProse(row('Shift + Tab')).keyboard).toEqual([{ keys: ['Shift+Tab'], action: 'Does it.' }]);
    expect(readCanvasProse(row('Enter or Space')).keyboard).toEqual([{ keys: ['Enter', 'Space'], action: 'Does it.' }]);
    expect(readCanvasProse(row('Tab, Shift + Tab / Esc')).keyboard).toEqual([{ keys: ['Tab', 'Shift+Tab', 'Escape'], action: 'Does it.' }]);
    // A key outside the vocabulary is kept as typed, with its + closed up.
    expect(readCanvasProse(row('Cmd  +  K')).keyboard).toEqual([{ keys: ['Cmd+K'], action: 'Does it.' }]);
  });

  it('drops a key-less row whose key cell text node was deleted, rather than reading the action as its key', () => {
    const root = frame([frame([guidance('Describe it.', 'Moves focus.')], slot('keyboardRow'))]);
    expect(readCanvasProse(root)).toEqual({});
  });

  it('reads a keyed row by its tag exactly as before', () => {
    const root = frame([keyed('keyboardRow', 'Shift+Tab + Enter', [text('Shift+Tab'), text('Enter'), text('Goes back.')])]);
    expect(readCanvasProse(root).keyboard).toEqual([{ keys: ['Shift+Tab', 'Enter'], action: 'Goes back.' }]);
  });

  it('drops a key-less keyboard row until both its key and its action are filled', () => {
    const keyOnly = frame([frame([guidance('Key', 'Tab'), guidance('Describe it.')], slot('keyboardRow'))]);
    const actionOnly = frame([frame([guidance('Key'), guidance('Describe it.', 'Moves focus.')], slot('keyboardRow'))]);
    expect(readCanvasProse(keyOnly)).toEqual({});
    expect(readCanvasProse(actionOnly)).toEqual({});
  });

  it('still skips the legacy To be written. line', () => {
    const root = frame([frame([text('To be written.', { data: line('placeholder') })], slot('definition'))]);
    expect(readCanvasProse(root)).toEqual({});
  });
});

describe('readCanvasProse guideline cards', () => {
  const label = (chars: string) => text(chars, { data: line('label') });
  const pair = (...cards: ProseNodeLike[]) => frame([keyed('guidelinePair', '0', cards)]);
  const doCard = (...children: ProseNodeLike[]) => frame(children, slot('guidelineDo'));

  it('reads no card when the rule node is deleted and the reason is still guidance', () => {
    const root = pair(doCard(label('DO'), guidance('Say why it works.')));
    expect(readCanvasProse(root)).toEqual({});
  });

  it('reads the rule with an empty reason when the reason node is deleted', () => {
    const root = pair(doCard(label('DO'), guidance('Describe a correct use.', 'Pair it with a label.')));
    expect(readCanvasProse(root).guidelines).toEqual([{ do: { rule: 'Pair it with a label.', reason: '' }, dont: null }]);
  });

  it('never reads the label as a rule or the rule as a reason on a card missing a node', () => {
    const ai = pair(
      doCard(label(GUIDELINE_LABEL.do), text('Pair it with a label.')),
      frame([label(GUIDELINE_LABEL.dont), text('Do not use it for one choice.')], slot('guidelineDont')),
    );
    expect(readCanvasProse(ai).guidelines).toEqual([{
      do: { rule: 'Pair it with a label.', reason: '' },
      dont: { rule: 'Do not use it for one choice.', reason: '' },
    }]);
  });

  it('still skips a legacy untagged label, DO or DON’T', () => {
    const root = pair(
      doCard(text('DO'), text('Pair it with a label.'), text('It widens the target.')),
      frame([text('DON’T'), text('Do not use it for one choice.')], slot('guidelineDont')),
    );
    expect(readCanvasProse(root).guidelines).toEqual([{
      do: { rule: 'Pair it with a label.', reason: 'It widens the target.' },
      dont: { rule: 'Do not use it for one choice.', reason: '' },
    }]);
  });

  it('labels cards with the exact characters the renderer draws', () => {
    expect(GUIDELINE_LABEL).toEqual({ do: 'DO', dont: 'DON\u2019T' });
  });
});

describe('mergeProse', () => {
  const stored: ProseV2 = { v: 2, overview: { lede: 'Stored.', body: [] }, pointer: ['stored pointer'] };
  it('lets the canvas win per field and fills the rest from storage', () => {
    expect(mergeProse(stored, { pointer: ['canvas pointer'] })).toEqual({
      v: 2, overview: { lede: 'Stored.', body: [] }, pointer: ['canvas pointer'],
    });
  });
  it('is null when neither side has content', () => {
    expect(mergeProse(null, {})).toBeNull();
    expect(mergeProse({ v: 2 }, { anatomyParts: [] })).toBeNull();
  });

  const storedOverview: ProseV2 = { v: 2, overview: { lede: 'Stored lede.', body: ['Stored body.'] } };
  it('keeps the stored body when only the header lead is tagged on canvas', () => {
    expect(mergeProse(storedOverview, { overview: { lede: 'Canvas lede.' } })).toEqual({
      v: 2, overview: { lede: 'Canvas lede.', body: ['Stored body.'] },
    });
  });
  it('unions stored and canvas authorship, keeping only keys that still have content, in key order', () => {
    const storedAuthored: ProseV2 = {
      v: 2, pointer: ['Stored pointer.'], semantics: ['AI semantics.'], authored: ['pointer', 'content'],
    };
    const merged = mergeProse(storedAuthored, {
      keyboard: [{ keys: ['Tab'], action: 'Moves focus.' }], authored: ['keyboard'],
    });
    expect(merged?.authored).toEqual(['keyboard', 'pointer']);
    expect(merged?.pointer).toEqual(['Stored pointer.']);
  });

  it('leaves no authored list when neither side has one', () => {
    const merged = mergeProse(stored, { pointer: ['canvas pointer'] });
    expect(merged && 'authored' in merged).toBe(false);
  });

  it('never counts an authored list alone as content', () => {
    expect(mergeProse({ v: 2, authored: ['pointer'] }, { authored: ['content'] })).toBeNull();
  });

  it('keeps the stored lede when only the Overview body is tagged on canvas', () => {
    expect(mergeProse(storedOverview, { overview: { body: ['Canvas body.'] } })).toEqual({
      v: 2, overview: { lede: 'Stored lede.', body: ['Canvas body.'] },
    });
  });
});

describe('collectGeneratedText', () => {
  it('returns text outside slots, instances and the publish pill only', () => {
    const doc = frame([
      text('Heading'),
      frame([text('editorial')], slot('semantics')),
      frame([text('instance text')], {}, 'INSTANCE'),
      text('v1.0.0 · Published', { data: { specLayerPill: '1' } }),
      text('Cell'),
    ]);
    expect(collectGeneratedText(doc)).toEqual(['Heading', 'Cell']);
  });

  it('finds tagged nodes with one native search and returns the same text', () => {
    const doc = frame([
      text('Heading'),
      frame([text('editorial')], slot('semantics')),
      frame([text('instance text')], {}, 'INSTANCE'),
      text('v1.0.0 · Published', { data: { specLayerPill: '1' } }),
      frame([text('Placeholder')], { [PLACEHOLDER_TAG_KEY]: '1' }),
      text('Cell'),
    ]);
    const expected = collectGeneratedText(doc);

    // The same tree as Figma presents it: ids, a native search, and a count of
    // the per-node plugin-data reads the search makes unnecessary.
    let reads = 0;
    let next = 0;
    const below: Array<{ id: string; original: ProseNodeLike }> = [];
    const host = (n: ProseNodeLike, isRoot = false): ProseNodeLike => {
      const id = `n${next++}`;
      if (!isRoot) below.push({ id, original: n });
      return {
        ...n,
        id,
        children: n.children?.map((c) => host(c)),
        getPluginData: (k: string) => { reads++; return n.getPluginData(k); },
      };
    };
    const root: ProseNodeLike = {
      ...host(doc, true),
      findAllWithCriteria: ({ pluginData }) => below
        .filter(({ original }) => pluginData.keys.some((k) => original.getPluginData(k) !== ''))
        .map(({ id }) => ({ id })),
    };
    const got = collectGeneratedText(root);
    expect(got).toEqual(expected);
    expect(got).toEqual(['Heading', 'Cell']);
    // Only the root is asked directly; every other node is answered by the search.
    expect(reads).toBe(3);
  });

  it('skips the Placeholder tag, so removing it after filling the box changes nothing', () => {
    const tag = () => frame([text('Placeholder', { data: { [PLACEHOLDER_TAG_KEY]: '1' } })], { [PLACEHOLDER_TAG_KEY]: '1' });
    const withTag = frame([text('Heading'), frame([tag(), frame([guidance('Say why.')], slot('pointer'))]), text('Cell')]);
    const without = frame([text('Heading'), frame([frame([guidance('Say why.')], slot('pointer'))]), text('Cell')]);
    expect(collectGeneratedText(withTag)).toEqual(['Heading', 'Cell']);
    expect(collectGeneratedText(without)).toEqual(collectGeneratedText(withTag));
    expect(PLACEHOLDER_TAG_KEY).toBe('specLayerPlaceholderTag');
  });
});

describe('a doc built by 5.x', () => {
  const at = (data: Record<string, string>, over: Partial<ProseNodeLike>): ProseNodeLike => ({
    type: 'FRAME', getPluginData: (key) => data[key] ?? '', ...over,
  });
  const line = (characters: string, kind = 'bullet'): ProseNodeLike => at({ [LINE_KEY]: kind }, { type: 'TEXT', characters });
  const row = (words: string): ProseNodeLike => at({}, { children: [at({}, { type: 'TEXT', characters: '•' }), at({}, { type: 'TEXT', characters: words })] });
  const slot = (name: string, children: ProseNodeLike[]): ProseNodeLike => at({ [SLOT_KEY]: name }, { children });

  it('has its own writing slots read into the sections that replaced them', () => {
    const read = readCanvasProse(at({}, { type: 'SECTION', children: [
      slot('accessibility', [line('Name it with a label.')]),
      slot('interactions', [line('Keyboard', 'heading'), line('Space: toggles the box.'), line('Ask Ana about arrows.'), line('Pointer', 'heading'), line('Click anywhere on the row.')]),
      slot('contentConsiderations', [line('Keep labels short.')]),
      slot('dos', [row('Pair it with a label.')]),
      slot('donts', [row('Hide the label.')]),
      slot('variantsSummary', [line('Two sizes.', 'paragraph'), at({ [LINE_KEY]: 'bullet' }, { children: [at({}, { type: 'TEXT', characters: '**Small**: for dense rows.' })] })]),
    ] }));
    expect(read).toMatchObject({
      semantics: ['Name it with a label.'],
      keyboard: [{ keys: ['Space'], action: expect.stringMatching(/toggles the box/i) }],
      pointer: ['Ask Ana about arrows.', 'Click anywhere on the row.'],
      content: ['Keep labels short.'],
      guidelines: [{ do: { rule: 'Pair it with a label.' }, dont: { rule: 'Hide the label.' } }],
      variantsIntro: 'Two sizes.',
      variantsGuide: [{ name: 'Small', guidance: 'for dense rows.' }],
    });
  });
});

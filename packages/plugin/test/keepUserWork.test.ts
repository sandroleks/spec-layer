// What a person put in or around a doc survives every rebuild. Drives the real
// main.ts and the real panel build against the document in figmaWorld.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProseV2 } from '@spec-layer/extractor';
import { installWorld, textsIn, findIn, type World, type WorldNode } from './figmaWorld';
import { PLACEHOLDER_KEY } from '../src/canvasProse';
import type { SectionId } from '../src/ui/docModel';
import type { BuildPresenter, UiState } from '../src/ui/actions';

const ai = vi.hoisted(() => ({ generateProse: vi.fn() }));
vi.mock('../src/ui/ai', () => ({ generateProse: ai.generateProse }));

let world: World;
let actions: typeof import('../src/ui/actions');
let existing: typeof import('../src/ui/existingDoc');
/** The answer to "Replace your edits?", and how often it was asked. */
let confirm: { answer: boolean; asked: number; whileOpen?: () => void };

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('__html__', '');
  vi.stubGlobal('__PLUGIN_VERSION__', '9.9.9');
  vi.stubGlobal('__DRIFT_TIMING__', false);
  world = installWorld();
  confirm = { answer: true, asked: 0 };
  ai.generateProse.mockReset();
  await import('../src/main');
  actions = await import('../src/ui/actions');
  existing = await import('../src/ui/existingDoc');
});
afterEach(() => { vi.unstubAllGlobals(); });

/** Select `component` as the panel does, ready to build. */
async function select(component: WorldNode, patch: Partial<UiState> = {}): Promise<UiState> {
  world.page.selection = [component];
  const reply = await world.ask({ type: 'requestSelection' }, 'selection');
  return Object.assign(actions.createState(), { currentNode: reply.node, currentFileKey: reply.fileKey }, patch);
}

/** Press the panel's main button and wait for main to finish. */
async function press(state: UiState, sections: SectionId[]): Promise<{ type: string; info: string[]; errors: string[] }> {
  const said = { info: [] as string[], errors: [] as string[] };
  const presenter: BuildPresenter = {
    clear() {}, setBusy() {}, startProgress() {}, stopProgress() {},
    error: (m) => { said.errors.push(m); }, info: (m) => { said.info.push(m); },
  };
  let done: { type: string } = { type: 'nothing' };
  vi.stubGlobal('parent', {
    postMessage: ({ pluginMessage }: { pluginMessage: { type: string } }) => {
      if (pluginMessage.type === 'renderDocFrame') {
        rendered = world.ask(pluginMessage, 'docFrameDone', 'docFrameError');
      } else if (pluginMessage.type === 'requestExistingDoc') {
        void world.ask(pluginMessage, 'existingDoc', 'existingDocError').then(existing.resolveExistingDoc);
      }
    },
  });
  let rendered: Promise<{ type: string }> | null = null;
  await actions.createDocFrame(state, { sections: new Set(sections), variantIds: new Set() }, presenter, {
    read: existing.readExistingDoc,
    confirmEdits: async () => { confirm.asked += 1; confirm.whileOpen?.(); return confirm.answer; },
  });
  if (rendered) done = await rendered;
  return { type: done.type, ...said };
}

/** The Library row's Update, or its Rebuild, which first asks the model for
 *  what an older version could not write. */
async function libraryUpdate(docId: string, intent: 'update' | 'rebuild' = 'update'): Promise<{ type: string }> {
  const source = await world.ask({ type: 'requestDocSource', docId, intent }, 'docSource', 'docSourceError');
  expect(source.type).toBe('docSource');
  if (intent === 'rebuild') {
    source.prose = await actions.topUpProseForRebuild(Object.assign(actions.createState(), withAi), source);
  }
  let rendered: Promise<{ type: string }> | null = null;
  vi.stubGlobal('parent', {
    postMessage: ({ pluginMessage }: { pluginMessage: { type: string } }) => {
      rendered = world.ask(pluginMessage, 'docFrameDone', 'docFrameError');
    },
  });
  await actions.updateFromSource(actions.createState(), source, {
    clear() {}, setBusy() {}, startProgress() {}, stopProgress() {}, error(m) { throw new Error(m); }, info() {},
  });
  return rendered!;
}

const onlyDoc = (): WorldNode => {
  expect(world.docs()).toHaveLength(1);
  return world.docs()[0];
};
const typeOverPlaceholder = (doc: WorldNode, words: string): void => {
  findIn(doc, (n) => n.type === 'TEXT' && n.getPluginData(PLACEHOLDER_KEY) !== '')[0].characters = words;
};
const withAi = { aiEnabled: true, figmaUserId: 'u1' };
const draft = (prose: Omit<ProseV2, 'v'>): void => {
  ai.generateProse.mockResolvedValue({ prose: { v: 2, ...prose }, dropped: {} });
};

describe('Update docs on the Component screen', () => {
  it('keeps text typed over a placeholder', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer', 'contentConsiderations']);
    typeOverPlaceholder(onlyDoc(), 'My own words.');

    expect((await press(await select(button), ['pointer', 'contentConsiderations'])).type).toBe('docFrameDone');

    expect(textsIn(onlyDoc())).toContain('My own words.');
  });

  it('keeps an AI line a person rewrote, and asks the model only for the rest', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['AI pointer.'], content: ['AI content.'] });
    await press(await select(button, withAi), ['pointer', 'contentConsiderations']);
    findIn(onlyDoc(), (n) => n.characters === 'AI pointer.')[0].characters = 'Rewritten by hand.';

    draft({ content: ['Fresh AI content.'] });
    await press(await select(button, withAi), ['pointer', 'contentConsiderations']);

    expect([...ai.generateProse.mock.calls[1][3]]).toEqual(['content']);
    const texts = textsIn(onlyDoc());
    expect(texts).toContain('Rewritten by hand.');
    expect(texts).toContain('Fresh AI content.');
    expect(texts).not.toContain('AI content.');
  });

  it('remembers a rewritten AI line through later rebuilds of either kind', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);
    findIn(onlyDoc(), (n) => n.characters === 'AI pointer.')[0].characters = 'Rewritten by hand.';

    await libraryUpdate(onlyDoc().id);
    await press(await select(button, withAi), ['pointer']);
    await press(await select(button, withAi), ['pointer']);

    expect(textsIn(onlyDoc())).toContain('Rewritten by hand.');
  });

  it('brings typed text back when its section is turned off and on again', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    typeOverPlaceholder(onlyDoc(), 'My own words.');
    await press(await select(button), ['contentConsiderations']);
    await press(await select(button), ['pointer', 'contentConsiderations']);
    expect(textsIn(onlyDoc())).toContain('My own words.');
  });

  it('still replaces AI text nobody touched', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);
    draft({ pointer: ['Fresh AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);

    const texts = textsIn(onlyDoc());
    expect(texts).toContain('Fresh AI pointer.');
    expect(texts).not.toContain('AI pointer.');
  });

  it('keeps AI text when AI writing is off or fails', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);

    await press(await select(button), ['pointer']);
    expect(textsIn(onlyDoc())).toContain('AI pointer.');

    vi.spyOn(console, 'warn').mockImplementation(() => {});
    ai.generateProse.mockRejectedValue(new Error('offline'));
    const state = await select(button, withAi);
    await press(state, ['pointer']);
    expect(textsIn(onlyDoc())).toContain('AI pointer.');
    // Nothing became a placeholder, so the note must not say it did.
    expect(state.pendingAiNote).toBe('AI writing failed, so your docs kept the text they had. Try again.');
  });

  it('spends no AI use when a person wrote every section it would ask for', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    typeOverPlaceholder(onlyDoc(), 'My own words.');

    await press(await select(button, withAi), ['pointer']);

    expect(ai.generateProse).not.toHaveBeenCalled();
    expect(textsIn(onlyDoc())).toContain('My own words.');
  });

  it('leaves a doc that changed during the build alone, and the retry keeps the new words', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer', 'contentConsiderations']);
    const doc = onlyDoc();
    ai.generateProse.mockImplementation(async () => {
      typeOverPlaceholder(onlyDoc(), 'Typed during the build.');
      return { prose: { v: 2, pointer: ['AI pointer.'], content: ['AI content.'] }, dropped: {} };
    });
    const state = await select(button, withAi);

    expect(await press(state, ['pointer', 'contentConsiderations'])).toMatchObject({ type: 'docFrameError' });
    expect(onlyDoc()).toBe(doc);

    // The draft is still held, so the retry costs no second AI use.
    expect((await press(state, ['pointer', 'contentConsiderations'])).type).toBe('docFrameDone');
    expect(ai.generateProse).toHaveBeenCalledTimes(1);
    expect(textsIn(onlyDoc())).toEqual(expect.arrayContaining(['Typed during the build.', 'AI content.']));
  });

  it('leaves a doc edited while the confirm was open alone', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    const doc = onlyDoc();
    findIn(doc, (n) => n.characters === 'ACCESSIBILITY')[0].characters = 'EDITED';
    confirm.whileOpen = () => typeOverPlaceholder(doc, 'Typed while it asked.');
    expect((await press(await select(button), ['pointer'])).type).toBe('docFrameError');
    expect(textsIn(onlyDoc())).toContain('Typed while it asked.');
  });

  it('refreshes AI text that drawing changes: a rule with code in it, a two-sentence lead', async () => {
    const button = world.addComponent('1:1', 'Button');
    const prose = {
      overview: { lede: 'A button acts. It sits in a form.', body: ['Use it once.'] },
      guidelines: [{ do: { rule: 'Set `type` on it.', reason: 'It **must** submit.' }, dont: null }],
    };
    draft(prose);
    await press(await select(button, withAi), ['definition', 'dosDonts']);
    draft({ ...prose, overview: { lede: 'Fresh lead.', body: [] } });
    await press(await select(button, withAi), ['definition', 'dosDonts']);
    expect([...ai.generateProse.mock.calls[1][3]].sort()).toEqual(['guidelines', 'overview']);
    expect(textsIn(onlyDoc())).toContain('Fresh lead.');
  });

  it('hands a section back to AI once a person clears it', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    typeOverPlaceholder(onlyDoc(), 'My own words.');
    await press(await select(button), ['pointer']);
    findIn(onlyDoc(), (n) => n.characters === 'My own words.')[0].characters = '';
    draft({ pointer: ['AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);
    expect(textsIn(onlyDoc())).toContain('AI pointer.');
  });

  it('draws a lone overview sentence once, however often it is rebuilt', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ overview: { lede: 'A button acts.', body: [] } });
    await press(await select(button, withAi), ['definition']);
    await press(await select(button), ['definition']);
    await libraryUpdate(onlyDoc().id);
    expect(textsIn(onlyDoc()).filter((t) => t === 'A button acts.')).toHaveLength(1);
  });

  it('asks before replacing a hand edit to generated content, and changes nothing on no', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    const doc = onlyDoc();
    findIn(doc, (n) => n.characters === 'ACCESSIBILITY')[0].characters = 'EDITED';
    confirm.answer = false;

    const result = await press(await select(button), ['pointer']);

    expect(confirm.asked).toBe(1);
    expect(result).toEqual({ type: 'nothing', info: ['Update canceled. Your edits were kept.'], errors: [] });
    expect(onlyDoc()).toBe(doc);
    expect(textsIn(doc)).toContain('EDITED');
  });

  it('changes nothing when the current doc cannot be read', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    const doc = onlyDoc();
    const state = await select(button);
    const read = doc.getPluginData.bind(doc);
    doc.getPluginData = (key: string) => {
      if (key === 'specLayerProse') throw new Error('unreadable');
      return read(key);
    };

    const result = await press(state, ['pointer']);

    expect(result.type).toBe('nothing');
    expect(result.errors).toEqual(['Couldn’t read this component’s current docs, so nothing was changed. Try again. (unreadable)']);
    expect(onlyDoc()).toBe(doc);
  });
});

it('keeps a key a person changed in a drawn keyboard row', async () => {
  const button = world.addComponent('1:1', 'Button');
  draft({ keyboard: [{ keys: ['Space', 'Enter'], action: 'Activates it.' }] });
  await press(await select(button, withAi), ['keyboard']);
  findIn(onlyDoc(), (n) => n.characters === 'Space')[0].characters = 'Tab';
  await libraryUpdate(onlyDoc().id);
  const texts = textsIn(onlyDoc());
  expect(texts).toEqual(expect.arrayContaining(['Tab', 'Enter', 'Activates it.']));
  expect(texts).not.toContain('Space');
});

describe('a placeholder someone only half filled in', () => {
  it.each([
    ['a keyboard action with no keys', 'keyboard', 1, 'Closes the menu.'],
    ['a Do’s reason with no rule', 'dosDonts', 1, 'Because it is clearer.'],
  ] as [string, SectionId, number, string][])('keeps %s, below the doc', async (_, section, index, words) => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), [section]);
    findIn(onlyDoc(), (n) => n.type === 'TEXT' && n.getPluginData(PLACEHOLDER_KEY) !== '')[index].characters = words;
    expect((await press(await select(button), [section])).type).toBe('docFrameDone');
    expect(textsIn(onlyDoc())).toContain(words);
  });
});

it('does not credit a person with AI text that replaced theirs', async () => {
  const button = world.addComponent('1:1', 'Button');
  await press(await select(button), ['pointer']);
  typeOverPlaceholder(onlyDoc(), 'My own words.');
  await press(await select(button), ['pointer']);
  findIn(onlyDoc(), (n) => n.characters === 'My own words.')[0].characters = '';
  draft({ pointer: ['AI pointer.'] });
  await press(await select(button, withAi), ['pointer']);
  const read = await world.ask({ type: 'requestExistingDoc', nodeId: '1:1' }, 'existingDoc');
  expect(read.doc.prose).toEqual({ v: 2, pointer: ['AI pointer.'] });
  expect(read.doc.personKeys).toEqual([]);
});

describe('Rebuild from the Library', () => {
  it('keeps a keyboard line a person rewrote, and refreshes one nobody touched', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ keyboard: [{ keys: ['Space'], action: 'AI action.' }] });
    await press(await select(button, withAi), ['keyboard']);

    draft({ keyboard: [{ keys: ['Space'], action: 'Fresh AI action.' }] });
    await libraryUpdate(onlyDoc().id, 'rebuild');
    findIn(onlyDoc(), (n) => n.characters === 'Fresh AI action.')[0].characters = 'My own action.';
    await libraryUpdate(onlyDoc().id, 'rebuild');

    expect(textsIn(onlyDoc())).toContain('My own action.');
  });
});

it('Rebuild leaves a doc alone when words were typed during its AI call', async () => {
  const button = world.addComponent('1:1', 'Button');
  draft({ keyboard: [{ keys: ['Space'], action: 'AI action.' }] });
  await press(await select(button, withAi), ['keyboard', 'pointer']);
  const doc = onlyDoc();
  ai.generateProse.mockImplementation(async () => {
    typeOverPlaceholder(doc, 'Typed during the rebuild.');
    return { prose: { v: 2, pointer: ['AI pointer.'] }, dropped: {} };
  });
  expect((await libraryUpdate(doc.id, 'rebuild')).type).toBe('docFrameError');
  expect(onlyDoc()).toBe(doc);
  expect(textsIn(doc)).toContain('Typed during the rebuild.');
});

describe('what a person puts on a generated frame', () => {
  const addNote = (words: string, parent: WorldNode): WorldNode => {
    const note = (globalThis as unknown as { figma: { createText(): WorldNode } }).figma.createText();
    note.characters = words;
    parent.appendChild(note);
    return note;
  };

  it('is kept: a picture and a note move below the doc, with no question asked', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const frame = onlyDoc().children[0];
    const picture = world.addShape('My picture', { x: 10, y: 10, width: 200, height: 100 }, frame);
    const note = addNote('Check this with Ana', frame.children[1]);

    expect((await press(await select(icon), ['pointer'])).type).toBe('docFrameDone');

    expect(confirm.asked).toBe(0);
    expect([picture.parent, note.parent]).toEqual([onlyDoc(), onlyDoc()]);
    const bottom = onlyDoc().children[0].y + onlyDoc().children[0].height;
    expect(Math.min(picture.y, note.y)).toBeGreaterThanOrEqual(bottom);
  });

  it('stays over the same spot when it floats above the layout', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const frame = onlyDoc().children[0];
    const arrow = world.addShape('Arrow', { x: 30, y: 40, width: 200, height: 10 }, frame);
    arrow.layoutPositioning = 'ABSOLUTE';
    await libraryUpdate(onlyDoc().id);
    expect(arrow.parent).toBe(onlyDoc());
    expect([arrow.x, arrow.y]).toEqual([frame.x + 30, frame.y + 40]);
  });

  it('is kept from inside a Do card too', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['dosDonts']);
    const card = findIn(onlyDoc(), (n) => n.getPluginData?.('specLayerSlot') === 'guidelineDo')[0];
    const note = addNote('A third line', card);
    await libraryUpdate(onlyDoc().id);
    expect(note.parent).toBe(onlyDoc());
  });

  /** What Figma's Duplicate does: new layers, the same plugin data. */
  const duplicate = (node: WorldNode): WorldNode => {
    const { figma } = globalThis as unknown as { figma: { createText(): WorldNode; createFrame(): WorldNode } };
    const copy = node.type === 'TEXT' ? figma.createText() : figma.createFrame();
    copy.name = node.name;
    if (node.type === 'TEXT') copy.characters = node.characters;
    Object.assign(copy.pluginData, node.pluginData);
    for (const child of node.children ?? []) copy.appendChild(duplicate(child));
    return copy;
  };

  it.each([
    ['bullet', ['pointer'], (doc: WorldNode) => findIn(doc, (n) => n.characters === 'AI pointer.')[0].parent, 'AI pointer.', 'My bullet.'],
    ['keyboard row', ['keyboard'], (doc: WorldNode) => findIn(doc, (n) => n.getPluginData?.('specLayerSlot') === 'keyboardRow')[0], 'AI action.', 'My action.'],
    ['Do and Don’t pair', ['dosDonts'], (doc: WorldNode) => findIn(doc, (n) => n.getPluginData?.('specLayerSlot') === 'guidelinePair')[0], 'AI rule.', 'My rule.'],
  ] as [string, SectionId[], (doc: WorldNode) => WorldNode, string, string][])('is not a duplicated %s: that stays in its section, whole', async (_, sections, find, from, to) => {
    const button = world.addComponent('1:1', 'Button');
    draft({
      pointer: ['AI pointer.'], keyboard: [{ keys: ['Space'], action: 'AI action.' }],
      guidelines: [{ do: { rule: 'AI rule.', reason: 'AI reason.' }, dont: null }],
    });
    await press(await select(button, withAi), sections);
    const row = find(onlyDoc());
    const copy = duplicate(row);
    row.parent.appendChild(copy);
    findIn(copy, (n) => n.characters === from)[0].characters = to;
    if (sections[0] === 'keyboard') findIn(copy, (n) => n.characters === 'Space')[0].characters = 'Enter';

    expect((await libraryUpdate(onlyDoc().id)).type).toBe('docFrameDone');

    expect(onlyDoc().children).toHaveLength(1);
    expect(textsIn(onlyDoc())).toEqual(expect.arrayContaining([from, to]));
    if (sections[0] === 'keyboard') expect(textsIn(onlyDoc())).toEqual(expect.arrayContaining(['Space', 'Enter']));
  });

  it('is a note of several lines dropped in a list, which moves below whole', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['AI pointer.'] });
    await press(await select(button, withAi), ['pointer']);
    const list = findIn(onlyDoc(), (n) => n.getPluginData?.('specLayerSlot') === 'pointer')[0];
    const note = (globalThis as unknown as { figma: { createFrame(): WorldNode } }).figma.createFrame();
    note.resize(100, 40);
    list.appendChild(note);
    addNote('First line', note);
    addNote('Second line', note);
    await libraryUpdate(onlyDoc().id);
    expect(note.parent).toBe(onlyDoc());
    expect(textsIn(note)).toEqual(['First line', 'Second line']);
  });

  it('is not mistaken for a new bullet’s copy, which is read as writing', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ pointer: ['One.', 'Two.'] });
    await press(await select(button, withAi), ['pointer']);
    const row = findIn(onlyDoc(), (n) => n.characters === 'Two.')[0].parent;
    const copy = addNote('Three.', row.parent);
    await libraryUpdate(onlyDoc().id);
    expect(copy.removed).toBe(true);
    expect(textsIn(onlyDoc()).filter((t) => t === 'Three.')).toHaveLength(1);
    expect(onlyDoc().children).toHaveLength(1);
  });

  it.each([
    ['a bullet', ['pointer'], (doc: WorldNode) => findIn(doc, (n) => n.characters === 'AI pointer.')[0].parent, 'AI pointer.'],
    ['a keyboard row', ['keyboard'], (doc: WorldNode) => findIn(doc, (n) => n.getPluginData?.('specLayerSlot') === 'keyboardRow')[0], 'AI action.'],
    ['a pair of Do and Don’t cards', ['dosDonts'], (doc: WorldNode) => findIn(doc, (n) => n.getPluginData?.('specLayerSlot') === 'guidelinePair')[0], 'AI rule.'],
  ] as [string, SectionId[], (doc: WorldNode) => WorldNode, string][])('is kept when dropped in %s, and so are the words there', async (_, sections, host, words) => {
    const button = world.addComponent('1:1', 'Button');
    draft({
      pointer: ['AI pointer.'], keyboard: [{ keys: ['Space'], action: 'AI action.' }],
      guidelines: [{ do: { rule: 'AI rule.', reason: 'AI reason.' }, dont: null }],
    });
    await press(await select(button, withAi), sections);
    const note = addNote('Ask Ana', host(onlyDoc()));
    await libraryUpdate(onlyDoc().id);
    expect(note.parent).toBe(onlyDoc());
    expect(textsIn(onlyDoc().children[0])).toContain(words);
    expect(textsIn(onlyDoc().children[0])).not.toContain('Ask Ana');
  });

  it('is kept at the top of a Do card without taking the rule’s place', async () => {
    const button = world.addComponent('1:1', 'Button');
    draft({ guidelines: [{ do: { rule: 'AI rule.', reason: 'AI reason.' }, dont: null }] });
    await press(await select(button, withAi), ['dosDonts']);
    const card = findIn(onlyDoc(), (n) => n.getPluginData?.('specLayerSlot') === 'guidelineDo')[0];
    const note = addNote('Ask Ana', card);
    card.insertChild(0, note);
    await libraryUpdate(onlyDoc().id);
    expect(note.parent).toBe(onlyDoc());
    expect(textsIn(onlyDoc().children[0])).toEqual(expect.arrayContaining(['AI rule.', 'AI reason.']));
  });

  it('is kept when a person turned generated layers into a component', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    const frame = onlyDoc().children[0];
    const own = world.addComponent('5:1', 'Header band');
    const band = frame.children[0];
    frame.appendChild(own);
    own.appendChild(band);
    await press(await select(button), ['pointer']);
    expect(own.parent).toBe(onlyDoc());
  });

  it('is kept in a group over the frame, where it was', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const frame = onlyDoc().children[0];
    const group = Object.assign(world.addShape('Group', { x: 100, y: 50, width: 60, height: 60 }, frame), { type: 'GROUP', layoutPositioning: 'ABSOLUTE' });
    await libraryUpdate(onlyDoc().id);
    expect([group.x, group.y]).toEqual([frame.x + 100, frame.y + 50]);
  });

  it.each([
    ['an ellipse', { type: 'ELLIPSE' }],
    ['a photo', { fills: [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: 'x' }] }],
  ])('is kept in a doc from before layers were recorded, when it is %s', async (_, over) => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    onlyDoc().children[0].setPluginData('specLayerGenerated', '');
    const mark = Object.assign(world.addShape('Mark', { x: 10, y: 10, width: 60, height: 60 }, onlyDoc().children[0].children[1]), over);
    await libraryUpdate(onlyDoc().id);
    expect(mark.parent).toBe(onlyDoc());
    expect(onlyDoc().children).toHaveLength(2);
  });

  it('is kept on a Foundation card', async () => {
    const colors = world.addCollection('VC:1', 'Colors');
    world.addColor(colors, 'V:1', 'brand');
    await world.ask({
      type: 'renderFoundation',
      selection: { collections: [{ collectionId: 'VC:1', modeIds: ['m1'] }], textStyles: false, effectStyles: false },
      config: { includeDescriptions: true, aiNotes: false, includeContrast: false },
    }, 'foundationDone', 'foundationFrameError');
    const picture = world.addShape('My picture', { x: 10, y: 10, width: 200, height: 100 }, onlyDoc().children[0]);
    await world.ask({ type: 'updateFoundationDoc', docId: onlyDoc().id }, 'foundationDone', 'docSourceError');
    expect(picture.parent).toBe(onlyDoc());
  });
});

describe('what a person puts in a doc Section', () => {
  it('moves to the rebuilt doc, the source component included', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const old = onlyDoc();
    const picture = world.addShape('My picture', { x: 4000, y: 80, width: 200, height: 100 }, old);
    old.appendChild(icon);
    icon.x = 4000;
    icon.y = 400;

    expect((await libraryUpdate(old.id)).type).toBe('docFrameDone');

    const doc = onlyDoc();
    expect(doc).not.toBe(old);
    expect(world.nodes.get(icon.id)).toBe(icon);
    expect(icon.parent).toBe(doc);
    expect(picture.parent).toBe(doc);
    expect([picture.x, picture.y, icon.x, icon.y]).toEqual([4000, 80, 4000, 400]);
    // The Section still holds everything in it.
    expect(doc.width).toBeGreaterThanOrEqual(4000 + 200 + 64);
  });

  it('survives Update docs on the Component screen too', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const picture = world.addShape('My picture', { x: 4000, y: 80, width: 200, height: 100 }, onlyDoc());

    await press(await select(icon), ['pointer']);

    expect(picture.parent).toBe(onlyDoc());
  });

  it('leaves no old generated frame behind', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer', 'definition']);
    const names = onlyDoc().children.map((n: WorldNode) => n.name);
    await libraryUpdate(onlyDoc().id);
    expect(onlyDoc().children.map((n: WorldNode) => n.name)).toEqual(names);
  });

  it('is rescued from inside a generated frame when it is a main component', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    onlyDoc().children[0].appendChild(icon);

    await libraryUpdate(onlyDoc().id);

    expect(world.nodes.get(icon.id)).toBe(icon);
    expect(icon.parent).toBe(onlyDoc());
  });

  it('is not a hand edit, before or after an Update', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const note = (globalThis as unknown as { figma: { createText(): WorldNode } }).figma.createText();
    note.characters = 'A sticky note';
    onlyDoc().appendChild(note);
    const edited = async (): Promise<boolean> => (await world.ask({ type: 'requestLibrary' }, 'library')).entries[0].selfEdited;

    expect(await edited()).toBe(false);
    await libraryUpdate(onlyDoc().id);
    expect(textsIn(onlyDoc())).toContain('A sticky note');
    expect(await edited()).toBe(false);
  });

  it('is told apart in a doc from before frames were tagged', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer', 'definition']);
    const old = onlyDoc();
    const frames = old.children.length;
    for (const frame of old.children) frame.setPluginData('specLayerGenerated', '');
    const picture = world.addShape('My picture', { x: 4000, y: 80, width: 200, height: 100 }, old);

    await libraryUpdate(old.id);

    expect(picture.parent).toBe(onlyDoc());
    expect(onlyDoc().children).toHaveLength(frames + 1);
  });

  it('is told apart when one frame of an untagged doc was renamed', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer', 'definition']);
    const old = onlyDoc();
    const names = old.children.map((n: WorldNode) => n.name);
    for (const frame of old.children) frame.setPluginData('specLayerGenerated', '');
    old.children[0].name = 'Renamed by hand';
    expect((await world.ask({ type: 'requestLibrary' }, 'library')).entries[0].selfEdited).toBe(false);
    await libraryUpdate(old.id);
    expect(onlyDoc().children.map((n: WorldNode) => n.name)).toEqual(names);
  });

  it('is kept in an untagged doc when it is a frame of component examples', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const old = onlyDoc();
    for (const frame of old.children) frame.setPluginData('specLayerGenerated', '');
    const examples = (globalThis as unknown as { figma: { createFrame(): WorldNode; createText(): WorldNode } }).figma.createFrame();
    examples.name = 'Examples';
    examples.resize(200, 100);
    const label = (globalThis as unknown as { figma: { createText(): WorldNode } }).figma.createText();
    label.characters = 'Save';
    const instance = Object.assign(world.addShape('Button', { x: 0, y: 0, width: 80, height: 30 }, examples), { type: 'INSTANCE', children: [label] });
    old.appendChild(examples);
    await libraryUpdate(old.id);
    expect(examples.parent).toBe(onlyDoc());
    expect(instance.parent).toBe(examples);
  });

  it('does not leave the doc placed inside the Section it replaced', async () => {
    const icon = world.addComponent('1:1', 'Icon', { x: 100, y: 100 });
    await press(await select(icon), ['pointer']);
    const old = onlyDoc();
    old.appendChild(icon);
    // Something beside the doc that the grown Section would run into.
    world.addShape('Neighbour', { x: old.x + old.width + 10, y: old.y, width: 50, height: 50 }, world.page);
    world.addShape('Wide', { x: 5000, y: 80, width: 200, height: 100 }, old);
    await libraryUpdate(old.id);
    const doc = onlyDoc();
    const neighbour = world.page.children.find((n: WorldNode) => n.name === 'Neighbour');
    const overlaps = doc.x < neighbour.x + 50 && neighbour.x < doc.x + doc.width && doc.y < neighbour.y + 50 && neighbour.y < doc.y + doc.height;
    expect(overlaps).toBe(false);
  });

  it('stays where it was when the rebuild fails', async () => {
    const icon = world.addComponent('1:1', 'Icon');
    await press(await select(icon), ['pointer']);
    const old = onlyDoc();
    const picture = world.addShape('My picture', { x: 4000, y: 80, width: 200, height: 100 }, old);
    old.remove = () => { throw new Error('Figma refused'); };

    expect((await libraryUpdate(old.id)).type).toBe('docFrameError');

    expect(picture.parent).toBe(old);
    expect([picture.x, picture.y]).toEqual([4000, 80]);
    expect(onlyDoc()).toBe(old);
  });

  it('survives both ways a Foundation doc is rebuilt', async () => {
    const colors = world.addCollection('VC:1', 'Colors');
    world.addColor(colors, 'V:1', 'brand');
    const create = {
      type: 'renderFoundation',
      selection: { collections: [{ collectionId: 'VC:1', modeIds: ['m1'] }], textStyles: false, effectStyles: false },
      config: { includeDescriptions: true, aiNotes: false, includeContrast: false },
    };
    expect((await world.ask(create, 'foundationDone', 'foundationFrameError')).type).toBe('foundationDone');
    const picture = world.addShape('My picture', { x: 4000, y: 80, width: 200, height: 100 }, onlyDoc());

    await world.ask(create, 'foundationDone', 'foundationFrameError');
    expect(picture.parent).toBe(onlyDoc());

    await world.ask({ type: 'updateFoundationDoc', docId: onlyDoc().id }, 'foundationDone', 'docSourceError');
    expect(picture.parent).toBe(onlyDoc());
    expect(onlyDoc().children).toHaveLength(2);
  });
});

describe('a Section that is not linked to the component', () => {
  it('is left alone when it is a detached doc', async () => {
    const button = world.addComponent('1:1', 'Button');
    await press(await select(button), ['pointer']);
    const detached = onlyDoc();
    await world.ask({ type: 'detachDoc', docId: detached.id }, 'docDetached');

    world.page.selection = [button];
    const has = await world.ask({ type: 'requestSelection' }, 'selectionDoc');
    expect(has.hasDoc).toBe(false);
    await press(await select(button), ['pointer']);

    expect(world.nodes.get(detached.id)).toBe(detached);
    expect(onlyDoc()).not.toBe(detached);
  });

  it('is left alone when a person gave it a doc’s name', async () => {
    const button = world.addComponent('1:1', 'Button');
    const own = world.addSection('Button: Documentation');
    await press(await select(button), ['pointer']);
    expect(world.nodes.get(own.id)).toBe(own);
    expect(world.docs()).toHaveLength(1);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installWorld, type World, type WorldNode } from './figmaWorld';
import { drawnIn, markGenerated, packIds, planHandover, unpackIds } from '../src/keptItems';

let world: World;
beforeEach(() => { world = installWorld(); });

type Box = { x: number; y: number; width: number; height: number };

/** A doc Section holding one generated frame per box. */
function doc(name: string, frames: Box[], tagged = true): WorldNode {
  const section = world.addSection(name);
  frames.forEach((box, i) => {
    const frame = frameIn(section, `${i + 1} Usage`, box);
    if (tagged) markGenerated(frame);
  });
  const right = Math.max(...frames.map((b) => b.x + b.width));
  const bottom = Math.max(...frames.map((b) => b.y + b.height));
  section.resizeWithoutConstraints(right + 64, bottom + 64);
  return section;
}
function frameIn(section: WorldNode, name: string, box: Box): WorldNode {
  const frame = (globalThis as unknown as { figma: { createFrame(): WorldNode } }).figma.createFrame();
  frame.name = name;
  frame.resize(box.width, box.height);
  frame.x = box.x;
  frame.y = box.y;
  section.appendChild(frame);
  return frame;
}
/** A frame with words in it, as every generated one has. */
function writtenFrame(section: WorldNode, name: string, box: Box): WorldNode {
  const frame = frameIn(section, name, box);
  const text = (globalThis as unknown as { figma: { createText(): WorldNode } }).figma.createText();
  text.characters = `Words in ${name}`;
  frame.appendChild(text);
  return frame;
}
const names = (nodes: readonly WorldNode[]): string[] => nodes.map((n) => n.name);
const at = (n: WorldNode): [number, number] => [n.x, n.y];

describe('drawnIn', () => {
  it('leaves out a copy a person made of a generated frame', () => {
    const section = doc('Button: Documentation', [{ x: 64, y: 64, width: 100, height: 100 }]);
    const copy = frameIn(section, '1 Usage', { x: 300, y: 64, width: 100, height: 100 });
    copy.setPluginData('specLayerGenerated', section.children[0].id);
    expect(drawnIn(section).frames).toEqual([section.children[0]]);
  });

  it.each(['Usage', 'Specifications', '2 Accessibility'])('knows an untagged component frame named "%s"', (name) => {
    const section = world.addSection('Button: Documentation');
    writtenFrame(section, name, { x: 64, y: 64, width: 100, height: 100 });
    writtenFrame(section, 'My sketch', { x: 300, y: 64, width: 100, height: 100 });
    expect(names(drawnIn(section).frames)).toEqual([name]);
  });

  it('knows an untagged Foundation card by its Section’s name', () => {
    const section = world.addSection('Foundations: Colors');
    writtenFrame(section, 'Colors', { x: 40, y: 40, width: 100, height: 100 });
    writtenFrame(section, 'My sketch', { x: 300, y: 64, width: 100, height: 100 });
    expect(names(drawnIn(section).frames)).toEqual(['Colors']);
  });

  it('takes every frame, and nothing else, when an untagged doc’s frames were all renamed', () => {
    const section = world.addSection('Button: Documentation');
    writtenFrame(section, 'Renamed', { x: 64, y: 64, width: 100, height: 100 });
    world.addShape('My picture', { x: 300, y: 64, width: 10, height: 10 }, section);
    expect(names(drawnIn(section).frames)).toEqual(['Renamed']);
  });
});

describe('packIds', () => {
  it('gives back the same ids, and folds a run of them', () => {
    const ids = ['9:12', '9:14', '9:13', '10:3', '9:20', 'S:odd'];
    expect(packIds(ids)).toBe('9:12-14,20;10:3;S:odd');
    expect(unpackIds(packIds(ids)).sort()).toEqual([...ids].sort());
    expect(unpackIds('')).toEqual([]);
  });

  it('keeps a very large doc inside one plugin data entry', () => {
    const ids = Array.from({ length: 60_000 }, (_, i) => `4021:${i + 7}`);
    expect(packIds(ids).length).toBeLessThan(20);
  });
});

describe('planHandover', () => {
  const small = [{ x: 64, y: 64, width: 500, height: 300 }];

  it('changes nothing about a doc with nothing else in it', () => {
    const old = doc('Button: Documentation', small);
    const fresh = doc('Button: Documentation', small);
    const { size, commit } = planHandover(old, fresh);
    expect(size).toEqual({ width: fresh.width, height: fresh.height });
    commit();
    expect(old.removed).toBe(true);
    expect(fresh.children).toHaveLength(1);
  });

  it('keeps a redline over the frame it was drawn on', () => {
    const old = doc('Button: Documentation', small);
    const redline = world.addShape('Redline', { x: 200, y: 100, width: 40, height: 40 }, old);
    const fresh = doc('Button: Documentation', small);
    planHandover(old, fresh).commit();
    expect(redline.parent).toBe(fresh);
    expect(at(redline)).toEqual([200, 100]);
  });

  it('puts an item the grown doc would cover below it, and grows the Section to fit', () => {
    const old = doc('Button: Documentation', small);
    const note = world.addShape('Note', { x: 700, y: 64, width: 200, height: 100 }, old);
    const fresh = doc('Button: Documentation', [{ x: 64, y: 64, width: 900, height: 300 }]);
    const { size, commit } = planHandover(old, fresh);
    commit();
    expect(at(note)).toEqual([64, 64 + 300 + 80]);
    expect(size.height).toBe(64 + 300 + 80 + 100 + 64);
    expect([fresh.width, fresh.height]).toEqual([size.width, size.height]);
  });

  it('lines up several displaced items without overlap', () => {
    const old = doc('Button: Documentation', small);
    const first = world.addShape('First', { x: 700, y: 64, width: 200, height: 100 }, old);
    const second = world.addShape('Second', { x: 700, y: 200, width: 50, height: 50 }, old);
    const fresh = doc('Button: Documentation', [{ x: 64, y: 64, width: 900, height: 300 }]);
    planHandover(old, fresh).commit();
    expect([at(first), at(second)]).toEqual([[64, 444], [64 + 200 + 80, 444]]);
  });

  it('takes a component set out of a generated frame whole', () => {
    const old = doc('Button: Documentation', small);
    const set = Object.assign(world.addComponent('5:1', 'Button'), { type: 'COMPONENT_SET' });
    const variant = world.addComponent('5:2', 'Size=Small');
    set.appendChild(variant);
    old.children[0].appendChild(set);
    const fresh = doc('Button: Documentation', small);
    planHandover(old, fresh).commit();
    expect(set.parent).toBe(fresh);
    expect(variant.parent).toBe(set);
  });

  it('puts everything back, in order, when a move fails', () => {
    const old = doc('Button: Documentation', small);
    const items = ['a', 'b', 'c'].map((n, i) => world.addShape(n, { x: 700 + i, y: 64, width: 10, height: 10 }, old));
    // Wide enough to displace all three, so a restored item has to move back.
    const fresh = doc('Button: Documentation', [{ x: 64, y: 64, width: 900, height: 300 }]);
    const append = fresh.appendChild;
    fresh.appendChild = vi.fn((n: WorldNode) => { if (n === items[2]) throw new Error('Figma refused'); append(n); });
    const { commit } = planHandover(old, fresh);
    expect(() => commit()).toThrow('Figma refused');
    expect(names(old.children)).toEqual(['1 Usage', 'a', 'b', 'c']);
    expect(items.map(at)).toEqual([[700, 64], [701, 64], [702, 64]]);
    expect(old.removed).toBeUndefined();
  });
});

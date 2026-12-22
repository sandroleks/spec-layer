/// <reference types="@figma/plugin-typings" />
/**
 * What a person put in a doc's Section, and how it outlives a rebuild.
 *
 * A rebuild draws a new Section and deletes the old one, so anything in the
 * old one that Spec Layer did not draw has to move across first: a sticky
 * note, a picture, sometimes the source component itself. Figma puts whatever
 * is dropped on a frame inside it, so that includes layers in the frames.
 *
 * Nodes are read through their Figma types; tests hand in plain objects.
 */
import { contentHash } from '@spec-layer/extractor';
import { GAP, HOST_PAD, intersects, inflate, unionBoxes, type Box, type Size } from './placement';
import {
  collectGeneratedText, readCanvas, SLOT_KEY, PLACEHOLDER_TAG_KEY,
  type CanvasProse, type ProseNodeLike,
} from './canvasProse';
import { DOC_LINK_KEY, parseDocLink, textContentHash } from './docLink';
import { PILL_KEY } from './publishPill';

/**
 * On each frame a build draws in a doc Section: the frame's own id, then the
 * ids of every layer the build drew in it. A copy a person makes of the frame
 * carries its original's id, so it reads as theirs; a layer not on the list is
 * one a person added.
 */
export const GENERATED_KEY = 'specLayerGenerated';

/** Figma refuses more than 100 kB in one plugin data entry. */
const MAX_ENTRY = 90_000;

/** Tag a finished frame. Call it once the build has drawn everything in it. */
export function markGenerated(frame: FrameNode): void {
  const entry = `${frame.id}|${packIds(drawnIdsUnder(frame))}`;
  // Too long is stored without the list, which reads as "not known".
  frame.setPluginData(GENERATED_KEY, entry.length <= MAX_ENTRY ? entry : `${frame.id}|`);
}

/** Every layer under `node`, except what an instance holds: that mirrors the
 *  source, and Figma lets nobody add to it. */
function drawnIdsUnder(node: SceneNode): string[] {
  const out: string[] = [];
  const visit = (n: SceneNode): void => {
    out.push(n.id);
    if (n.type !== 'INSTANCE' && 'children' in n) n.children.forEach(visit);
  };
  visit(node);
  return out;
}

/** `9:12`, `9:13`, `9:14`, `9:20` as `9:12-14,20`. A build's layers are made in
 *  one go, so their ids run on and thousands of them fit. */
export function packIds(ids: readonly string[]): string {
  const bySession = new Map<string, number[]>();
  const other: string[] = [];
  for (const id of ids) {
    const m = /^(\d+):(\d+)$/.exec(id);
    if (!m) { other.push(id); continue; }
    const numbers = bySession.get(m[1]) ?? [];
    if (numbers.push(Number(m[2])) === 1) bySession.set(m[1], numbers);
  }
  const groups = [...bySession].map(([session, numbers]) => {
    const runs: [number, number][] = [];
    for (const n of numbers.sort((a, b) => a - b)) {
      const run = runs[runs.length - 1];
      if (run && n === run[1] + 1) run[1] = n;
      else runs.push([n, n]);
    }
    return `${session}:${runs.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(',')}`;
  });
  return [...groups, ...other].join(';');
}

export function unpackIds(packed: string): string[] {
  return packed.split(';').filter(Boolean).flatMap((group) => {
    const m = /^(\d+):([\d,-]+)$/.exec(group);
    if (!m) return [group];
    return m[2].split(',').flatMap((run) => {
      const [from, to = from] = run.split('-').map(Number);
      return Array.from({ length: to - from + 1 }, (_, i) => `${m[1]}:${from + i}`);
    });
  });
}

/** Every name a shipped version gave a component doc's frames, 5.0.0 on. */
const COMPONENT_FRAME_NAME = /^(\d+ )?(Usage|Specifications|Accessibility)$/;
const FOUNDATION_PREFIX = 'Foundations: ';

interface Drawn {
  frames: SceneNode[];
  /** Every layer the build drew, or null on a doc from before they were
   *  recorded. */
  ids: ReadonlySet<string> | null;
}

/** What Spec Layer drew in a doc Section. */
export function drawnIn(section: SectionNode): Drawn {
  const tagged = section.children
    .map((node) => ({ node, entry: node.getPluginData(GENERATED_KEY).split('|') }))
    .filter(({ node, entry }) => entry[0] === node.id);
  if (tagged.length > 0) {
    const known = tagged.every(({ entry }) => Boolean(entry[1]));
    return {
      frames: tagged.map(({ node }) => node),
      ids: known ? new Set(tagged.flatMap(({ entry }) => unpackIds(entry[1]))) : null,
    };
  }
  return { frames: untaggedFrames(section), ids: null };
}

/**
 * The generated frames of a doc from before GENERATED_KEY. A frame with no
 * text in it was never one. The rest are all generated when together they
 * still say what the build wrote, whatever they are called now; otherwise the
 * names those versions used decide.
 */
function untaggedFrames(section: SectionNode): SceneNode[] {
  const frames = section.children.filter((n) => n.type === 'FRAME' && hasText(n));
  const link = parseDocLink(section.getPluginData(DOC_LINK_KEY));
  if (link && textContentHash(collectGeneratedText(viewOf(section, frames))) === link.selfHash) return frames;
  const card = section.name.startsWith(FOUNDATION_PREFIX) ? section.name.slice(FOUNDATION_PREFIX.length) : null;
  const named = frames.filter((n) => (card === null ? COMPONENT_FRAME_NAME.test(n.name) : n.name === card));
  return named.length > 0 ? named : frames;
}

/** Text of its own; an instance's belongs to its component. */
const hasText = (node: SceneNode): boolean => node.type === 'TEXT'
  || (node.type !== 'INSTANCE' && 'children' in node && node.children.some(hasText));

/** `section` as if `frames` were all it held. */
function viewOf(section: SectionNode, frames: readonly SceneNode[]): ProseNodeLike {
  const root = section as unknown as ProseNodeLike;
  if (frames.length === section.children.length) return root;
  return {
    type: section.type,
    children: frames as unknown as ProseNodeLike[],
    getPluginData: (key) => section.getPluginData(key),
    ...(typeof root.findAllWithCriteria === 'function'
      ? { findAllWithCriteria: (criteria) => root.findAllWithCriteria!(criteria) }
      : {}),
  };
}

/** `node` as if the layers in `without` were not there. */
function pruned(node: ProseNodeLike, without: ReadonlySet<string>): ProseNodeLike {
  return {
    ...(node.id === undefined ? {} : { id: node.id }),
    type: node.type,
    ...(node.characters === undefined ? {} : { characters: node.characters }),
    children: node.children?.filter((c) => c.id === undefined || !without.has(c.id)).map((c) => pruned(c, without)),
    getPluginData: (key) => node.getPluginData(key),
    ...(node.getStyledTextSegments ? { getStyledTextSegments: (fields) => node.getStyledTextSegments!(fields) } : {}),
  };
}

/** The doc as Spec Layer drew it, with none of what a person added to it. */
function docView(section: SectionNode): ProseNodeLike {
  const drawn = drawnIn(section);
  const view = viewOf(section, drawn.frames);
  // The common case, on every Library check: nothing was added, and finding
  // that out reads no plugin data.
  if (!drawn.ids || !holdsOthers(drawn.frames, drawn.ids)) return view;
  return pruned(view, new Set(addedInside(drawn).map((n) => n.id)));
}

const holdsOthers = (nodes: readonly SceneNode[], drawn: ReadonlySet<string>): boolean => nodes.some((n) =>
  !drawn.has(n.id) || (n.type !== 'INSTANCE' && 'children' in n && holdsOthers(n.children, drawn)));

/** Whether anything under `node` was drawn by the build, as in a group a person
 *  made around generated layers. */
const holdsDrawn = (node: SceneNode, drawn: ReadonlySet<string>): boolean =>
  'children' in node && node.children.some((c) => drawn.has(c.id) || holdsDrawn(c, drawn));

/** The doc's generated text, which selfHash covers. A note a person put in the
 *  Section, or on one of its frames, is not an edit to it. */
export const generatedText = (section: SectionNode): string[] => collectGeneratedText(docView(section));

/** What the doc's writing sections say. */
export const writtenProse = (section: SectionNode): CanvasProse => readCanvas(docView(section)).prose;

/** Everything in the doc a person could have changed, as one hash. */
export function docFingerprint(section: SectionNode): string {
  return contentHash({ generated: generatedText(section), written: writtenProse(section) });
}

const isMainComponent = (node: SceneNode): boolean => node.type === 'COMPONENT' || node.type === 'COMPONENT_SET';

/** The outermost layers inside the generated frames that a person added. */
function addedInside({ frames, ids }: Drawn): SceneNode[] {
  const out: SceneNode[] = [];
  const visit = (node: SceneNode): void => {
    if (node.type === 'INSTANCE' || !('children' in node)) return;
    const slot = node.getPluginData(SLOT_KEY);
    for (const child of node.children) {
      if (child.getPluginData(PILL_KEY) !== '' || child.getPluginData(PLACEHOLDER_TAG_KEY) !== '') continue;
      const ours = ids ? ids.has(child.id) || holdsDrawn(child, ids) : !neverDrawn(child);
      if (ours && !isMainComponent(child)) visit(child);
      // A line of writing stays whole: its layers are new too, but are read.
      else if (!isReadAsWriting(child, slot)) out.push(child);
    }
  };
  frames.forEach(visit);
  return out;
}

/** Slots whose every line is read, so one more line is more writing. */
const LINE_SLOTS: ReadonlySet<string> = new Set([
  'definition', 'whenToUse', 'whenNotToUse', 'variantsIntro', 'pointer', 'semantics', 'content',
]);
/** Tagged rows a copy of which is read as one more. */
const ROW_SLOTS: ReadonlySet<string> = new Set(['definitionLead', 'anatomySummary', 'keyboardRow', 'guidelinePair']);

/** A line typed or copied into a writing section: the next build reads it and
 *  draws it again. */
function isReadAsWriting(node: SceneNode, parentSlot: string): boolean {
  const texts = textsOnly(node);
  if (texts === null || texts.length === 0) return false;
  if (ROW_SLOTS.has(node.getPluginData(SLOT_KEY))) return true;
  // One line, after its bullet if it has one. Only that much is read.
  const [marker, ...rest] = texts;
  return LINE_SLOTS.has(parentSlot)
    && (rest.length === 0 || (rest.length === 1 && marker.characters.trim().length <= 2));
}

/** The texts in `node`, or null when it holds anything but frames and text. */
function textsOnly(node: SceneNode): TextNode[] | null {
  if (node.type === 'TEXT') return [node];
  if (node.type !== 'FRAME') return null;
  const inside = node.children.map(textsOnly);
  return inside.includes(null) ? null : (inside as TextNode[][]).flat();
}

/**
 * For a doc that does not record what was drawn: a layer no version ever drew.
 * They drew frames, text, instances, vectors, and rectangles whose only
 * picture is the logo, set to fit. Any other rectangle, a note, or a frame
 * could be ours, and stays with the old doc.
 */
function neverDrawn(node: SceneNode): boolean {
  switch (node.type) {
    case 'FRAME': case 'TEXT': case 'INSTANCE': case 'VECTOR':
      return false;
    case 'RECTANGLE':
      return Array.isArray(node.fills)
        && (node.fills as Paint[]).some((fill) => fill.type === 'IMAGE' && fill.scaleMode !== 'FIT');
    case 'GROUP':
      return node.children.every((c) => c.type !== 'FRAME' && c.type !== 'INSTANCE');
    default:
      return true;
  }
}

/** Words typed into half of a placeholder, which no section can hold: a key
 *  action with no keys, a reason with no rule. */
function halfFilled(section: SectionNode, frames: readonly SceneNode[]): SceneNode[] {
  const ids = new Set(readCanvas(docView(section)).unread);
  if (ids.size === 0) return [];
  const find = (nodes: readonly SceneNode[]): SceneNode[] => nodes.flatMap((n) => (ids.has(n.id) ? [n]
    : n.type !== 'INSTANCE' && 'children' in n ? find(n.children) : []));
  return find(frames);
}

/** `node`'s box in `section`'s own space, or null when Figma has none. */
function boxInSection(section: SectionNode, node: SceneNode): Box | null {
  const origin = section.absoluteBoundingBox;
  const b = node.absoluteBoundingBox;
  return origin && b ? { x: b.x - origin.x, y: b.y - origin.y, width: b.width, height: b.height } : null;
}

const boxesIn = (section: SectionNode, nodes: readonly SceneNode[]): Box[] =>
  nodes.map((n) => boxInSection(section, n)).filter((b): b is Box => b !== null);

/** Whether a layer sits where it was put, not where a layout puts it. */
const floats = (node: SceneNode): boolean => {
  const parent = node.parent;
  return !(parent && 'layoutMode' in parent && parent.layoutMode !== 'NONE')
    || ('layoutPositioning' in node && node.layoutPositioning === 'ABSOLUTE');
};

interface Move { node: SceneNode; x: number; y: number }

/** A rebuild's hand-over: the size the new Section needs, then the swap. */
export interface Handover {
  size: Size;
  /** Move everything kept into the new Section, then delete the old one. Both
   *  happen or neither: a failure puts the items back and throws. */
  commit(): void;
}

/**
 * Plan what moves from `old` to `fresh` and where. An item keeps its place, so
 * a redline over a frame stays over it. Two kinds go below the doc instead:
 * one that only now runs into a frame, because the doc grew, and one that sat
 * in a generated frame's layout, which has no place once that is redrawn.
 */
export function planHandover(old: SectionNode, fresh: SectionNode): Handover {
  const drawn = drawnIn(old);
  const own = new Set(drawn.frames.map((n) => n.id));
  const frames = boxesIn(fresh, fresh.children);
  const before = boxesIn(old, drawn.frames);

  const moves: Move[] = [];
  const placed: Box[] = [];
  const below: SceneNode[] = [];
  for (const node of old.children) {
    if (own.has(node.id)) continue;
    const box = boxInSection(old, node);
    const collides = box !== null
      && frames.some((f) => intersects(box, f)) && !before.some((f) => intersects(box, f));
    if (collides) { below.push(node); continue; }
    moves.push({ node, x: node.x, y: node.y });
    if (box) placed.push(box);
  }
  for (const node of addedInside(drawn)) {
    const box = floats(node) ? boxInSection(old, node) : null;
    if (!box) { below.push(node); continue; }
    // From the page, since a layer's own x and y skip any group it is in.
    const [[, , left], [, , top]] = node.absoluteTransform;
    const [[, , sectionLeft], [, , sectionTop]] = old.absoluteTransform;
    moves.push({ node, x: left - sectionLeft, y: top - sectionTop });
    placed.push(box);
  }
  below.push(...halfFilled(old, drawn.frames));
  const floor = unionBoxes([...frames, ...placed]);
  let x = HOST_PAD;
  const y = (floor ? floor.y + floor.height : 0) + GAP;
  for (const node of below) {
    moves.push({ node, x, y });
    placed.push({ x, y, width: node.width, height: node.height });
    x += node.width + GAP;
  }

  // Grow right and down only, as a host Section does; an item a person left
  // hanging over the top or left edge keeps hanging there.
  const all = unionBoxes(placed.map((b) => inflate(b, HOST_PAD)));
  const size = {
    width: Math.max(fresh.width, all ? all.x + all.width : 0),
    height: Math.max(fresh.height, all ? all.y + all.height : 0),
  };

  return {
    size,
    commit() {
      const undo: Array<() => void> = [];
      try {
        for (const { node, x: toX, y: toY } of moves) {
          const home = node.parent as ChildrenMixin & BaseNode;
          const at = { index: home.children.indexOf(node), x: node.x, y: node.y };
          const absolute = 'layoutPositioning' in node && node.layoutPositioning === 'ABSOLUTE';
          undo.unshift(() => {
            home.insertChild(at.index, node);
            if (absolute) (node as FrameNode).layoutPositioning = 'ABSOLUTE';
            node.x = at.x;
            node.y = at.y;
          });
          fresh.appendChild(node);
          node.x = toX;
          node.y = toY;
        }
        if (size.width > fresh.width || size.height > fresh.height) {
          fresh.resizeWithoutConstraints(size.width, size.height);
        }
        old.remove();
      } catch (err) {
        for (const back of undo) { try { back(); } catch { /* the rest still go back */ } }
        throw err;
      }
    },
  };
}

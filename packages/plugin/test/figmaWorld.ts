/**
 * A small Figma document for driving the real main.ts in a test: nodes have
 * ids and parents, new nodes land on the current page, appendChild moves a
 * node, and remove() takes the whole subtree with it.
 *
 * fakeFigma.ts models layout and says so by leaving out the tree. This adds
 * the tree on top of its nodes, for flows whose bug is what happens to a node
 * someone else owns when a doc is replaced.
 */
import { FakeFrame, FakeSection, FakeText } from './fakeFigma';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type WorldNode = any;

export interface World {
  page: WorldNode;
  posted: { type: string; [k: string]: any }[];
  /** Every live node by id. A removed node, or one inside it, is gone. */
  nodes: Map<string, WorldNode>;
  addComponent(id: string, name: string, at?: { x: number; y: number }): WorldNode;
  addShape(name: string, box: { x: number; y: number; width: number; height: number }, parent: WorldNode): WorldNode;
  addSection(name: string): WorldNode;
  addCollection(id: string, name: string): WorldNode;
  addColor(collection: WorldNode, id: string, name: string): WorldNode;
  /** Send main a message and wait for the first reply of one of `replies`. */
  ask(message: Record<string, unknown>, ...replies: string[]): Promise<any>;
  docs(): WorldNode[];
}

const detach = (node: WorldNode): void => {
  const siblings = node.parent?.children;
  if (siblings) siblings.splice(siblings.indexOf(node), 1);
  node.parent = null;
};

/** Install a fresh document as `globalThis.figma`. Import main.ts after this. */
export function installWorld(): World {
  let nextId = 0;
  const nodes = new Map<string, WorldNode>();
  const posted: World['posted'] = [];
  const collections: WorldNode[] = [];
  const variables: WorldNode[] = [];
  const store = new Map<string, unknown>();

  const adopt = (node: WorldNode, parent: WorldNode): void => {
    for (let up = parent; up; up = up.parent) {
      if (up === node) throw new Error('Cannot move a node into itself');
    }
    if (node.parent) detach(node);
    node.parent = parent;
    parent.children.push(node);
  };
  const forget = (node: WorldNode): void => {
    for (const child of node.children ?? []) forget(child);
    nodes.delete(node.id);
    node.removed = true;
  };
  const pluginData = (): Pick<WorldNode, string> => {
    const data: Record<string, string> = {};
    return {
      getPluginData: (key: string) => data[key] ?? '',
      setPluginData: (key: string, value: string) => { data[key] = value; },
    };
  };
  /** Where a node sits on the page, through its parents. */
  const absolute = (node: WorldNode): { x: number; y: number } => {
    let x = 0;
    let y = 0;
    for (let up = node; up && up.type !== 'PAGE'; up = up.parent) { x += up.x ?? 0; y += up.y ?? 0; }
    return { x, y };
  };
  const equip = (node: WorldNode, parent: WorldNode, id = `9:${++nextId}`): WorldNode => {
    node.id = id;
    nodes.set(id, node);
    if (!node.getPluginData) Object.assign(node, pluginData());
    if (node.children) {
      node.appendChild = (child: WorldNode) => adopt(child, node);
      node.insertChild = (index: number, child: WorldNode) => {
        adopt(child, node);
        node.children.splice(index, 0, node.children.pop());
      };
      node.findAllWithCriteria = ({ types }: { types?: string[] }) => {
        if (!types) throw new Error('figmaWorld: only a search by type is modelled');
        const found: WorldNode[] = [];
        const visit = (n: WorldNode): void => {
          for (const child of n.children ?? []) {
            if (types.includes(child.type)) found.push(child);
            visit(child);
          }
        };
        visit(node);
        return found;
      };
    }
    node.remove = () => { detach(node); forget(node); };
    Object.defineProperty(node, 'absoluteBoundingBox', {
      configurable: true,
      get() {
        // A hugging frame's width is not modelled, and Figma answers null too.
        try { return { ...absolute(node), width: node.width, height: node.height }; } catch { return null; }
      },
    });
    Object.defineProperty(node, 'absoluteTransform', {
      configurable: true, get() { const at = absolute(node); return [[1, 0, at.x], [0, 1, at.y]]; },
    });
    adopt(node, parent);
    return node;
  };
  const shape = (type: string): WorldNode => {
    const node: WorldNode = { type, name: '', x: 0, y: 0, width: 0, height: 0, effects: [], fills: [], strokes: [] };
    node.resize = (w: number, h: number) => { node.width = w; node.height = h; };
    return node;
  };

  const root: WorldNode = { type: 'DOCUMENT', id: '0:0', name: 'File', parent: null, children: [], ...pluginData() };
  const page: WorldNode = {
    type: 'PAGE', id: '0:1', name: 'Page 1', parent: root, children: [], selection: [],
    on() {}, off() {}, async loadAsync() {}, findAllWithCriteria: () => [],
  };
  page.appendChild = (child: WorldNode) => adopt(child, page);
  root.children.push(page);
  nodes.set(page.id, page);

  (globalThis as any).figma = {
    root, currentPage: page, mixed: Symbol('mixed'), fileKey: undefined, currentUser: { id: 'u1' },
    viewport: { center: { x: 0, y: 0 }, scrollAndZoomIntoView() {} },
    ui: { postMessage: (m: World['posted'][number]) => { posted.push(m); }, onmessage: null },
    showUI() {}, on() {}, commitUndo() {},
    notify: (message: string) => { posted.push({ type: 'toast', message }); },
    clientStorage: {
      getAsync: async (key: string) => store.get(key),
      setAsync: async (key: string, value: unknown) => { store.set(key, value); },
      deleteAsync: async (key: string) => { store.delete(key); },
    },
    setCurrentPageAsync: async () => {},
    getNodeByIdAsync: async (id: string) => nodes.get(id) ?? null,
    getStyleByIdAsync: async () => null,
    getLocalTextStylesAsync: async () => [],
    getLocalEffectStylesAsync: async () => [],
    variables: {
      getLocalVariableCollectionsAsync: async () => collections,
      getLocalVariablesAsync: async () => variables,
      getVariableByIdAsync: async (id: string) => variables.find((v) => v.id === id) ?? null,
      getVariableCollectionByIdAsync: async (id: string) => collections.find((c) => c.id === id) ?? null,
    },
    createFrame: () => equip(new FakeFrame(), page),
    createText: () => equip(new FakeText(), page),
    createSection: () => equip(new FakeSection(), page),
    createRectangle: () => equip(shape('RECTANGLE'), page),
    createVector: () => equip({ ...shape('VECTOR'), vectorPaths: [] }, page),
    loadFontAsync: async () => {},
    base64Decode: () => new Uint8Array([0]),
    createImage: () => ({ hash: 'h', getSizeAsync: async () => ({ width: 1, height: 1 }) }),
  };

  return {
    page, posted, nodes,
    addComponent: (id, name, at = { x: 0, y: 0 }) => equip({
      ...shape('COMPONENT'), name, ...at, width: 100, height: 40, visible: true, key: `key-${id}`,
      description: '', documentationLinks: [], children: [], componentPropertyDefinitions: {},
      // Instances need a layout engine; the builders draw without one.
      createInstance() { throw new Error('figmaWorld: no instances'); },
    }, page, id),
    addShape: (name, box, parent) => equip({ ...shape('RECTANGLE'), name, ...box }, parent),
    addSection: (name) => equip(Object.assign(new FakeSection(), { name, width: 400, height: 300 }), page),
    addCollection: (id, name) => {
      const collection = {
        id, name, modes: [{ modeId: 'm1', name: 'Mode 1' }], defaultModeId: 'm1', variableIds: [] as string[],
        hiddenFromPublishing: false, remote: false, getPublishStatusAsync: async () => 'CURRENT',
      };
      collections.push(collection);
      return collection;
    },
    addColor: (collection, id, name) => {
      const variable = {
        id, name, resolvedType: 'COLOR', description: '', variableCollectionId: collection.id, codeSyntax: {},
        valuesByMode: { m1: { r: 1, g: 0, b: 0, a: 1 } }, scopes: [], remote: false, hiddenFromPublishing: false,
        getPublishStatusAsync: async () => 'CURRENT',
      };
      variables.push(variable);
      collection.variableIds.push(id);
      return variable;
    },
    ask: async (message, ...replies) => {
      const from = posted.length;
      (globalThis as any).figma.ui.onmessage(message);
      const deadline = Date.now() + 4000;
      for (;;) {
        const reply = posted.slice(from).find((m) => replies.includes(m.type));
        if (reply) return reply;
        if (Date.now() > deadline) {
          throw new Error(`No ${replies.join(' or ')} after ${String(message.type)}. Got: ${posted.slice(from).map((m) => m.type).join(', ')}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
    docs: () => page.children.filter((n: WorldNode) => n.type === 'SECTION' && n.getPluginData('specLayerDoc') !== ''),
  };
}

/** Every text under `node`, in tree order. */
export function textsIn(node: WorldNode): string[] {
  if (node.type === 'TEXT') return [node.characters];
  return (node.children ?? []).flatMap((child: WorldNode) => textsIn(child));
}

/** Every node under `node` that `match` accepts. */
export function findIn(node: WorldNode, match: (n: WorldNode) => boolean): WorldNode[] {
  return [...(match(node) ? [node] : []), ...(node.children ?? []).flatMap((child: WorldNode) => findIn(child, match))];
}

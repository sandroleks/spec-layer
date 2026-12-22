// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** The Component screen's button, on the real UI: what it asks main before it
 *  replaces a doc, and that a No leaves the doc alone. */

type Out = { type: string; [key: string]: unknown };
let outgoing: Out[] = [];
let listeners: Array<[string, EventListenerOrEventListenerObject]> = [];

const dispatch = (pluginMessage: Record<string, unknown>): void => {
  (window.onmessage as ((event: MessageEvent) => void) | null)?.(new MessageEvent('message', { data: { pluginMessage } }));
};
const click = (selector: string): void => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};
const sent = (type: string): Out[] => outgoing.filter((m) => m.type === type);

beforeEach(async () => {
  vi.resetModules();
  outgoing = [];
  listeners = [];
  vi.stubGlobal('__DRIFT_TIMING__', false);
  const add = document.addEventListener.bind(document) as (t: string, l: EventListenerOrEventListenerObject, o?: unknown) => void;
  vi.spyOn(document, 'addEventListener').mockImplementation(((type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
    listeners.push([type, listener]);
    add(type, listener, options);
  }) as typeof document.addEventListener);
  vi.spyOn(window, 'postMessage').mockImplementation(((message: { pluginMessage: Out }) => {
    outgoing.push(message.pluginMessage);
  }) as typeof window.postMessage);

  await import('../src/ui/ui-vnext');
  dispatch({ type: 'aiEnabled', value: false });
  dispatch({ type: 'selection', node: { id: '10:20', name: 'Button', type: 'COMPONENT', visible: true, key: 'k' }, fileKey: 'f' });
  dispatch({ type: 'selectionDoc', nodeId: '10:20', hasDoc: true });
  await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('#sl-create');
    expect(button?.textContent).toContain('Update docs');
    expect(button?.disabled).toBe(false);
  });
  click('#sl-create');
  expect(sent('requestExistingDoc')).toEqual([{ type: 'requestExistingDoc', nodeId: '10:20' }]);
  expect(sent('renderDocFrame')).toEqual([]);
});
afterEach(() => {
  for (const [type, listener] of listeners) document.removeEventListener(type, listener);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const reply = (selfEdited: boolean): void => dispatch({
  type: 'existingDoc', nodeId: '10:20',
  doc: { docId: '9:1', selfEdited, prose: { v: 2, pointer: ['My own words.'], authored: ['pointer'] }, personKeys: ['pointer'], fingerprint: 'fp' },
});

it('sends the words already in the doc, and which doc they came from', async () => {
  reply(false);
  await vi.waitFor(() => { expect(sent('renderDocFrame')).toHaveLength(1); });
  expect(sent('renderDocFrame')[0]).toMatchObject({ replaces: { docId: '9:1', fingerprint: 'fp' }, prose: { pointer: ['My own words.'] } });
  expect(document.querySelector('[data-confirm-dialog]')).toBeNull();
});

it('asks about hand edits first, and builds nothing on Cancel', async () => {
  reply(true);
  await vi.waitFor(() => { expect(document.querySelector('[data-confirm-dialog]')).not.toBeNull(); });
  expect(document.querySelector('[data-confirm-dialog]')?.textContent).toContain('Your text in the writing sections is kept.');
  click('[data-confirm-cancel]');
  await vi.waitFor(() => { expect(document.querySelector<HTMLButtonElement>('#sl-create')?.disabled).toBe(false); });
  expect(sent('renderDocFrame')).toEqual([]);
  expect(sent('notify').at(-1)).toMatchObject({ message: 'Update canceled. Your edits were kept.' });
});

it('shows why when the doc could not be read, and builds nothing', async () => {
  dispatch({ type: 'existingDocError', nodeId: '10:20', message: 'unreadable' });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain('Couldn’t read this component’s current docs, so nothing was changed. Try again. (unreadable)');
  });
  expect(sent('renderDocFrame')).toEqual([]);
});

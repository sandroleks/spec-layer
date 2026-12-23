// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** The real UI at launch: how many plan checks it sends and under whom, and
 *  which usage events an open and a move between screens put on the wire. */

type Call = { url: string; headers: Record<string, string>; body: string };
let calls: Call[] = [];
let listeners: Array<[string, EventListenerOrEventListenerObject]> = [];

const INSTALL = `inst_${'0123456789abcdef'.repeat(2)}`;
// Built at runtime: the shape of a license key, never one that was issued.
const KEY = ['0'.repeat(8), '0'.repeat(4), '4000', '8000', '0'.repeat(12)].join('-');

const dispatch = (pluginMessage: Record<string, unknown>): void => {
  (window.onmessage as ((event: MessageEvent) => void) | null)?.(new MessageEvent('message', { data: { pluginMessage } }));
};
const view = (name: string): void => {
  document.querySelector<HTMLElement>(`[data-view="${name}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};
const quotaCalls = (): Call[] => calls.filter((c) => c.url.endsWith('/v1/quota'));
const events = (): Array<Record<string, unknown>> => calls
  .filter((c) => c.url.endsWith('/v1/events'))
  .flatMap((c) => (JSON.parse(c.body) as { events: Array<Record<string, unknown>> }).events);

beforeEach(async () => {
  vi.resetModules();
  calls = [];
  listeners = [];
  vi.stubGlobal('__DRIFT_TIMING__', false);
  vi.stubGlobal('__PLUGIN_VERSION__', '7.1.0');
  const add = document.addEventListener.bind(document) as (t: string, l: EventListenerOrEventListenerObject, o?: unknown) => void;
  vi.spyOn(document, 'addEventListener').mockImplementation(((type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
    listeners.push([type, listener]);
    add(type, listener, options);
  }) as typeof document.addEventListener);
  vi.spyOn(window, 'postMessage').mockImplementation((() => {}) as typeof window.postMessage);
  vi.spyOn(window, 'fetch').mockImplementation((async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
    return new Response(JSON.stringify({ tier: 'pro', used: 0, limit: null, remaining: null, resetsAt: '' }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof window.fetch);
  await import('../src/ui/ui-vnext');
});
afterEach(() => {
  for (const [type, listener] of listeners) document.removeEventListener(type, listener);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('checks the plan once at launch, with the saved key and never as a free user first', async () => {
  dispatch({ type: 'userInfo', userId: '1234567890' });
  expect(quotaCalls()).toHaveLength(0);
  dispatch({ type: 'licenseKey', value: KEY, instanceId: 'instance' });
  await vi.waitFor(() => expect(quotaCalls()).toHaveLength(1));
  expect(quotaCalls()[0].headers.Authorization).toBe(`Bearer ${KEY}:instance`);
});

it('checks a free plan once too', async () => {
  dispatch({ type: 'licenseKey', value: null, instanceId: null });
  dispatch({ type: 'userInfo', userId: '1234567890' });
  await vi.waitFor(() => expect(quotaCalls()).toHaveLength(1));
  expect(quotaCalls()[0].headers['X-Figma-User']).toBe('1234567890');
});

it('says whether an open is this install’s first', () => {
  dispatch({ type: 'usageData', enabled: true, installId: null });
  window.dispatchEvent(new Event('pagehide'));
  expect(events()).toEqual([{ name: 'plugin_opened', detail: 'first' }]);
});

it('counts each arrival on a screen once, and no reselection', () => {
  dispatch({ type: 'usageData', enabled: true, installId: INSTALL });
  view('settings');
  view('settings');
  view('component');
  window.dispatchEvent(new Event('pagehide'));
  expect(events()).toEqual([
    { name: 'plugin_opened', detail: 'repeat' },
    { name: 'screen_opened', kind: 'settings' },
    { name: 'screen_opened', kind: 'component' },
  ]);
});

it('sends nothing for an open while the switch is off', () => {
  dispatch({ type: 'usageData', enabled: false, installId: null });
  view('settings');
  window.dispatchEvent(new Event('pagehide'));
  expect(events()).toEqual([]);
});

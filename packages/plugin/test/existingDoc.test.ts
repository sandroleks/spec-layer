import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readExistingDoc, resolveExistingDoc } from '../src/ui/existingDoc';
import type { ExistingDoc } from '../src/messages';

const doc: ExistingDoc = { docId: '9:1', selfEdited: false, prose: null, personKeys: [], fingerprint: 'fp' };
let sent: unknown[];
beforeEach(() => {
  sent = [];
  vi.stubGlobal('parent', { postMessage: (m: { pluginMessage: unknown }) => { sent.push(m.pluginMessage); } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('readExistingDoc', () => {
  it('asks main about the component and answers with its doc', async () => {
    const read = readExistingDoc('1:1');
    expect(sent).toEqual([{ type: 'requestExistingDoc', nodeId: '1:1' }]);
    resolveExistingDoc({ type: 'existingDoc', nodeId: '1:1', doc });
    expect(await read).toEqual(doc);
  });

  it('ignores a reply about another component', async () => {
    const read = readExistingDoc('1:1');
    resolveExistingDoc({ type: 'existingDoc', nodeId: '2:2', doc: null });
    resolveExistingDoc({ type: 'existingDoc', nodeId: '1:1', doc });
    expect(await read).toEqual(doc);
  });

  it('never reads silence as "no doc"', async () => {
    vi.useFakeTimers();
    const read = readExistingDoc('1:1');
    const outcome = expect(read).rejects.toThrow('Figma did not answer');
    await vi.advanceTimersByTimeAsync(60_000);
    await outcome;
  });
});

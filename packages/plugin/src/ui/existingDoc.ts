/**
 * What the selected component's current doc holds, read from the canvas when
 * the main button is pressed. Update docs replaces that doc, so the build has
 * to know what a person wrote in it first.
 */
import type { ExistingDoc, MainToUi } from '../messages';
import { send } from './actions';

/** What a build asks before it replaces a doc. `read` rejects when the doc
 *  could not be read; the build must then change nothing. */
export interface DocOnCanvas {
  read(nodeId: string): Promise<ExistingDoc | null>;
  /** The hand-edit confirm; false keeps the doc as it is. */
  confirmEdits(): Promise<boolean>;
}

type Reply = Extract<MainToUi, { type: 'existingDoc' | 'existingDocError' }>;

/** Long, because main may be mid-scan on a large file. It rejects rather than
 *  resolving null: "no answer" must never read as "no doc". */
const TIMEOUT_MS = 60_000;

let pending: { nodeId: string; settle(reply: Reply | null): void } | null = null;

/** Called for main's reply. One for another component is ignored. */
export function resolveExistingDoc(reply: Reply): void {
  if (pending?.nodeId === reply.nodeId) pending.settle(reply);
}

export function readExistingDoc(nodeId: string): Promise<ExistingDoc | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => pending?.settle(null), TIMEOUT_MS);
    pending = {
      nodeId,
      settle(reply) {
        clearTimeout(timer);
        pending = null;
        if (reply?.type === 'existingDoc') resolve(reply.doc);
        else reject(new Error(reply?.message ?? 'Figma did not answer'));
      },
    };
    send({ type: 'requestExistingDoc', nodeId });
  });
}

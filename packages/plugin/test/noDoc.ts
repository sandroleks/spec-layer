import type { DocOnCanvas } from '../src/ui/existingDoc';

/** For a build of a component that has no doc yet. */
export const noDoc: DocOnCanvas = {
  read: async () => null,
  confirmEdits: async () => { throw new Error('there is no doc to confirm'); },
};

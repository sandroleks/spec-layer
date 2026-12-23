import { describe, expect, it, vi } from 'vitest';
import { createIdentityGate } from '../src/ui/viewModel/identityGate';

describe('identity gate', () => {
  it('holds the first plan check until the user and the saved key have both arrived, in either order', () => {
    for (const order of [['user', 'license'], ['license', 'user']] as const) {
      const check = vi.fn();
      const arrived = createIdentityGate(check);
      arrived(order[0]);
      expect(check).not.toHaveBeenCalled();
      arrived(order[1]);
      expect(check).toHaveBeenCalledTimes(1);
    }
  });

  it('does not open on the same half reported twice', () => {
    const check = vi.fn();
    const arrived = createIdentityGate(check);
    arrived('user');
    arrived('user');
    expect(check).not.toHaveBeenCalled();
  });

  it('checks again on every later report', () => {
    const check = vi.fn();
    const arrived = createIdentityGate(check);
    arrived('user');
    arrived('license');
    arrived('license');
    expect(check).toHaveBeenCalledTimes(2);
  });
});

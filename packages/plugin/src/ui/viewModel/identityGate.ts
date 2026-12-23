/**
 * Holds the first plan check until main has reported both halves of who is
 * asking: the Figma user and the saved license key. They arrive as two
 * messages, and a check sent after the first alone asked the proxy as a free
 * user, so every open by a Pro user was counted as a free caller too and
 * every free open was counted twice.
 */
export type IdentityHalf = 'user' | 'license';

/** Call the result as each half arrives. `check` runs once both have, and again on any later report. */
export function createIdentityGate(check: () => void): (half: IdentityHalf) => void {
  const seen = new Set<IdentityHalf>();
  return (half) => {
    seen.add(half);
    if (seen.size === 2) check();
  };
}

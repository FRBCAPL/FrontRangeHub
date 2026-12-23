/**
 * Shared access check for Play Pool harness routes (no React).
 * Ordinary production players must not reach test-only fixtures.
 */
export function canAccessPlayPoolHarness(canAdmin) {
  return Boolean(import.meta.env?.DEV) || Boolean(canAdmin);
}

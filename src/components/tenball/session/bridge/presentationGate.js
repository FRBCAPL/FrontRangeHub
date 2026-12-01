/**
 * Phase 4F.4 — presentation gate timings aligned with shipping splashDuration.
 * AI must not stroke while foul/win splash would still be visible.
 *
 * Keep in sync with SimplePoolGame:
 *   splashDuration = (tone) => (tone === 'win' ? 5000 : 3000)
 */
export const PRESENTATION_GATE_VERSION = '4f.4';

/** Matches SimplePoolGame splashDuration('foul'|'warn') */
export const SPLASH_FOUL_MS = 3000;
/** Matches SimplePoolGame splashDuration('win') */
export const SPLASH_WIN_MS = 5000;
/** Short default for non-splash presentation edges */
export const SPLASH_DEFAULT_GATE_MS = 800;

/**
 * @param {string} planKind
 * @returns {number} ms to block AI after emitting this presentation plan
 */
export function gateMsForPresentationPlan(planKind) {
  switch (planKind) {
    case 'foul':
    case 'warning':
      return SPLASH_FOUL_MS;
    case 'game-terminal':
    case 'game-complete':
    case 'match-complete':
      return SPLASH_WIN_MS;
    default:
      return SPLASH_DEFAULT_GATE_MS;
  }
}

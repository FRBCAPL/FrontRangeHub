/**
 * Phase 4F.2 presentation bridge — isolated from production SimplePoolGame.
 */
export {
  createPresentationBridge,
  PRESENTATION_BRIDGE_VERSION
} from './createPresentationBridge.js';

export {
  createRenderProjection,
  RENDER_PROJECTION_VERSION
} from './renderProjection.js';

export {
  createGameplayProjection,
  GAMEPLAY_PROJECTION_VERSION
} from './gameplayProjection.js';

export {
  mapEventToPresentation,
  EVENT_PRESENTATION_VERSION
} from './eventPresentation.js';

export {
  previewCuePlacement,
  BIH_PREVIEW_VERSION
} from './bihPreview.js';

export {
  createAnimationScheduler,
  ANIMATION_SCHEDULER_VERSION
} from './animationScheduler.js';

export {
  describePresentationInventory,
  PRESENTATION_INVENTORY_VERSION
} from './presentationInventory.js';

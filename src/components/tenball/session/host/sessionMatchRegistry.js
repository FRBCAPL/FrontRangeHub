/**
 * Compatibility re-exports — registry lives on createSessionMatchRuntime.js
 * so Play Pool does not depend on a separate new module graph edge.
 */
export {
  SESSION_MATCH_REGISTRY_VERSION,
  acquireSessionMount,
  releaseSessionMount,
  hasSessionMount,
  _resetSessionMountRegistryForTests
} from './createSessionMatchRuntime.js';

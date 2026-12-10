import { useEffect, useRef } from 'react';
import { openBackLayer, releaseBackLayer } from '../utils/backLayers.js';

/**
 * While `active`, the browser Back button calls `onBack` instead of leaving the page.
 * Pass `onBackRequest` to keep the layer open and ask first (e.g. "Leave this game?").
 */
export default function useBackClose(active, onBack, { onBackRequest } = {}) {
  const handlersRef = useRef({ onBack, onBackRequest });
  handlersRef.current = { onBack, onBackRequest };

  useEffect(() => {
    if (!active) return undefined;
    const layer = openBackLayer({
      onBack: () => handlersRef.current.onBack?.(),
      shouldIntercept: () => typeof handlersRef.current.onBackRequest === 'function',
      onBackRequest: () => handlersRef.current.onBackRequest?.()
    });
    return () => releaseBackLayer(layer);
  }, [active]);
}

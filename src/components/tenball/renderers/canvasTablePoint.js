import { TABLE_WIDTH } from '../constants.js';

/**
 * Classic and Enhanced pointer mapping. The canvas rectangle is the felt.
 * Keep this identical to the previous inline SimplePoolGame conversion.
 */
export function canvasTablePoint(event, canvas) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return null;
  const scale = rect.width / TABLE_WIDTH;
  return {
    x: (event.clientX - rect.left) / scale,
    y: (event.clientY - rect.top) / scale
  };
}

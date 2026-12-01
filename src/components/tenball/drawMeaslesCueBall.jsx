/**
 * Plain white cue ball for the table canvas.
 * (Measles / red-dot experiments removed — kept looking bad at this size.)
 */

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number }} ball
 * @param {number} radius
 */
export function drawMeaslesCueBall(ctx, ball, radius) {
  if (!ctx || !ball || !(radius > 0)) return;

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.ellipse(1.1, radius * 0.72, radius * 0.72, radius * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#999';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Soft highlight so it reads as a ball, not a flat disc.
  ctx.beginPath();
  ctx.arc(-radius * 0.32, -radius * 0.32, radius * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fill();

  ctx.restore();
}

import { useLayoutEffect } from 'react';

/**
 * Pad the live game panel on the left so the felt sits at screen center, using only
 * spare side space (never shrinks the table). Reads `--spg-need-w` from SimplePoolGame's
 * play cluster: the width the rails + height-limited felt actually need.
 */
export default function useCenterLiveTable(ref, { enabled = true } = {}) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!enabled) {
      el.style.paddingLeft = '';
      return undefined;
    }
    let frame = 0;
    const apply = () => {
      frame = 0;
      const cluster = el.querySelector('[style*="--spg-need-w"]');
      const needW = cluster ? parseFloat(cluster.style.getPropertyValue('--spg-need-w')) : NaN;
      if (!Number.isFinite(needW)) return;
      const rect = el.getBoundingClientRect();
      const screenCenter = document.documentElement.clientWidth / 2;
      // Felt center = left + (width + padLeft) / 2 because the cluster is symmetric.
      const centered = 2 * (screenCenter - rect.left) - rect.width;
      const maxPad = rect.width - needW;
      const pad = Math.round(Math.max(0, Math.min(centered, maxPad)));
      const cur = parseFloat(el.style.paddingLeft) || 0;
      if (Math.abs(pad - cur) > 1) el.style.paddingLeft = `${pad}px`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    schedule();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', schedule);
      el.style.paddingLeft = '';
    };
  }, [ref, enabled]);
}

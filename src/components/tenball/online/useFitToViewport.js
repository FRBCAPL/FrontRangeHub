import { useLayoutEffect } from 'react';

/**
 * Give `ref` an explicit height = viewport height below its top edge, so the
 * live table (which sizes the felt from its row) fits without page scrolling.
 *
 * Never force taller than the remaining viewport — a minHeight floor that
 * exceeds leftover space was pushing the table under the scoreboard on phones.
 */
/** `refitKey`: change it when content above `ref` grows or shrinks so the height is re-measured. */
export default function useFitToViewport(ref, { enabled = true, bottomGap = 16, minHeight = 420, refitKey = null } = {}) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!enabled) {
      el.style.height = '';
      return undefined;
    }
    const fit = () => {
      // getBoundingClientRect is viewport-relative; do not add scrollY here.
      const top = el.getBoundingClientRect().top;
      const remaining = Math.floor(window.innerHeight - top - bottomGap);
      // Use minHeight only when the viewport actually has that much room.
      const height = remaining >= minHeight
        ? remaining
        : Math.max(120, remaining);
      el.style.height = `${height}px`;
      // Beat CSS `max-height: 100%` which would otherwise re-collapse to a short parent.
      el.style.maxHeight = `${height}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
      el.style.height = '';
      el.style.maxHeight = '';
    };
  }, [ref, enabled, bottomGap, minHeight, refitKey]);
}

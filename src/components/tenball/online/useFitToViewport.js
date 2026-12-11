import { useLayoutEffect } from 'react';

/**
 * Give `ref` an explicit height = viewport height below its top edge, so the
 * live table (which sizes the felt from its row) fits without page scrolling.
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
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = Math.max(minHeight, Math.floor(window.innerHeight - top - bottomGap));
      el.style.height = `${h}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      el.style.height = '';
    };
  }, [ref, enabled, bottomGap, minHeight, refitKey]);
}

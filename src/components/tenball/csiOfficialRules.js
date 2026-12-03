/**
 * Official CSI rulebook links (hosted by CueSports International).
 * `page` = printed TOC page; `pdfPage` = viewer page (this edition: printed + 1).
 * The in-app viewer streams CSI’s PDF (CORS *) and opens at `pdfPage`.
 */
export const CSI_RULES_PAGE =
  'https://www.playcsipool.com/bcapl-rules.html';

export const CSI_RULES_PDF =
  'https://www.playcsipool.com/uploads/7/3/5/9/7359673/official_rules_of_csi__08122025.pdf';

/** @type {Record<string, { section: string, title: string, page: number, pdfPage: number, alsoGeneral?: boolean }>} */
export const CSI_GAME_SECTIONS = {
  eightball: {
    section: '§2',
    title: '8-Ball',
    page: 42,
    pdfPage: 43,
    alsoGeneral: true
  },
  nineball: {
    section: '§3',
    title: '9-Ball',
    page: 46,
    pdfPage: 47,
    alsoGeneral: true
  },
  tenball: {
    section: '§4',
    title: '10-Ball',
    page: 49,
    pdfPage: 50,
    alsoGeneral: true
  },
  onepocket: {
    section: '§5',
    title: 'One Pocket',
    page: 52,
    pdfPage: 53,
    alsoGeneral: true
  },
  straightpool: {
    section: '§6',
    title: '14.1 Continuous',
    page: 55,
    pdfPage: 56,
    alsoGeneral: true
  }
};

export function csiSectionHint(section) {
  if (!section) return 'Official CSI Rules';
  return `CSI ${section.section} — ${section.title} (printed p. ${section.page})`;
}

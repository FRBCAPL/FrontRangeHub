/**
 * Short, distinguishable labels for the phone compact scoreboard.
 * Prefers last names when unique (e.g. Host vs Guest), then first+last initial,
 * then initials, then seat-tagged fallbacks — so long similar prefixes do not
 * both ellipsize to "Phone Test…".
 */

function fold(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function words(name) {
  return String(name || '').trim().split(/\s+/).filter(Boolean);
}

function lastWord(name) {
  const w = words(name);
  return w.length ? w[w.length - 1] : '';
}

function firstLastInitial(name) {
  const w = words(name);
  if (!w.length) return '';
  if (w.length === 1) return w[0];
  return `${w[0]} ${w[w.length - 1][0]}.`;
}

function initials(name) {
  const w = words(name);
  if (!w.length) return '';
  if (w.length === 1) return w[0].slice(0, 3);
  return w.map((p) => p[0]).join('').toUpperCase();
}

function fits(a, b, maxLen) {
  return a && b && fold(a) !== fold(b) && a.length <= maxLen && b.length <= maxLen;
}

/**
 * @param {string} name1
 * @param {string} name2
 * @param {{ maxLen?: number }} [opts]
 * @returns {[string, string]}
 */
export function compactPlayerLabels(name1, name2, opts = {}) {
  const maxLen = Number(opts.maxLen) > 0 ? Number(opts.maxLen) : 12;
  const full1 = String(name1 || '').trim() || 'Player 1';
  const full2 = String(name2 || '').trim() || 'Player 2';

  const attempts = [
    [lastWord(full1), lastWord(full2)],
    [firstLastInitial(full1), firstLastInitial(full2)],
    [initials(full1), initials(full2)],
    [words(full1)[0] || full1, words(full2)[0] || full2]
  ];

  for (const [a, b] of attempts) {
    if (fits(a, b, maxLen)) return [a, b];
  }

  // Last resort: keep short unique tags with seat numbers.
  const clip = (s, n) => (s.length <= n ? s : `${s.slice(0, Math.max(1, n - 1))}…`);
  let a = clip(lastWord(full1) || full1, Math.max(4, maxLen - 2));
  let b = clip(lastWord(full2) || full2, Math.max(4, maxLen - 2));
  if (fold(a) === fold(b)) {
    a = `P1 ${a}`.trim();
    b = `P2 ${b}`.trim();
  }
  return [clip(a, maxLen), clip(b, maxLen)];
}

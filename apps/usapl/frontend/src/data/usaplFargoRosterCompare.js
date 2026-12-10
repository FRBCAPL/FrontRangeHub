function fold(name) {
  return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Name key tolerant of case, accents, spacing and punctuation ("O'Neil, Jr" ~ "oneil jr"). */
export function playerCompareKey(name) {
  return fold(name).replace(/[^a-z0-9]/g, '');
}

function nameTokens(name) {
  return fold(name).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
}

function editDistance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Allowed typos for a word: none under 4 letters, 1 under 7, else 2. */
function typoBudget(a, b) {
  const len = Math.min(a.length, b.length);
  if (len < 4) return 0;
  return len < 7 ? 1 : 2;
}

function closeWord(a, b) {
  return editDistance(a, b) <= typoBudget(a, b);
}

function firstNamesAgree(a, b) {
  if (a === b || closeWord(a, b)) return true;
  if (a[0] !== b[0]) return false;
  return a.length === 1 || b.length === 1 || a.startsWith(b.slice(0, 3)) || b.startsWith(a.slice(0, 3));
}

function looseMatch(a, b) {
  if (a.length < 2 || b.length < 2) return false;
  const lastA = a[a.length - 1];
  const lastB = b[b.length - 1];
  if (lastA === lastB) {
    const [small, big] = a.length <= b.length ? [a, b] : [b, a];
    if (small.every((t) => big.includes(t))) return true;
    return firstNamesAgree(a[0], b[0]);
  }
  if (closeWord(lastA, lastB) && firstNamesAgree(a[0], b[0])) return true;
  const keyA = a.join('');
  const keyB = b.join('');
  return Math.min(keyA.length, keyB.length) >= 8 && editDistance(keyA, keyB) <= 2;
}

/**
 * Returns `(name) => boolean`: is this player on the posted roster?
 * Exact match ignoring case/accents/punctuation first; otherwise:
 * - same last name plus all name parts shared ("Dee Crosby" ~ "William Dee Crosby") or an agreeing
 *   first name (initial, nickname prefix "Andy"/"Andrew", or a typo);
 * - last name off by a letter or two with a matching first name ("Andrew Antenola" ~ "Andrew Antonela");
 * - whole name off by at most two letters ("Eric De Busk" ~ "Eric Debusk").
 */
export function postedRosterMatcher(postedPlayers) {
  const players = (postedPlayers || []).map((p) => p?.name).filter(Boolean);
  const exact = new Set(players.map(playerCompareKey));
  const tokens = players.map(nameTokens);
  return (name) => {
    if (exact.has(playerCompareKey(name))) return true;
    const mine = nameTokens(name);
    return tokens.some((t) => looseMatch(mine, t));
  };
}

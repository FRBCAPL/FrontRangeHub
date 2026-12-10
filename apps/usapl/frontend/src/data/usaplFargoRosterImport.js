import { parseUsaplFormat } from './usaplFormat.js';
import { USAPL_FARGO_DIVISION_IDS, parseUsaplFargoIds } from './usaplPublicReports.js';

/** Weeks in one discipline needed for Vegas Cup eligibility (and, in the latest session, core). */
export const USAPL_VEGAS_MIN_WEEKS = 8;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text) {
  return String(text || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

function cellText(cellHtml) {
  return decode(cellHtml.replace(/<[^>]+>/g, ' '));
}

function attr(tagHtml, name) {
  const m = tagHtml.match(new RegExp(`${name}="([^"]*)"`, 'i'));
  return m ? decode(m[1]) : null;
}

/**
 * Parses FargoRate's "Player Standings by Team" report HTML into
 * [{ team, players: [{ name, weeks }] }]. Column positions come from the header,
 * so a reordered report still parses.
 */
export function parseFargoTeamRosters(html) {
  const source = String(html || '');
  const headers = [...source.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => cellText(m[1]).toUpperCase());
  const nameCol = headers.indexOf('NAME');
  const weeksCol = headers.indexOf('WKS');
  if (nameCol < 0 || weeksCol < 0) return [];

  const teams = [];
  let current = null;
  for (const row of source.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[2].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
    if (!cells.length) continue;
    if (/subtitle-row/i.test(row[1]) || (cells.length === 1 && /subtitle/i.test(cells[0][1]))) {
      current = { team: cellText(cells[0][2]), players: [] };
      if (current.team) teams.push(current);
      continue;
    }
    if (!current || cells.length <= Math.max(nameCol, weeksCol)) continue;
    const nameCell = cells[nameCol];
    const weeksCell = cells[weeksCol];
    const name = attr(nameCell[1], 'data-value') || cellText(nameCell[2]);
    const weeks = Number(attr(weeksCell[1], 'data-value') ?? cellText(weeksCell[2]));
    if (name) current.players.push({ name, weeks: Number.isFinite(weeks) ? weeks : 0 });
  }
  return teams;
}

/** "Crosby, William Dee" -> "William Dee Crosby". */
export function fargoNameToDisplay(name) {
  const raw = String(name || '').trim();
  const comma = raw.indexOf(',');
  if (comma < 0) return raw;
  const last = raw.slice(0, comma).trim();
  const first = raw.slice(comma + 1).trim();
  return [first, last].filter(Boolean).join(' ');
}

/** Loose team-name key: ignores case, spacing and punctuation ("Drew's Qrew" = "Drews Qrew"). */
export function fargoTeamKey(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function matchFargoTeam(teams, teamName) {
  const key = fargoTeamKey(teamName);
  if (!key) return null;
  return (teams || []).find((t) => fargoTeamKey(t.team) === key) || null;
}

function disciplineOf(format) {
  const text = String(format || '');
  if (/10/.test(text)) return '10';
  if (/8/.test(text)) return '8';
  return null;
}

/**
 * FargoRate reports for a division, in format order: [{ id, discipline: '8' | '10' | null, label }].
 * Unlike the public stats view this includes past divisions, for importing earlier sessions.
 */
export function divisionFargoReports(division) {
  const custom = parseUsaplFargoIds(division?.fargoDivisionId);
  const ids = custom.length ? custom : parseUsaplFargoIds(USAPL_FARGO_DIVISION_IDS[division?.id]);
  if (!ids.length) return [];
  const parsed = parseUsaplFormat(division?.format);
  const formats = parsed.playType === 'double'
    ? [parsed.formatA === 'Other' ? parsed.formatOtherA : parsed.formatA,
      parsed.formatB === 'Other' ? parsed.formatOtherB : parsed.formatB]
    : [parsed.formatA === 'Other' ? parsed.formatOtherA : parsed.formatA];
  return ids.map((id, i) => {
    const discipline = disciplineOf(formats[i]);
    return { id, discipline, label: discipline ? `${discipline}-ball` : (formats[i] || `Report ${i + 1}`) };
  });
}

/** Discipline from a FargoRate division name: "13863 - Weds 8 Ball" -> '8'; no 8/10 ball -> null. */
export function fargoDivisionDiscipline(name) {
  const text = String(name || '');
  if (/\b10[\s-]*ball\b/i.test(text)) return '10';
  if (/\b8[\s-]*ball\b/i.test(text)) return '8';
  return null;
}

/** FargoRate divisions of one discipline, newest session (highest leading number) first. */
export function fargoDivisionsFor(divisions, discipline) {
  const number = (d) => Number(String(d.name).match(/^\s*(\d+)/)?.[1]) || 0;
  return (divisions || [])
    .filter((d) => fargoDivisionDiscipline(d.name) === discipline)
    .sort((a, b) => number(b) - number(a));
}

/** Lookup reports for the chosen 8-ball / 10-ball FargoRate divisions (either may be blank). */
export function fargoReportsFor(eightId, tenId) {
  return [
    eightId ? { id: eightId, discipline: '8', label: '8-ball' } : null,
    tenId ? { id: tenId, discipline: '10', label: '10-ball' } : null,
  ].filter(Boolean);
}

/** Team names found across a lookup's reports: `lookup = { reports, byId: { [id]: { teams } } }`. */
export function fargoLookupTeamNames(lookup) {
  const names = new Map();
  (lookup?.reports || []).forEach((r) => (lookup.byId[r.id]?.teams || []).forEach((t) => {
    names.set(fargoTeamKey(t.team), t.team);
  }));
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** One team's merged roster from a lookup (see buildFargoRoster). */
export function fargoLookupRoster(lookup, teamName, options) {
  const entries = (lookup?.reports || []).map((r) => ({
    discipline: r.discipline,
    team: matchFargoTeam(lookup.byId[r.id]?.teams, teamName),
  }));
  return buildFargoRoster(entries, options);
}

/** Roster rows as stored on a Vegas Cup roster (drops the weeks detail). */
export function fargoRowsToPlayers(rows) {
  return (rows || []).map(({ name, eightBall, tenBall, coreEightBall, coreTenBall }) => ({
    name, eightBall, tenBall, coreEightBall, coreTenBall,
  }));
}

/**
 * Merges one team's players across the division's disciplines.
 * `entries`: [{ discipline: '8' | '10', team: { players } | null }].
 * Returns [{ name, weeks: { 8?, 10? }, eightBall, tenBall, coreEightBall, coreTenBall }].
 * A discipline is marked eligible at USAPL_VEGAS_MIN_WEEKS weeks in this division;
 * core only when `latestSession` is true. Disciplines without a report are left unmarked.
 */
export function buildFargoRoster(entries, { latestSession = true } = {}) {
  const byKey = new Map();
  (entries || []).forEach(({ discipline, team }) => {
    if (!team || (discipline !== '8' && discipline !== '10')) return;
    team.players.forEach((p) => {
      const name = fargoNameToDisplay(p.name);
      const key = name.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, { name, weeks: {} });
      const row = byKey.get(key);
      row.weeks[discipline] = Math.max(row.weeks[discipline] || 0, p.weeks);
    });
  });
  return [...byKey.values()].map((row) => {
    const eightBall = (row.weeks['8'] || 0) >= USAPL_VEGAS_MIN_WEEKS;
    const tenBall = (row.weeks['10'] || 0) >= USAPL_VEGAS_MIN_WEEKS;
    return {
      ...row,
      eightBall,
      tenBall,
      coreEightBall: latestSession && eightBall,
      coreTenBall: latestSession && tenBall,
    };
  });
}

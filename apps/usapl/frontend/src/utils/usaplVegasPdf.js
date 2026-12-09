/**
 * Vegas Cup seeding + rosters → printable PDF for captains/players.
 * jsPDF loads on demand so it stays out of the main bundle.
 */

import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import {
  USAPL_VEGAS_ROSTER_KEY,
  USAPL_VEGAS_SEED_RULES,
} from '../data/usaplVegasSeedRules.js';

const SWAPS = [
  [/[\u2212\u2013\u2014]/g, '-'],
  [/[\u2018\u2019]/g, "'"],
  [/[\u201C\u201D]/g, '"'],
  [/\u2026/g, '...'],
  [/\u203A/g, '>'],
];

/** Built-in PDF fonts are Latin-1; swap common symbols and drop the rest. */
function pdfText(value) {
  let s = value === null || value === undefined ? '' : String(value);
  SWAPS.forEach(([re, to]) => {
    s = s.replace(re, to);
  });
  return s.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function disciplineCell(eligible, core) {
  if (!eligible) return '-';
  return core ? 'Core' : 'Yes';
}

/**
 * `data` = { champions, eligibleTeams, ineligible, pending, rosters (Map teamKey→roster) }.
 * Champion rows use seed-board fields; eligible rows use { teamName, teamKey }.
 */
function rosterEntries({ champions, eligibleTeams, rosters }) {
  const entries = [];
  champions.forEach((row) => {
    const roster = rosters.get(row.key);
    if (roster?.players?.length) entries.push({ name: row.name, label: `Seed ${row.seedLabel}`, roster });
  });
  eligibleTeams.forEach((team) => {
    const roster = rosters.get(team.teamKey);
    if (roster?.players?.length) entries.push({ name: team.teamName, label: 'Eligible team', roster });
  });
  return entries;
}

async function buildVegasPdf(data) {
  const { champions = [], eligibleTeams = [], ineligible = [], pending = [], rosters = new Map() } = data;
  const [{ jsPDF }, autoTableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = autoTableModule.default || autoTableModule.autoTable;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 32;
  const bottom = pageH - 34;
  const ink = [0, 0, 0];
  const muted = [80, 80, 80];
  const year = USAPL_VEGAS_CUP.year;

  const tableBase = {
    margin: { left: M, right: M, bottom: pageH - bottom },
    theme: 'grid',
    styles: {
      fontSize: 10,
      cellPadding: 3,
      textColor: ink,
      lineColor: [0, 0, 0],
      lineWidth: 0.4,
      overflow: 'linebreak',
    },
    headStyles: { fillColor: false, textColor: ink, fontStyle: 'bold' },
  };

  const sectionTitle = (text, y, x = M) => {
    if (y > bottom - 60) {
      doc.addPage();
      y = M;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...ink);
    doc.text(pdfText(text), x, y);
    return y + 6;
  };

  const paragraph = (texts, y, size = 9.5) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...ink);
    const lineH = size * 1.3;
    texts.forEach((text) => {
      const lines = doc.splitTextToSize(pdfText(text), pageW - M * 2);
      doc.text(lines, M, y);
      y += lineH * lines.length;
    });
    return y;
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...ink);
  doc.text(pdfText(`${year} Vegas Cup Seeding & Rosters`), M, M + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...muted);
  const when = [
    USAPL_VEGAS_CUP.vegasWhen ? `Vegas Cup: ${USAPL_VEGAS_CUP.vegasWhen}` : '',
    [
      USAPL_VEGAS_CUP.vegasStartTime ? `Play starts ${USAPL_VEGAS_CUP.vegasStartTime}` : '',
      USAPL_VEGAS_CUP.vegasDivisionWinnersArrive ? `Division winners be there by ${USAPL_VEGAS_CUP.vegasDivisionWinnersArrive}` : '',
    ].filter(Boolean).join(' · '),
  ].filter(Boolean);
  doc.text(pdfText('Front Range USA Pool League'), M, M + 24);
  when.forEach((line, i) => doc.text(pdfText(line), M, M + 37 + i * 12.5));
  doc.text(pdfText(`Printed ${new Date().toLocaleDateString()}`), pageW - M, M + 8, { align: 'right' });

  // How seeding works
  let y = sectionTitle('How seeding works', M + 37 + when.length * 12.5 + 12);
  y = paragraph(
    USAPL_VEGAS_SEED_RULES.map((rule) => `- ${rule.title}: ${rule.copy}`),
    y + 6
  );
  y += 10;

  // Division champions (left) and eligible teams (right), side by side.
  const compact = { ...tableBase.styles, fontSize: 9.5, cellPadding: 2.5 };
  const sideGap = 16;
  const fullW = pageW - M * 2;
  const leftW = eligibleTeams.length ? fullW * 0.62 : fullW;
  const rightX = M + leftW + sideGap;
  const rightW = fullW - leftW - sideGap;
  const tablesTop = y;

  y = sectionTitle(`Division champions (${champions.length})`, tablesTop);
  autoTable(doc, {
    ...tableBase,
    startY: y,
    tableWidth: leftW,
    margin: { left: M, right: pageW - M - leftW, bottom: pageH - bottom },
    styles: compact,
    head: [['Seed', 'Team', 'Division titles', 'Wins']],
    body: champions.length
      ? champions.map((row) => [
        pdfText(row.seedLabel),
        pdfText(row.name),
        pdfText((row.titles || []).join(', ')),
        String(row.wins ?? ''),
      ])
      : [['', 'Seeds fill in as division winners are posted.', '', '']],
    columnStyles: {
      0: { cellWidth: 32 },
      3: { cellWidth: 32, halign: 'center' },
    },
  });
  const leftEnd = doc.lastAutoTable.finalY;

  let rightEnd = tablesTop;
  if (eligibleTeams.length) {
    const top = sectionTitle(`Eligible teams (${eligibleTeams.length})`, tablesTop, rightX);
    autoTable(doc, {
      ...tableBase,
      startY: top,
      tableWidth: rightW,
      margin: { left: rightX, right: M, bottom: pageH - bottom },
      styles: compact,
      head: [['Team']],
      body: eligibleTeams.map((team) => [pdfText(team.teamName)]),
    });
    rightEnd = doc.lastAutoTable.finalY;
  }
  y = Math.max(leftEnd, rightEnd) + 14;

  // Not eligible
  if (ineligible.length) {
    y = sectionTitle(`Not eligible for Vegas Cup (${ineligible.length})`, y);
    autoTable(doc, {
      ...tableBase,
      startY: y,
      styles: compact,
      head: [['Team', 'Division titles', 'Reason']],
      body: ineligible.map((row) => [
        pdfText(row.name),
        pdfText((row.titles || []).join(', ')),
        pdfText(row.reason || 'No longer active'),
      ]),
      columnStyles: { 2: { cellWidth: 90 } },
    });
    y = doc.lastAutoTable.finalY + 14;
  }

  if (pending.length) {
    y = sectionTitle(`Division titles still to post (${pending.length})`, y);
    y = paragraph([pending.map((slot) => slot.label).join(', ')], y + 6);
  }

  // Rosters: an even grid of rows, in order. The first page fits 3 across under the
  // summary; later pages use 2 wider columns with larger text. Short rows are centered.
  const entries = rosterEntries({ champions, eligibleTeams, rosters });
  if (entries.length) {
    const keyLines = [
      ...USAPL_VEGAS_ROSTER_KEY.map((item) => `${item.term}: ${item.copy}`),
      'Yes = eligible to play that discipline at USAPL Nationals. Core = eligible and a core player. - = not eligible for that discipline at Nationals.',
    ];
    if (y > bottom - 220) {
      doc.addPage();
      y = M + 6;
    } else {
      y += 6;
    }
    y = sectionTitle('Tournament rosters', y);
    const rostersTop = paragraph(keyLines, y + 7, 9) + 6;

    const makeLayout = (cols, fontSize, gutter) => {
      const colW = (pageW - M * 2 - gutter * (cols - 1)) / cols;
      const numW = fontSize * (cols >= 3 ? 1.6 : 1.8);
      const discW = fontSize * (cols >= 3 ? 3.4 : 4);
      return {
        cols,
        gutter,
        fontSize,
        colW,
        numW,
        discW,
        nameW: colW - numW - discW * 2,
        lineH: fontSize * 1.15 + 4.5,
        notesSize: fontSize - 0.5,
      };
    };
    const nextLayout = makeLayout(2, 12, 20);

    const rosterNotes = (entry, layout) => {
      const notes = String(entry.roster.notes || '').trim();
      if (!notes) return [];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(layout.notesSize);
      return doc.splitTextToSize(pdfText(`Notes: ${notes}`), layout.colW);
    };

    const estimateHeight = (entry, layout) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(layout.fontSize);
      const nameLines = entry.roster.players.reduce(
        (sum, p) => sum + doc.splitTextToSize(pdfText(p.name), layout.nameW - 5).length,
        0
      );
      const notesLines = rosterNotes(entry, layout).length;
      return (nameLines + 2) * layout.lineH + notesLines * (layout.notesSize + 2) + 10;
    };

    const drawRoster = (entry, left, top, layout) => {
      autoTable(doc, {
        ...tableBase,
        startY: top,
        tableWidth: layout.colW,
        margin: { left, right: pageW - left - layout.colW, bottom: pageH - bottom },
        styles: {
          ...tableBase.styles,
          fontSize: layout.fontSize,
          cellPadding: { top: 2.25, bottom: 2.25, left: 2, right: 2 },
        },
        head: [
          [{
            content: pdfText(`${entry.name} (${entry.label})`),
            colSpan: 4,
            styles: { halign: 'left', fontSize: layout.fontSize + 1 },
          }],
          ['#', 'Player', '8-Ball', '10-Ball'].map((content) => ({
            content,
            styles: { fontSize: layout.cols >= 3 ? layout.fontSize - 1.5 : layout.fontSize },
          })),
        ],
        body: entry.roster.players.map((player, index) => [
          String(index + 1),
          pdfText(player.name),
          disciplineCell(player.eightBall, player.coreEightBall),
          disciplineCell(player.tenBall, player.coreTenBall),
        ]),
        columnStyles: {
          0: { cellWidth: layout.numW, halign: 'center' },
          1: { cellWidth: layout.nameW },
          2: { cellWidth: layout.discW, halign: 'center' },
          3: { cellWidth: layout.discW, halign: 'center' },
        },
      });
      let endY = doc.lastAutoTable.finalY;
      const lines = rosterNotes(entry, layout);
      if (lines.length) {
        doc.setTextColor(...ink);
        doc.text(lines, left, endY + layout.notesSize + 2);
        endY += (layout.notesSize + 2) * lines.length + 2;
      }
      return endY;
    };

    // Page 1: largest 3-across text size whose first row still fits under the summary.
    let layout = makeLayout(3, 9, 9);
    for (let size = 10.5; size > 9; size -= 0.5) {
      const candidate = makeLayout(3, size, 9);
      const firstRow = entries.slice(0, candidate.cols);
      const rowH = Math.max(...firstRow.map((entry) => estimateHeight(entry, candidate)));
      if (rostersTop + rowH <= bottom) {
        layout = candidate;
        break;
      }
    }
    let pageTop = rostersTop;
    y = rostersTop;
    let i = 0;
    while (i < entries.length) {
      const row = entries.slice(i, i + layout.cols);
      const rowH = Math.max(...row.map((entry) => estimateHeight(entry, layout)));
      if (y + rowH > bottom && y > pageTop) {
        doc.addPage();
        layout = nextLayout;
        pageTop = M;
        y = M;
        continue;
      }
      const usedW = row.length * layout.colW + (row.length - 1) * layout.gutter;
      const offset = (pageW - M * 2 - usedW) / 2;
      let rowEnd = y;
      row.forEach((entry, k) => {
        const left = M + offset + k * (layout.colW + layout.gutter);
        rowEnd = Math.max(rowEnd, drawRoster(entry, left, y, layout));
      });
      y = rowEnd + 12;
      i += row.length;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...muted);
    doc.text(pdfText(`Front Range USA Pool League - ${year} Vegas Cup`), M, pageH - 18);
    doc.text(pdfText(`Page ${p} of ${pages}`), pageW - M, pageH - 18, { align: 'right' });
  }

  return doc;
}

export function usaplVegasPdfFileName() {
  return `FRUSAPL-${USAPL_VEGAS_CUP.year}-Vegas-Cup-Seeding-Rosters.pdf`;
}

export async function downloadUsaplVegasPdf(data) {
  const doc = await buildVegasPdf(data);
  doc.save(usaplVegasPdfFileName());
}

/** Builds the PDF for on-page preview. Caller must URL.revokeObjectURL(url) when done. */
export async function previewUsaplVegasPdf(data) {
  const doc = await buildVegasPdf(data);
  const url = URL.createObjectURL(doc.output('blob'));
  return { url, save: () => doc.save(usaplVegasPdfFileName()) };
}

/**
 * Opens the PDF in a new tab with the print dialog queued.
 * Pass a window opened synchronously in the click handler so popup blockers allow it.
 */
export async function printUsaplVegasPdf(data, targetWindow = null) {
  const doc = await buildVegasPdf(data);
  doc.autoPrint();
  const url = doc.output('bloburl');
  if (targetWindow && !targetWindow.closed) {
    targetWindow.location.href = url;
  } else {
    window.open(url, '_blank');
  }
}

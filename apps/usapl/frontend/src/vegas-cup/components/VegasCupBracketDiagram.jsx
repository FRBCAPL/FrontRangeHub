import React from 'react';
import { MAIN_MATCHES } from '../engine/vcTopology.js';
import { STATUS_LABELS, slotText, teamNameOf } from '../vcDisplay.js';

const BOX_W = 200;
const BOX_H = 76;
const HEAD_H = 22;
const LINE_H = 26;
const COL = 250;
const ROW = 92;
const PAD = 10;

const UPPER = {
  M1: [0, 0], M2: [0, 1], M3: [0, 2], M4: [0, 3],
  M5: [1, 0.5], M6: [1, 2.5], M7: [2, 1.5], QU: [3, 1.5],
};
const LOWER = {
  M9: [0, 0], M10: [0, 1.5], M11: [1, 0], M12: [1, 1.5],
  M13: [2, 0.75], M14: [3, 0.75], QL: [4, 0.75], M8: [0, 3],
};

const DEFS = Object.fromEntries(MAIN_MATCHES.map((d) => [d.id, d]));
const at = (layout, id) => ({ x: PAD + layout[id][0] * COL, y: PAD + layout[id][1] * ROW });
const slotY = (i) => HEAD_H + LINE_H * i + LINE_H / 2;

/** Re-paired lower rounds draw lines from where each team actually came from. */
function edgesFor(layout, view) {
  const edges = [];
  Object.keys(layout).forEach((id) => {
    const m = view.matchById[id];
    if (m?.round && m.status !== 'blocked') {
      (m.origins || []).forEach((o, i) => {
        if (o && !o.drop && layout[o.from] && o.from !== 'M8') edges.push({ from: o.from, to: id, slot: i });
      });
      return;
    }
    (DEFS[id]?.sources || []).forEach((src, i) => {
      if (src.type === 'winner' && layout[src.match]) edges.push({ from: src.match, to: id, slot: i });
    });
  });
  return edges;
}

function Slot({ view, match, slot, index }) {
  const origin = match.origins?.[index];
  const team = slot?.kind === 'team' ? view.teamById[slot.teamId] : null;
  const won = team && match.status === 'complete' && match.winnerId === team.id;
  const lost = team && match.loserIds?.includes(team.id);
  const text = slotText(view, slot);
  const fromM8 = !team && match.id !== 'M8' && /\bM8\b/.test(text);
  return (
    <div className={`vcd-slot${won ? ' vcd-won' : ''}${lost ? ' vcd-lost' : ''}${team ? '' : ' vcd-pending'}${fromM8 ? ' vcd-from-m8' : ''}`} title={text}>
      <span className="vcd-name">{text}</span>
      {team && origin?.drop ? <span className="vcd-drop" title={`Dropped from ${origin.from}`}>↓{origin.from}</span> : null}
      {team && origin?.from === 'M8' && match.id !== 'M8' ? <span className="vcd-drop" title="Won M8">M8</span> : null}
      {team ? <span className={`vcd-l${team.losses ? '' : ' vcd-l--zero'}`} title="Current total losses">{team.losses}L</span> : null}
    </div>
  );
}

/** Same actions the match card offers for this status; null when nothing can be recorded. */
function clickAction(m) {
  if (m.status === 'in-progress') return 'result';
  if (m.status === 'ready' && !m.busyTeamIds?.length) return 'result';
  if (m.status === 'complete' && !m.record?.result?.withdrawal) return 'correct';
  return null;
}

function Box({ view, id, layout, onAction }) {
  const m = view.matchById[id];
  const { x, y } = at(layout, id);
  const style = { left: x, top: y, width: BOX_W, height: BOX_H };
  if (!m || m.status === 'unused') {
    return (
      <div className="vcd-box vcd-unused" style={style}>
        <div className="vcd-head"><strong>{id}</strong><span>Not used</span></div>
        <div className="vcd-slot vcd-pending"><span className="vcd-name">No waiting team</span></div>
      </div>
    );
  }
  const action = clickAction(m);
  const open = action && onAction ? () => onAction(action, m) : null;
  return (
    <div
      className={`vcd-box vcd-${m.status}${open ? ' vcd-clickable' : ''}`}
      style={style}
      role={open ? 'button' : undefined}
      tabIndex={open ? 0 : undefined}
      title={open ? (action === 'correct' ? `Correct the ${id} result` : `Record the ${id} result`) : undefined}
      onClick={open || undefined}
      onKeyDown={open ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } : undefined}
    >
      <div className="vcd-head">
        <strong>{id}</strong>
        <span>{m.discipline}</span>
        <span className="vcd-status">{STATUS_LABELS[m.status] || m.status}</span>
      </div>
      {[0, 1].map((i) => <Slot key={i} view={view} match={m} slot={m.slots[i]} index={i} />)}
    </div>
  );
}

/** A final is decided when played, or when its lone team advances without a match. */
const finalDecided = (m) => Boolean(m?.winnerId) && (m.status === 'complete' || m.status === 'carried');

function Qualifier({ view, id, layout, finalId, label }) {
  const { x, y } = at(layout, id);
  const final = view.matchById[finalId];
  const winner = finalDecided(final) ? final.winnerId : null;
  const confirmed = winner && view.qualifierIds.includes(winner);
  return (
    <div className={`vcd-box vcd-qual${confirmed ? ' vcd-qual--done' : ''}`} style={{ left: x, top: y + (BOX_H - 56) / 2, width: BOX_W - 20, height: 56 }}>
      <div className="vcd-head"><strong>{label}</strong></div>
      <div className="vcd-slot"><span className="vcd-name">{winner ? `${confirmed ? '★ ' : ''}${teamNameOf(view, winner)}` : 'To be decided'}</span></div>
    </div>
  );
}

function Diagram({ view, layout, boxes, qualifier, onAction, extraHeight = 0 }) {
  const edges = edgesFor(layout, view);
  const cols = Math.max(...Object.values(layout).map(([c]) => c)) + 1;
  const rows = Math.max(...Object.entries(layout).filter(([id]) => id !== 'M8').map(([, [, r]]) => r));
  const width = PAD * 2 + (cols - 1) * COL + BOX_W;
  const height = PAD * 2 + rows * ROW + BOX_H + extraHeight;
  return (
    <div className="vcd-scroll">
      <div className="vcd-canvas" style={{ width, height }}>
        <svg className="vcd-lines" width={width} height={height} aria-hidden="true">
          {edges.map((e) => {
            const a = at(layout, e.from);
            const b = at(layout, e.to);
            const sx = a.x + BOX_W;
            const sy = a.y + BOX_H / 2;
            const tx = b.x;
            const ty = b.y + slotY(e.slot);
            const mid = sx + (tx - sx) / 2;
            const done = view.matchById[e.from]?.status === 'complete';
            return <path key={`${e.from}-${e.to}`} d={`M${sx} ${sy} H${mid} V${ty} H${tx}`} className={done ? 'vcd-line vcd-line--done' : 'vcd-line'} />;
          })}
          {qualifier ? (() => {
            const a = at(layout, qualifier.finalId);
            const b = at(layout, qualifier.id);
            const y = a.y + BOX_H / 2;
            const done = finalDecided(view.matchById[qualifier.finalId]);
            return <path d={`M${a.x + BOX_W} ${y} H${b.x}`} className={done ? 'vcd-line vcd-line--done' : 'vcd-line'} />;
          })() : null}
        </svg>
        {boxes.map((id) => <Box key={id} view={view} id={id} layout={layout} onAction={onAction} />)}
        {qualifier ? <Qualifier view={view} layout={layout} {...qualifier} /> : null}
      </div>
    </div>
  );
}

/** Bracket picture; clicking a playable or finished match opens result entry or correction. */
export default function VegasCupBracketDiagram({ view, onAction }) {
  const m8Used = view.main?.m8?.used;
  return (
    <div className="vcd">
      {onAction ? <p className="vc-muted">Click a match to record its result, or a finished match to correct it.</p> : null}
      <h2>Upper bracket · 8-ball</h2>
      <Diagram
        view={view}
        onAction={onAction}
        layout={UPPER}
        boxes={['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7']}
        qualifier={{ id: 'QU', finalId: 'M7', label: 'Upper qualifier' }}
      />
      <h2>Lower bracket · 10-ball</h2>
      <p className="vc-muted">
        Only first-loss teams drop down (↓ shows which upper match they came from). A second loss eliminates.
        Played in rounds (M9–M10, M11–M12, M13, M14): each round is paired once all its teams are known, so no team piles up byes.
      </p>
      <Diagram
        view={view}
        onAction={onAction}
        layout={LOWER}
        boxes={['M9', 'M10', 'M11', 'M12', 'M13', 'M14', 'M8']}
        qualifier={{ id: 'QL', finalId: 'M14', label: 'Lower qualifier' }}
        extraHeight={ROW * 1.5}
      />
      <p className="vc-muted">
        {m8Used
          ? 'M8 (bottom left): the waiting team plays the first eligible upper-bracket loser; the winner takes that loser’s lower-bracket spot.'
          : 'M8 is not used in this event (no waiting team).'}
      </p>
    </div>
  );
}

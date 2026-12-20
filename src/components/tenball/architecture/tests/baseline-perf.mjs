/**
 * Phase 1 micro-benchmarks for extractable pure helpers.
 */
import { performance } from 'node:perf_hooks';
import { feltDrag, englishFromControl } from '../../constants.js';
import { eightPocketOutcome, GROUP_SOLIDS } from '../../eightBallLogic.js';
import { timingMeterParams, timingErrorFromOffset } from '../../shotTimingDifficulty.js';
import { writeTestReport } from './fixtureOutput.js';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function bench(name, n, fn) {
  const t0 = performance.now();
  for (let i = 0; i < n; i += 1) fn(i);
  const ms = performance.now() - t0;
  return { name, n, ms: Number(ms.toFixed(2)), perSec: Math.round(n / (ms / 1000)) };
}

const groups = { 1: GROUP_SOLIDS, 2: 'stripes' };
const onEight = [
  ...[1, 2, 3, 4, 5, 6, 7].map((id) => ({
    id, pocketed: true, wasPocketedBeforeShot: true, visible: false
  })),
  { id: 8, pocketed: false, wasPocketedBeforeShot: false, visible: true },
  { id: 9, pocketed: false, wasPocketedBeforeShot: false, visible: true }
];

const results = [
  bench('feltDrag', 200_000, (i) => feltDrag(i % 2 === 0 ? 0.1 : 2)),
  bench('englishFromControl', 200_000, (i) => englishFromControl(0.5, i % 360)),
  bench('eightPocketOutcome', 50_000, () => eightPocketOutcome({
    balls: onEight,
    groups,
    shooter: 1,
    foul: null,
    calledPocket: 'top-left',
    eightPocketId: 'top-left',
    isBreakShot: false
  })),
  bench('timingMeter+error', 100_000, (i) => {
    const p = timingMeterParams({ power: (i % 100) / 100, english: (i % 50) / 50 });
    timingErrorFromOffset(((i % 200) - 100) / 100, p.sweetHalf);
  })
];

const when = new Date().toISOString();
const lines = [
  '# Play Pool — Baseline Performance (Phase 1)',
  '',
  `Captured: ${when}`,
  `Node: ${process.version}`,
  `Platform: ${process.platform} ${process.arch}`,
  '',
  'Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.',
  '',
  '| Helper | Iterations | Time (ms) | Ops/sec |',
  '| --- | ---: | ---: | ---: |',
  ...results.map((r) => `| ${r.name} | ${r.n} | ${r.ms} | ${r.perSec} |`),
  '',
  '## Limitations',
  '',
  '- No Canvas / rAF frame timing',
  '- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import \'./constants.js\'` is approved',
  '- Use as relative baseline after Phase 2 extract',
  ''
];

const md = lines.join('\n');
console.log(md);
const dir = dirname(fileURLToPath(import.meta.url));
const report = writeTestReport(join(dir, '..', 'BASELINE_PERFORMANCE.md'), md);
if (report.written) console.error(`Wrote ${report.path}`);

/**
 * Windows-safe Phase 1 runner (avoids shell glob expansion issues).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const tests = [
  'constants.behavior.test.js',
  'eightBall.behavior.test.js',
  'onePocket.behavior.test.js',
  'turnState.behavior.test.js',
  'shotPolicy.behavior.test.js',
  'gameRules.behavior.test.js',
  'rules.compliance.test.js',
  'poolPhysics.behavior.test.js',
  'physicsParity.phase2b.test.js',
  'rules.phase3a.test.js',
  'rules.phase3b.test.js',
  'rules.phase3c.test.js',
  'rules.phase3d.test.js',
  'rules.phase3e.test.js',
  'session.phase4a.test.js',
  'session.phase4b.test.js',
  'session.phase4c.test.js',
  'session.phase4d.test.js',
  'session.phase4e.test.js',
  'session.phase4f1.test.js',
  'session.phase4f2.test.js',
  'session.phase4f2.gate.test.js',
  'session.phase4f3.test.js',
  'session.phase4f4.test.js',
  'session.phase4f4.perf.test.js',
  'session.phase4f4.render.test.js',
  'session.phase4f4.harness.test.js',
  'session.phase4f5.test.js',
  'session.phase5.test.js',
  'session.phase6.test.js',
  'session.phase7.test.js'
].map((f) => join(dir, f));

const unit = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' });
if (unit.status !== 0) process.exit(unit.status ?? 1);

const perf = spawnSync(process.execPath, [join(dir, 'baseline-perf.mjs')], { stdio: 'inherit' });
if (perf.status !== 0) process.exit(perf.status ?? 1);

const legacy = spawnSync(
  process.execPath,
  [join(dir, '..', '..', 'eightBallLogic.test.js')],
  { stdio: 'inherit' }
);
process.exit(legacy.status ?? 0);

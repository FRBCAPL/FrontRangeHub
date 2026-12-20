/**
 * Play Pool frontend regression runner.
 * Discovers every *.test.js under src/components/tenball so new suites are included
 * without editing a manual list.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..', '..');

export function discoverTests(folder = root) {
  const found = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      if (name === 'node_modules') continue;
      found.push(...discoverTests(path));
    } else if (name.endsWith('.test.js')) {
      found.push(path);
    }
  }
  return found.sort();
}

const isMain = process.argv[1]
  && resolve(fileURLToPath(import.meta.url)).toLowerCase() === resolve(process.argv[1]).toLowerCase();

if (isMain) {
  const tests = discoverTests();
  console.log(`[play-pool] discovered ${tests.length} test files`);
  for (const file of tests) console.log(`  ${relative(root, file)}`);

  const unit = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' });
  if (unit.status !== 0) process.exit(unit.status ?? 1);

  if (process.env.PLAY_POOL_RUN_PERF === '1') {
    const perf = spawnSync(process.execPath, [join(dir, 'baseline-perf.mjs')], { stdio: 'inherit' });
    process.exit(perf.status ?? 1);
  }
  process.exit(0);
}

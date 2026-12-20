/**
 * Optional report output for Play Pool tests.
 *
 * Ordinary regression runs do not write files. Set PLAY_POOL_WRITE_TEST_REPORTS=1
 * to write generated reports into the operating system's temporary directory,
 * outside the source tree.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

export const TEST_REPORT_DIR = join(tmpdir(), 'play-pool-test-reports');

export function writeTestReport(targetPath, contents) {
  if (process.env.PLAY_POOL_WRITE_TEST_REPORTS !== '1') {
    return { written: false, path: null };
  }
  const path = join(TEST_REPORT_DIR, basename(targetPath));
  mkdirSync(TEST_REPORT_DIR, { recursive: true });
  writeFileSync(path, contents);
  return { written: true, path };
}

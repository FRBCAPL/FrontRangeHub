#!/usr/bin/env node
/**
 * Pre-push check. It never blocks, stages or commits anything.
 * Warns when the working tree has uncommitted changes, because those are not part of the push.
 */
const { execFileSync } = require('child_process');
const path = require('path');

function runPrePush(cwd = path.resolve(__dirname, '..'), warn = console.error) {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' });
    const files = out.split('\n').filter(Boolean);
    if (files.length) {
      const shown = files.slice(0, 15).map((l) => `  ${l}`).join('\n');
      const more = files.length > 15 ? `\n  ...and ${files.length - 15} more` : '';
      warn(`[pre-push] Note: ${files.length} uncommitted change(s) will NOT be pushed:\n${shown}${more}`);
    }
  } catch (err) {
    warn(`[pre-push] Check skipped: ${err.message}`);
  }
  return 0;
}

if (require.main === module) process.exitCode = runPrePush();

module.exports = { runPrePush };

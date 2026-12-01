/**
 * Phase 4F.4 — harness fixtures + coaching/presentation static parity.
 * Complements browser harness pages; does not replace Chrome click-through.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  listCatalogForHarness,
  raiseDecisionFixture,
  resolveDecisionOption,
  DECISION_OPTION_LABELS
} from '../../session/benchmark/decisionFixtures.js';
import {
  summarizeFrames,
  aggregateRuns,
  BENCHMARK_MEASURE_VERSION
} from '../../session/benchmark/measureFrames.js';
import { STRIKES, SESSION_SCENARIO_RUNNER_VERSION } from '../../session/benchmark/runSessionScenarios.js';
import {
  runRaceToTwoFixture,
  runBestOfThreeClinchFixture,
  MATCH_LIFECYCLE_FIXTURE_VERSION
} from '../../session/benchmark/matchLifecycleFixtures.js';
import {
  DECISION_OPTION_CATALOG,
  HOST_DECISION_ACTION_OPTIONS
} from '../../session/host/decisionOptionCatalog.js';
import {
  SPLASH_FOUL_MS,
  SPLASH_WIN_MS
} from '../../session/bridge/presentationGate.js';
import { SESSION_LIFECYCLE } from '../../session/contracts.js';
import {
  describeBenchmarkClasses,
  INTEGRATION_CAPTURE_CONSOLE_SNIPPET
} from '../../session/benchmark/integrationPhaseACapture.js';
import { canAccessPlayPoolHarness } from '../../session/benchmark/harnessAccess.js';
import { compareSessionSuiteToBaselines } from '../../session/benchmark/compareToBaselines.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('Phase 4F.4 — benchmark measure helpers', () => {
  it('exports versioned helpers and aggregates runs', () => {
    assert.equal(BENCHMARK_MEASURE_VERSION, '4f.4');
    assert.equal(SESSION_SCENARIO_RUNNER_VERSION, '4f.4');
    const summary = summarizeFrames([16, 16.7, 17, 33, 50, 16.5]);
    assert.equal(summary.longFramesOver33, 1);
    assert.equal(summary.longFramesOver50, 0);
    const agg = aggregateRuns([
      { p95FrameMs: 16.8, medianFrameMs: 16.7, durationMs: 5000, longFramesOver50: 0, longFramesOver33: 2 },
      { p95FrameMs: 17.1, medianFrameMs: 16.7, durationMs: 5100, longFramesOver50: 0, longFramesOver33: 3 }
    ]);
    assert.equal(agg.runs, 2);
    assert.ok(agg.p95FrameMs.median != null);
    assert.ok(STRIKES.fullBreak.power > 0.5);
    assert.ok(STRIKES.softCut.power < 0.5);
  });
});

describe('Phase 4F.4 — decision harness fixtures (all catalog options)', () => {
  it('catalog listing matches DECISION_OPTION_CATALOG', () => {
    const listed = listCatalogForHarness();
    assert.equal(listed.length, DECISION_OPTION_CATALOG.length);
    for (const entry of DECISION_OPTION_CATALOG) {
      const row = listed.find((x) => x.kind === entry.kind);
      assert.ok(row, entry.kind);
      assert.deepEqual(row.options, [...entry.options]);
    }
  });

  for (const entry of DECISION_OPTION_CATALOG) {
    it(`raises and resolves every option for ${entry.kind}`, () => {
      for (const option of entry.options) {
        const raised = raiseDecisionFixture(entry.kind);
        assert.equal(raised.ok, true, `${entry.kind} raise: ${raised.reason || JSON.stringify(raised.errors)}`);
        assert.ok(raised.pending, `${entry.kind} pending`);
        assert.ok(
          (raised.pending.options || []).includes(option),
          `${entry.kind} missing option ${option}`
        );
        const r = resolveDecisionOption(raised.session, raised.pending, option);
        assert.equal(r.ok, true, `${entry.kind}/${option}: ${JSON.stringify(r.errors || r.reason)}`);
        const snap = raised.session.getSnapshot();
        assert.equal(snap.pendingDecision, null, `${entry.kind}/${option} pending cleared`);
        assert.notEqual(snap.lifecycle, SESSION_LIFECYCLE.AWAITING_DECISION);
      }
    });
  }

  it('HOST_DECISION_ACTION_OPTIONS ids appear in catalog options', () => {
    const allOpts = new Set(DECISION_OPTION_CATALOG.flatMap((e) => e.options));
    for (const id of Object.values(HOST_DECISION_ACTION_OPTIONS)) {
      assert.ok(allOpts.has(id), id);
    }
    assert.ok(DECISION_OPTION_LABELS['accept-table']);
  });
});

describe('Phase 4F.4 — match lifecycle fixtures', () => {
  it('race-to-2 preserves wins, clinches, rematch resets, rejects stale', () => {
    assert.equal(MATCH_LIFECYCLE_FIXTURE_VERSION, '4f.4');
    const result = runRaceToTwoFixture();
    assert.equal(result.ok, true, JSON.stringify(result.steps, null, 2));
    const rematch = result.steps.find((s) => s.step === 'rematch_START_MATCH');
    assert.ok(rematch?.scoreboardReset);
    const stale = result.steps.find((s) => s.step === 'stale_START_NEXT_GAME_rejected');
    assert.equal(stale?.ok, true);
  });

  it('best-of-3 clinch rejects further START_NEXT_GAME', () => {
    const result = runBestOfThreeClinchFixture();
    assert.equal(result.ok, true, JSON.stringify(result.steps, null, 2));
  });
});

describe('Phase 4F.4 — coaching / presentation parity (static)', () => {
  it('splash gate timings match shipping SimplePoolGame splashDuration', () => {
    assert.equal(SPLASH_FOUL_MS, 3000);
    assert.equal(SPLASH_WIN_MS, 5000);
    const src = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    assert.match(src, /splashDuration\s*=\s*\(tone\)\s*=>\s*\(tone\s*===\s*'win'\s*\?\s*5000\s*:\s*3000\)/);
    assert.match(src, /offerTableTip\(/);
    assert.match(src, /queuePlayAgain/);
    assert.match(src, /HOST_DECISION_ACTION_OPTIONS/);
    // Foul tip copy is owned by session presentation (legacy host settle removed in 4F.5).
    const presentation = readFileSync(
      join(here, '..', '..', 'session', 'bridge', 'eventPresentation.js'),
      'utf8'
    );
    assert.match(presentation, /instr\.foulTip/);
    assert.match(presentation, /buildFoulInstruction/);
  });

  it('session runtime waits AI on presentation gate', () => {
    const runtime = readFileSync(
      join(here, '..', '..', 'session', 'host', 'createSessionMatchRuntime.js'),
      'utf8'
    );
    assert.match(runtime, /canAiAct/);
    assert.match(runtime, /setCanAct/);
  });

  it('harness pages are routed, gated, and isolated from SimplePoolGame imports', () => {
    const app = readFileSync(join(here, '..', '..', '..', '..', 'App.jsx'), 'utf8');
    assert.match(app, /benchmark-harness/);
    assert.match(app, /decision-harness/);
    assert.match(app, /lifecycle-harness/);
    assert.match(app, /PlayPoolHarnessGate/);
    const simple = readFileSync(join(here, '..', '..', 'SimplePoolGame.jsx'), 'utf8');
    assert.equal(simple.includes('decisionFixtures'), false);
    assert.equal(simple.includes('runSessionScenarios'), false);
    assert.match(simple, /__playPoolIsPhysicsActive/);
  });
});

describe('Phase 4F.4 — benchmark classes + harness access', () => {
  it('documents isolated vs full-UI integration classes', () => {
    const d = describeBenchmarkClasses();
    assert.equal(d.isolatedSessionHarness.comparableToLegacyUi, false);
    assert.equal(d.fullPlayPoolIntegration.comparableAcrossEngines, true);
    assert.equal(d.fullPlayPoolIntegration.requiredForDefinitiveComparison, true);
    assert.match(INTEGRATION_CAPTURE_CONSOLE_SNIPPET, /__playPoolCapturePhaseA/);
  });

  it('canAccessPlayPoolHarness allows admin; DEV depends on Vite flag', () => {
    assert.equal(canAccessPlayPoolHarness(true), true);
    if (!import.meta.env?.DEV) {
      assert.equal(canAccessPlayPoolHarness(false), false);
    }
  });

  it('one-click compare flags invalid throttle and accepts healthy break p95', () => {
    const bad = compareSessionSuiteToBaselines({
      scenarios: {
        fullRackBreak: { aggregate: { p95FrameMs: { median: 1001 }, durationMs: { median: 48000 }, longFramesOver50: { median: 10 } } }
      }
    });
    assert.equal(bad.invalid, true);
    const good = compareSessionSuiteToBaselines({
      scenarios: {
        fullRackBreak: {
          aggregate: {
            p95FrameMs: { median: 16.8 },
            durationMs: { median: 5900 },
            longFramesOver50: { median: 0 }
          }
        },
        softCut: { aggregate: { p95FrameMs: { median: 17 } } }
      }
    });
    assert.equal(good.invalid, false);
    assert.equal(good.engineeringBlocker, false);
    assert.ok(good.vsLegacy.breakP95DeltaMs < 0);
  });
});

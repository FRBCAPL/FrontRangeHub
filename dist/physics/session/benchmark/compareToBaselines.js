/**
 * One-click compare of isolated session harness aggregates vs preserved fixtures.
 * Not a substitute for operator feel testing — engineering triage only.
 */

/** Preserved phase4f1 full-UI legacy break/idle (do not overwrite source fixture). */
export const LEGACY_UI_BASELINE = Object.freeze({
  source: 'phase4f1-browser-baseline.json',
  idleAiming: { medianFrameMs: 16.7, p95FrameMs: 16.8, longFramesOver50: 0 },
  fullRackBreak: {
    medianFrameMs: 16.8,
    p95FrameMs: 33.5,
    longFramesOver50: 7,
    shotDurationMs: 6751
  },
  softCut: {
    medianFrameMs: 16.8,
    p95FrameMs: 33.5,
    longFramesOver50: 4,
    shotDurationMs: 6279
  }
});

/** Prior valid post-fix session Phase A sample (single). */
export const SESSION_POSTFIX_SAMPLE = Object.freeze({
  source: 'phase4f4-browser-session.json',
  fullRackBreak: {
    medianFrameMs: 16.7,
    p95FrameMs: 16.8,
    longFramesOver50: 0,
    shotDurationMs: 5915
  }
});

function aggNum(agg, key) {
  const v = agg?.[key];
  if (v == null) return null;
  if (typeof v === 'number') return v;
  return typeof v.median === 'number' ? v.median : null;
}

function isInvalidRun(suite) {
  const br = suite?.scenarios?.fullRackBreak?.aggregate;
  const p95 = aggNum(br, 'p95FrameMs');
  const dur = aggNum(br, 'durationMs');
  if (p95 != null && p95 > 100) return { invalid: true, reason: 'p95>100ms (likely background throttle)' };
  if (dur != null && dur > 20000) return { invalid: true, reason: 'duration>20s (likely throttle/timeout)' };
  return { invalid: false };
}

/**
 * @param {object} suite runSessionBenchmarkSuite result
 */
export function compareSessionSuiteToBaselines(suite) {
  const gate = isInvalidRun(suite);
  if (gate.invalid) {
    return {
      ok: false,
      invalid: true,
      reason: gate.reason,
      verdict: 'INVALID_RUN — discard; keep tab foreground and rerun',
      engineeringBlocker: false
    };
  }

  const breakAgg = suite?.scenarios?.fullRackBreak?.aggregate;
  const softAgg = suite?.scenarios?.softCut?.aggregate;
  const breakP95 = aggNum(breakAgg, 'p95FrameMs');
  const breakOver50 = aggNum(breakAgg, 'longFramesOver50');
  const breakDur = aggNum(breakAgg, 'durationMs');
  const softP95 = aggNum(softAgg, 'p95FrameMs');

  const vsLegacy = {
    breakP95DeltaMs: breakP95 != null ? Math.round((breakP95 - LEGACY_UI_BASELINE.fullRackBreak.p95FrameMs) * 10) / 10 : null,
    breakLong50Delta: breakOver50 != null ? breakOver50 - LEGACY_UI_BASELINE.fullRackBreak.longFramesOver50 : null,
    breakDurationDeltaMs: breakDur != null ? Math.round(breakDur - LEGACY_UI_BASELINE.fullRackBreak.shotDurationMs) : null,
    softP95DeltaMs: softP95 != null ? Math.round((softP95 - LEGACY_UI_BASELINE.softCut.p95FrameMs) * 10) / 10 : null
  };

  const regressVsPostFix = breakP95 != null
    && breakP95 > SESSION_POSTFIX_SAMPLE.fullRackBreak.p95FrameMs + 10;

  const worseThanLegacyP95 = breakP95 != null
    && breakP95 > LEGACY_UI_BASELINE.fullRackBreak.p95FrameMs + 5;

  let verdict = 'OK_VS_LEGACY_BASELINE';
  let engineeringBlocker = false;
  if (worseThanLegacyP95 || (breakOver50 != null && breakOver50 > LEGACY_UI_BASELINE.fullRackBreak.longFramesOver50 + 3)) {
    verdict = 'WARN_WORSE_THAN_LEGACY_BASELINE';
    engineeringBlocker = true;
  } else if (regressVsPostFix) {
    verdict = 'WARN_REGRESSED_VS_POSTFIX_SAMPLE';
    engineeringBlocker = false;
  }

  return {
    ok: !engineeringBlocker,
    invalid: false,
    verdict,
    engineeringBlocker,
    vsLegacy,
    notes: [
      'Isolated session harness vs preserved full-UI legacy fixture numbers — directional only.',
      'Operator gameplay feel remains the acceptance gate.'
    ],
    legacySource: LEGACY_UI_BASELINE.source,
    sessionSampleSource: SESSION_POSTFIX_SAMPLE.source
  };
}

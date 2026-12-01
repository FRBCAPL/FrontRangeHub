/**
 * Race / best-of / rematch browser harness — Phase 4F.4.
 * NOT production Play Pool. Open: #/play-pool/lifecycle-harness
 */
import React, { useState } from 'react';
import {
  MATCH_LIFECYCLE_FIXTURE_VERSION,
  runBestOfThreeClinchFixture,
  runRaceToTwoFixture
} from './matchLifecycleFixtures.js';

export default function MatchLifecycleHarnessPage() {
  const [race, setRace] = useState(null);
  const [bestOf, setBestOf] = useState(null);

  const runRace = () => setRace(runRaceToTwoFixture());
  const runBestOf = () => setBestOf(runBestOfThreeClinchFixture());

  const download = () => {
    const blob = new Blob(
      [JSON.stringify({ version: MATCH_LIFECYCLE_FIXTURE_VERSION, race, bestOf }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phase4f4-lifecycle-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: 16, fontFamily: 'system-ui, sans-serif', maxWidth: 880 }}>
      <h1>Play Pool — Match Lifecycle Harness</h1>
      <p data-testid="lifecycle-banner">
        Controlled race-to-2, best-of-3 clinch, rematch scoreboard reset, and stale callback rejection.
        Fixture v{MATCH_LIFECYCLE_FIXTURE_VERSION}
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" data-testid="lifecycle-race" onClick={runRace}>Run race-to-2</button>
        <button type="button" data-testid="lifecycle-bestof" onClick={runBestOf}>Run best-of-3 clinch</button>
        <button type="button" data-testid="lifecycle-download" disabled={!race && !bestOf} onClick={download}>
          Download JSON
        </button>
      </div>
      {race ? (
        <pre data-testid="lifecycle-race-out" style={{ background: '#111', color: race.ok ? '#9f9' : '#f99', padding: 12 }}>
          {JSON.stringify(race, null, 2)}
        </pre>
      ) : null}
      {bestOf ? (
        <pre data-testid="lifecycle-bestof-out" style={{ background: '#181818', color: bestOf.ok ? '#9f9' : '#f99', padding: 12 }}>
          {JSON.stringify(bestOf, null, 2)}
        </pre>
      ) : null}
    </div>
  );
}

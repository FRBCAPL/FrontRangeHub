"""Replay recorded break shots in Edge, Firefox or WebKit."""
import json
import sys
from playwright.sync_api import sync_playwright

payload = json.loads(sys.stdin.read())
engine = payload['engine']

with sync_playwright() as pw:
    if engine == 'edge':
        browser = pw.chromium.launch(channel='msedge', headless=True)
    elif engine == 'firefox':
        browser = pw.firefox.launch(headless=True)
    elif engine == 'webkit':
        browser = pw.webkit.launch(headless=True)
    else:
        raise SystemExit(f'unknown browser {engine}')
    page = browser.new_page()
    page.goto('http://127.0.0.1:8362/rack-seed.html', wait_until='domcontentloaded')
    result = page.evaluate(
        """async ({ shots, rates }) => {
          const exec = await import('/physics/session/shotExecution.js');
          const { takePhysicsSteps } = await import('/physics/session/bridge/physicsClock.js');
          const { clonePhysicalTable } = await import('/physics/session/physicalTable.js');

          function summarize(flight) {
            return {
              frames: flight.frameIndex,
              pocketed: [...flight.pocketedThisShot],
              cueVisible: flight.cueBall.visible !== false,
              collisions: flight.events
                .filter((e) => e.type === 'collision' || e.type === 'first-contact')
                .map((e) => e.type === 'first-contact' ? ['first', e.ballId] : [e.a, e.b]),
              cue: { x: flight.cueBall.x, y: flight.cueBall.y, visible: flight.cueBall.visible !== false },
              balls: flight.balls
                .map((b) => ({ id: b.id, x: b.x, y: b.y, pocketed: Boolean(b.pocketed), visible: b.visible !== false }))
                .sort((a, b) => a.id - b.id)
            };
          }

          function playUntilRest(table, strike) {
            const started = exec.createInFlightShot({
              table: clonePhysicalTable(table),
              strike,
              preShotContext: { tableHash: 'parity' },
              shotId: 'parity'
            });
            if (!started.ok) throw new Error((started.errors || ['start-failed']).join(','));
            const ran = exec.runFlightUntilRest(started.flight);
            if (!ran.ok) throw new Error(ran.reason || 'flight-failed');
            return summarize(started.flight);
          }

          function playAtRate(table, strike, hz) {
            const started = exec.createInFlightShot({
              table: clonePhysicalTable(table),
              strike,
              preShotContext: { tableHash: 'parity' },
              shotId: 'parity-rate'
            });
            if (!started.ok) throw new Error((started.errors || ['start-failed']).join(','));
            const clock = { lastTimestamp: null, pendingMs: 0 };
            const dt = 1000 / hz;
            let t = 0;
            let guard = 0;
            while (!started.flight.completed && guard < 20000) {
              t += dt;
              const { steps } = takePhysicsSteps(clock, t, 1);
              for (let i = 0; i < steps && !started.flight.completed; i += 1) {
                exec.stepFlightFrame(started.flight);
              }
              guard += 1;
            }
            if (!started.flight.completed) throw new Error('rate-run-did-not-finish');
            return summarize(started.flight);
          }

          return shots.map((shot) => ({
            name: shot.name,
            rest: playUntilRest(shot.table, shot.strike),
            rates: Object.fromEntries((rates || []).map((hz) => [String(hz), playAtRate(shot.table, shot.strike, hz)]))
          }));
        }""",
        {'shots': payload['shots'], 'rates': payload['rates']},
    )
    browser.close()

json.dump(result, sys.stdout)

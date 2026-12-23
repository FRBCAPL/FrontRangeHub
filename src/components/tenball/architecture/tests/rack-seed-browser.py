"""Build seeded opening racks in Edge, Firefox or WebKit and print them as JSON."""
import json
import sys
from playwright.sync_api import sync_playwright

seeds = json.loads(sys.argv[1])
games = json.loads(sys.argv[2])
engine = sys.argv[3] if len(sys.argv) > 3 else 'edge'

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
    racks = None
    last_error = None
    for _ in range(4):
        try:
            racks = page.evaluate(
                """async ({ seeds, games }) => {
                  const { createSessionMatchRuntime } = await import('/physics/session/host/createSessionMatchRuntime.js');
                  const out = [];
                  for (const game of games) {
                    for (const seed of seeds) {
                      const runtime = createSessionMatchRuntime({
                        discipline: game,
                        vsComputer: false,
                        breakerSeat: 1,
                        matchSeed: seed,
                        enableAutosave: false
                      });
                      const balls = runtime.getSnapshot().table.balls
                        .map((b) => ({ id: b.id, x: b.x, y: b.y }))
                        .sort((a, b) => a.id - b.id);
                      runtime.dispose();
                      out.push({ game, seed, balls });
                    }
                  }
                  return out;
                }""",
                {'seeds': seeds, 'games': games},
            )
            break
        except Exception as exc:
            last_error = exc
            page.wait_for_timeout(500)
    if racks is None:
        raise last_error
    browser.close()

json.dump({'engine': engine, 'racks': racks}, sys.stdout)

"""Integrated renderer browser checks. The Node suite starts Vite and passes the origin."""
import json
import sys
from playwright.sync_api import sync_playwright

origin = sys.argv[1]
engine = sys.argv[2] if len(sys.argv) > 2 else 'edge'

SETUP = """
async () => {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  canvas.style.width = '640px';
  canvas.style.height = '360px';
  document.body.appendChild(canvas);
  const host = document.createElement('div');
  host.style.width = '640px';
  host.style.height = '360px';
  document.body.appendChild(host);
  host.appendChild(canvas);
  const modelMod = await import('/src/components/tenball/renderers/roomModel.js');
  const sceneMod = await import('/src/components/tenball/renderers/roomScene.js');
  const qualityMod = await import('/src/components/tenball/renderers/roomQuality.js');
  const guidesMod = await import('/src/components/tenball/renderers/roomGuides.js');
  const model = modelMod.createRoomModel();
  const env = await sceneMod.setup(canvas, model);
  const quality = qualityMod.createRoomQuality(env, canvas, host);
  const guides = guidesMod.createRoomGuides(env.scene);
  quality.select('Balanced');
  quality.active(performance.now(), false, [16, 16, 16]);
  const aiming = quality.snapshot();
  await new Promise((resolve) => setTimeout(resolve, 260));
  const refined = quality.refine(performance.now());
  const settled = quality.snapshot();
  const trajectories = {
    cue: { points: [{ x: 80, y: 90 }, { x: 180, y: 90 }] },
    1: { points: [{ x: 180, y: 90 }, { x: 240, y: 120 }] },
    firstObjectId: 1
  };
  guides.update(trajectories, true, { rings: [] });
  const first = guides.stats().rebuilds;
  guides.update(trajectories, true, { rings: [] });
  const reused = guides.stats().rebuilds;
  env.sync(performance.now(), 0);
  env.renderer.render(env.scene, env.camera);
  const before = { width: canvas.width, height: canvas.height, lost: env.renderer.getContext().isContextLost() };
  guides.dispose();
  env.dispose();
  canvas.remove();
  const recoveredCanvas = document.createElement('canvas');
  recoveredCanvas.width = 640;
  recoveredCanvas.height = 360;
  recoveredCanvas.style.width = '640px';
  recoveredCanvas.style.height = '360px';
  host.appendChild(recoveredCanvas);
  const recoveredModel = modelMod.createRoomModel();
  const recovered = await sceneMod.setup(recoveredCanvas, recoveredModel);
  const recoveredQuality = qualityMod.createRoomQuality(recovered, recoveredCanvas, host);
  recoveredQuality.select('Balanced');
  recovered.sync(performance.now(), 0);
  recovered.renderer.render(recovered.scene, recovered.camera);
  const recoveredOk = recovered.models.length === 16 && !recovered.renderer.getContext().isContextLost();
  recovered.dispose();
  return {
    ok: true,
    models: env.models.length,
    aiming,
    refined,
    settled,
    first,
    reused,
    before,
    afterLost: env.renderer.getContext().isContextLost(),
    recovered: recoveredOk
  };
}
"""

with sync_playwright() as pw:
    if engine == 'edge':
        browser = pw.chromium.launch(channel='msedge', headless=True)
    elif engine == 'firefox':
        browser = pw.firefox.launch(headless=True)
    elif engine == 'webkit':
        browser = pw.webkit.launch(headless=True)
    else:
        raise SystemExit(f'unknown browser {engine}')
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.goto(origin + '/#/play-pool', wait_until='domcontentloaded')
    page.wait_for_timeout(800)
    public = page.evaluate(
        """() => ({
          play3d: [...document.querySelectorAll('a')].some((a) => /Play 3D|3D testing|3D experiment/.test(a.textContent || '')),
          lab: Boolean(document.querySelector('[aria-label="Renderer testing"]'))
        })"""
    )
    page.goto(origin + '/#/play-pool/renderers', wait_until='domcontentloaded')
    page.wait_for_timeout(500)
    lab = page.evaluate("() => location.hash")
    page.goto(origin + '/', wait_until='domcontentloaded')
    rendered = None
    last_error = None
    for _ in range(3):
        try:
            rendered = page.evaluate(SETUP)
            last_error = None
            break
        except Exception as error:
            last_error = error
            page.wait_for_timeout(750)
            page.goto(origin + '/', wait_until='domcontentloaded')
    if last_error:
        raise last_error
    browser.close()
    print(json.dumps({'public': public, 'labHash': lab, 'render': rendered}))

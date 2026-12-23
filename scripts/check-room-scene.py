from playwright.sync_api import sync_playwright

SCRIPT = """
async () => {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  canvas.style.width = '640px';
  canvas.style.height = '400px';
  document.body.appendChild(canvas);
  const errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  try {
    const modelMod = await import('/src/components/tenball/renderers/roomModel.js');
    const sceneMod = await import('/src/components/tenball/renderers/roomScene.js');
    const model = modelMod.createRoomModel();
    const env = await sceneMod.setup(canvas, model);
    env.sync(performance.now(), 0);
    env.renderer.render(env.scene, env.camera);
    return { ok: true, models: env.models.length, stick: Boolean(env.stick), errors };
  } catch (e) {
    return { ok: false, error: String(e && e.stack || e), errors };
  }
}
"""

with sync_playwright() as pw:
    for channel in ("chrome", "msedge"):
        browser = pw.chromium.launch(channel=channel, headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.goto("http://localhost:5173/#/play-pool", wait_until="domcontentloaded")
        result = page.evaluate(SCRIPT)
        print(channel, result)
        browser.close()

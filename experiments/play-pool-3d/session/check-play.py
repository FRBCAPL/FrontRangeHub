"""Called-shot, placement, next-game and performance checks for the 8-ball page."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json

here = Path(__file__).resolve().parent
out = {'errors': []}

def summary(page):
    return page.evaluate("""() => {
      const s=window.eightball.snapshot
      return {lifecycle:s.lifecycle, shooter:s.rules.shooter, phase:s.rules.phase, groups:s.rules.eight.groups,
        call:s.rules.call, bih:!!s.table.cueBall.ballInHand, committed:!!s.table.cueBall.placementCommitted,
        cue:[s.table.cueBall.x,s.table.cueBall.y], winner:s.match?.winner??null, wins:s.match?.wins,
        pocketed:s.table.balls.filter(b=>b.visible===false||b.pocketed).map(b=>b.id),
        panel:{turn:document.querySelector('#m-turn').textContent,g1:document.querySelector('#m-g1').textContent,g2:document.querySelector('#m-g2').textContent,result:document.querySelector('#m-result').textContent,bih:document.querySelector('#m-bih').textContent,outcome:document.querySelector('#m-outcome').textContent,notice:document.querySelector('#m-notice').textContent,next: !document.querySelector('#m-next').hidden},
        placing:practice.g.placing}
    }""")

def settle(page):
    page.wait_for_function('window.eightball.snapshot.lifecycle !== "shot_in_flight" && !practice.g.drops.length && !practice.g.follow', timeout=30000)
    page.wait_for_timeout(400)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.on('pageerror', lambda e: out['errors'].append(str(e)[:400]))
    page.on('requestfailed', lambda r: out['errors'].append('failed ' + r.url))
    for attempt in range(3):
        page.goto('http://127.0.0.1:8362/eightball.html')
        try:
            page.wait_for_function('window.eightball && window.practice && document.querySelector("#loading").hidden', timeout=30000)
            break
        except Exception:
            out['errors'].append(f'load attempt {attempt + 1} timed out')

    # Performance: aiming, then break motion.
    page.evaluate("""() => {
      window.__aim=[]; let last=performance.now();
      function f(t){window.__aim.push(t-last);last=t;if(window.__aim.length<240)requestAnimationFrame(f)}
      requestAnimationFrame(f)
    }""")
    for i in range(40):
        page.keyboard.press('ArrowRight' if i % 2 == 0 else 'ArrowLeft')
        page.wait_for_timeout(50)
    page.wait_for_function('window.__aim.length>=240', timeout=20000)
    aim = page.evaluate('window.__aim.slice(5)')

    page.evaluate("""() => {
      window.__move=[]; let last=performance.now(); window.__buffers=new Set();
      function f(t){ if(practice.g.moving){window.__move.push(t-last);window.__buffers.add(room.width+'x'+room.height)} last=t; requestAnimationFrame(f)}
      requestAnimationFrame(f)
    }""")
    page.click('#shoot')
    page.wait_for_function('window.eightball.snapshot.settledShotCount >= 1', timeout=30000)
    settle(page)
    move = page.evaluate('window.__move')
    out['performance'] = {
        'gpu': page.evaluate("""() => { const gl=practice.env.renderer.getContext(); const ext=gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) }"""),
        'viewport': [1920, 1080],
        'quality': page.evaluate("document.querySelector('#quality').value"),
        'buffer': page.evaluate('[room.width, room.height]'),
        'aim': aim,
        'movement': move,
        'movementBuffers': page.evaluate('[...window.__buffers]'),
    }

    # Scratch and ball-in-hand placement through the placement button and a table click.
    page.goto('http://127.0.0.1:8362/eightball.html')
    page.wait_for_function('window.eightball && document.querySelector("#loading").hidden', timeout=60000)
    page.evaluate("""async () => { const {game}=await import('/practice.js'); game.angle=Math.atan2(-150,-100); const s=document.querySelector('#power'); s.value='80'; s.dispatchEvent(new Event('input')); }""")
    page.click('#shoot')
    page.wait_for_function('window.eightball.snapshot.settledShotCount >= 1', timeout=30000)
    settle(page)
    out['scratch'] = {'afterScratch': summary(page)}
    page.keyboard.press('1')
    page.wait_for_timeout(900)
    page.click('#place')
    page.wait_for_timeout(200)
    out['scratch']['placementMode'] = page.evaluate('practice.g.placing')
    # Click a legal point on the overhead table near the left side.
    point = page.evaluate("""async () => {
      const {pos}=await import('/scene.js')
      return null
    }""")
    placed = page.evaluate("() => window.eightball.place(180, 120)")
    out['scratch']['placed'] = placed
    out['scratch']['afterPlacement'] = summary(page)

    # Called shot after the break, using the panel selectors.
    page.goto('http://127.0.0.1:8362/eightball.html')
    page.wait_for_function('window.eightball && document.querySelector("#loading").hidden', timeout=60000)
    page.click('#shoot')
    page.wait_for_function('window.eightball.snapshot.settledShotCount >= 1', timeout=30000)
    settle(page)
    target = page.evaluate("""() => {
      const s=window.eightball.snapshot, c=s.table.cueBall
      const b=s.table.balls.filter(b=>b.visible!==false && b.id!==8).sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0]
      return {id:b.id, angle:Math.atan2(b.y-c.y,b.x-c.x)}
    }""")
    page.select_option('#m-call-ball', str(target['id']))
    page.select_option('#m-call-pocket', 'top-left')
    out['call'] = {'selected': summary(page)['call'], 'target': target}
    page.evaluate("""async angle => { const {game}=await import('/practice.js'); game.angle=angle; const s=document.querySelector('#power'); s.value='55'; s.dispatchEvent(new Event('input')); }""", target['angle'])
    page.click('#shoot')
    page.wait_for_function('window.eightball.snapshot.settledShotCount >= 2', timeout=30000)
    settle(page)
    out['call']['intent'] = page.evaluate('window.eightball.runtime.session.getLastResolvedStrike()?.intent')
    out['call']['after'] = summary(page)
    page.screenshot(path=str(here / 'eightball-after-called-shot.png'))

    # Find a sequence that assigns groups by trying several aimed shots.
    groups_seen = []
    for angle, power in [(0.3, .5), (-0.6, .6), (1.0, .4), (-1.2, .55), (2.4, .5), (0.1, .65), (-2.0, .45)]:
        state = summary(page)
        if state['groups']['1'] or state['groups']['2']:
            break
        if state['lifecycle'] != 'rack_active' or state['pendingDecision'] if 'pendingDecision' in state else False:
            break
        if state['bih'] and not state['committed']:
            page.evaluate('() => window.eightball.place(150,150)')
        page.evaluate("""async ([angle,power]) => { const {game}=await import('/practice.js'); game.angle=angle; const s=document.querySelector('#power'); s.value=String(Math.round(power*100)); s.dispatchEvent(new Event('input')); }""", [angle, power])
        before = page.evaluate('window.eightball.snapshot.settledShotCount')
        page.click('#shoot')
        try:
            page.wait_for_function(f'window.eightball.snapshot.settledShotCount > {before} || window.eightball.snapshot.lifecycle === "awaiting_decision"', timeout=30000)
        except Exception as exc:
            groups_seen.append(str(exc)[:120])
            break
        settle(page)
        groups_seen.append(summary(page))
    out['groupSearch'] = groups_seen

    browser.close()

def fps(samples):
    samples = [s for s in samples if s > 0]
    if not samples:
        return None
    ordered = sorted(samples)
    return {'frames': len(samples), 'fps': round(1000 * len(samples) / sum(samples), 2), 'medianMs': round(ordered[len(ordered)//2], 2), 'p95Ms': round(ordered[int(len(ordered)*.95)], 2)}

out['performance']['aimStats'] = fps(out['performance'].pop('aim'))
out['performance']['movementStats'] = fps(out['performance'].pop('movement'))
(here / 'play-results.json').write_text(json.dumps(out, indent=2))
print(json.dumps({'performance': out['performance'], 'scratch': out['scratch'], 'call': out['call'], 'errors': out['errors']}, indent=2))
for g in out['groupSearch']:
    print(g if isinstance(g, str) else {k: g[k] for k in ['shooter','groups','pocketed','panel']})

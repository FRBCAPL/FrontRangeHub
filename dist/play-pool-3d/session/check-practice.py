"""Confirm the practice room still uses its original controls and simulation."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json

out = {'errors': []}
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-gpu', '--use-angle=d3d11', '--disable-background-timer-throttling'])
    p = b.new_page(viewport={'width': 1440, 'height': 900})
    p.on('pageerror', lambda e: out['errors'].append(str(e)[:400]))
    p.goto('http://127.0.0.1:8362/')
    p.wait_for_function('window.practice && document.querySelector("#loading").hidden', timeout=60000)
    out['adapter'] = p.evaluate('!!globalThis.playPool3DControl')
    out['cueStart'] = p.evaluate('[practice.balls[0].x, practice.balls[0].y]')
    out['buttons'] = p.evaluate("[...document.querySelectorAll('aside button')].filter(b=>!b.hidden).map(b=>b.textContent)")
    for view, key in [('top', '1'), ('low', '3'), ('orbit', '4'), ('high', '2')]:
        p.keyboard.press(key)
        p.wait_for_timeout(100)
        out.setdefault('views', []).append(p.evaluate('practice.view'))
    p.click('#shoot')
    p.wait_for_function('practice.g.shots>0 && !practice.g.moving && !practice.g.drops.length && !practice.g.follow', timeout=30000)
    out['break'] = p.evaluate('({shots:practice.g.shots, visible:practice.balls.filter(b=>b.visible).length, events:practice.g.events, balls:practice.balls.map(b=>[b.id,+b.x.toFixed(4),+b.y.toFixed(4),b.visible])})')
    p.click('#rack')
    p.wait_for_timeout(300)
    out['rerack'] = p.evaluate('({shots:practice.g.shots, visible:practice.balls.filter(b=>b.visible).length, cue:[practice.balls[0].x,practice.balls[0].y]})')
    p.click('#drill')
    p.wait_for_timeout(850)
    p.keyboard.press('Space')
    p.wait_for_function('practice.g.shots>0 && !practice.g.moving && !practice.g.drops.length && !practice.g.follow', timeout=18000)
    out['drillPotted'] = p.evaluate('!practice.balls[3].visible')
    p.click('#reset')
    p.click('#place')
    p.wait_for_timeout(800)
    p.mouse.click(475, 450)
    out['placed'] = p.evaluate('({x:practice.balls[0].x,y:practice.balls[0].y,placing:practice.g.placing})')
    p.click('#rack')
    p.wait_for_timeout(820)
    p.click('#spin', position={'x': 32, 'y': 15})
    out['spin'] = p.evaluate('practice.g.tip')
    box = p.locator('#stroke').bounding_box()
    x = box['x'] + 25
    y = box['y'] + 38
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x, y + 130, steps=5)
    p.keyboard.press('Escape')
    p.mouse.up()
    out['cancelledStrokeShots'] = p.evaluate('practice.g.shots')
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x, y + 170, steps=5)
    p.mouse.move(x, y - 15, steps=6)
    p.mouse.up()
    p.wait_for_function('practice.g.moving', timeout=3000)
    p.keyboard.press('1')
    p.wait_for_timeout(810)
    out['manualStrokeStarted'] = True
    p.wait_for_function('!practice.g.moving && !practice.g.drops.length', timeout=30000)
    out['manualStrokeShots'] = p.evaluate('practice.g.shots')
    b.close()

Path(__file__).with_name('practice-results.json').write_text(json.dumps(out, indent=2))
print(json.dumps({k: v for k, v in out.items() if k != 'break'}, indent=2))
print('break', {k: v for k, v in out['break'].items() if k != 'balls'})

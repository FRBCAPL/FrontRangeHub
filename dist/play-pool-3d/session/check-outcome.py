"""Play aimed shots on the experimental page until GameSession reports a finished game."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json

out = {'shots': [], 'errors': []}
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-gpu', '--use-angle=d3d11', '--disable-background-timer-throttling'])
    p = b.new_page(viewport={'width': 1920, 'height': 1080})
    p.on('pageerror', lambda e: out['errors'].append(str(e)[:300]))
    p.goto('http://127.0.0.1:8362/eightball.html')
    p.wait_for_function('window.eightball && document.querySelector("#loading").hidden', timeout=60000)
    for n in range(45):
        state = p.evaluate("""() => { const s=window.eightball.snapshot; return {life:s.lifecycle, settled:s.settledShotCount, decision:s.pendingDecision, winner:s.match?.winner??null, groups:s.rules.eight.groups, shooter:s.rules.shooter, bih:!!s.table.cueBall.ballInHand, committed:!!s.table.cueBall.placementCommitted, outcome:document.querySelector('#m-outcome').textContent, next:!document.querySelector('#m-next').hidden} }""")
        if state['life'] in ('game_complete', 'match_complete') or state['winner']:
            out['finished'] = state
            break
        if state['decision']:
            buttons = p.locator('#m-decision-actions button')
            if buttons.count():
                buttons.first.click()
                p.wait_for_timeout(300)
            continue
        if state['bih'] and not state['committed']:
            p.evaluate('() => window.eightball.place(150,150)')
        aim = p.evaluate("""() => {
          const s=window.eightball.snapshot, c=s.table.cueBall
          const groups=s.rules.eight.groups||{}, g=groups[s.rules.shooter]
          let candidates=s.table.balls.filter(b=>b.visible!==false&&!b.pocketed)
          if(g==='solids') candidates=candidates.filter(b=>b.id>=1&&b.id<=7)
          if(g==='stripes') candidates=candidates.filter(b=>b.id>=9)
          if(!candidates.length) candidates=s.table.balls.filter(b=>b.visible!==false&&!b.pocketed)
          const b=candidates.sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0]
          return {id:b.id, angle:Math.atan2(b.y-c.y,b.x-c.x)}
        }""")
        if n > 0 and aim['id'] == 8:
            p.select_option('#m-call-ball', '8')
            p.select_option('#m-call-pocket', 'top-right')
        p.evaluate("""async ([angle,power]) => { const {game}=await import('/practice.js'); game.angle=angle; const s=document.querySelector('#power'); s.value=String(power); s.dispatchEvent(new Event('input')); }""", [0 if n == 0 else aim['angle'], 90 if n == 0 else 48])
        before = p.evaluate('window.eightball.snapshot.settledShotCount')
        p.click('#shoot')
        try:
            p.wait_for_function(f'window.eightball.snapshot.settledShotCount > {before} || ["awaiting_decision","game_complete","match_complete"].includes(window.eightball.snapshot.lifecycle)', timeout=30000)
        except Exception as exc:
            out['errors'].append(str(exc)[:160])
            break
        p.wait_for_timeout(350)
        out['shots'].append(p.evaluate("""() => {const s=window.eightball.snapshot; return {settled:s.settledShotCount, life:s.lifecycle, shooter:s.rules.shooter, groups:s.rules.eight.groups, left:s.table.balls.filter(b=>b.visible!==false&&!b.pocketed).map(b=>b.id), result:document.querySelector('#m-result').textContent, outcome:document.querySelector('#m-outcome').textContent}}"""))
    final = p.evaluate("""() => {const s=window.eightball.snapshot; return {life:s.lifecycle, winner:s.match?.winner??null, wins:s.match?.wins, outcome:document.querySelector('#m-outcome').textContent, next:!document.querySelector('#m-next').hidden}}""")
    out['final'] = final
    if final['next']:
        p.click('#m-next')
        p.wait_for_timeout(500)
        out['afterNext'] = p.evaluate("""() => {const s=window.eightball.snapshot; return {life:s.lifecycle, phase:s.rules.phase, settled:s.settledShotCount, visible:s.table.balls.filter(b=>b.visible!==false).length, outcome:document.querySelector('#m-outcome').textContent, wins:s.match?.wins}}""")
    p.screenshot(path=str(Path(__file__).with_name('eightball-outcome.png')))
    b.close()

Path(__file__).with_name('outcome-results.json').write_text(json.dumps(out, indent=2))
print(json.dumps({k: out.get(k) for k in ['finished', 'final', 'afterNext', 'errors']}, indent=2))
print('shots', len(out['shots']))
if out['shots']:
    print(out['shots'][-1])

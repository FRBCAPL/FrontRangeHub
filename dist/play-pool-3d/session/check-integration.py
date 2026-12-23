"""Browser checks for the experimental GameSession-powered 8-ball page."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, math

here = Path(__file__).resolve().parent
reference = {}

scenarios = [
 ('break', [{'angle': 0, 'power': .9}]),
 ('soft break', [{'angle': 0, 'power': .12}]),
 ('break then straight follow-up', [{'angle': 0, 'power': .9}, {'angle': .4, 'power': .35}]),
 ('cut with follow', [{'angle': 0, 'power': .9}, {'angle': -.25, 'power': .45, 'tip': [0, .6]}]),
 ('draw and side spin', [{'angle': 0, 'power': .75, 'tip': [0, -.6]}, {'angle': .15, 'power': .4, 'tip': [.6, .1]}]),
 ('scratch attempt toward corner', [{'angle': math.atan2(0-150, 0-100), 'power': .8}, {'angle': math.pi, 'power': .7}]),
 ('consecutive shots', [{'angle': 0, 'power': .9}, {'angle': 1.1, 'power': .25}, {'angle': -1.4, 'power': .3}, {'angle': 2.2, 'power': .2}]),
]

SUMMARY = """() => {
 const e=window.eightball, s=e.snapshot, t=s.table
 const ball=b=>({id:b.id,x:b.x,y:b.y,visible:b.visible!==false&&!b.pocketed,pocketedPocket:b.pocketedPocket??null})
 const shown=e.presentation.balls
 const sources=[t.cueBall,...t.balls]
 const projection=e.runtime.getRenderProjection()
 const renderSources=[projection.cueBall,...projection.balls]
 const displayMatches=renderSources.every(b=>{const i=(b.id===undefined||b.id==='cue')?0:Number(b.id);const v=shown[i];return v&&Math.abs(v.x-b.x)<1e-9&&Math.abs(v.y-b.y)<1e-9&&v.visible===(b.visible!==false&&!b.pocketed)})
 return {
  lifecycle:s.lifecycle, shooter:s.rules?.shooter, phase:s.rules?.phase,
  groups:s.rules?.eight?.groups??null, settled:s.settledShotCount,
  ballInHand:Boolean(t.cueBall.ballInHand), placementCommitted:Boolean(t.cueBall.placementCommitted),
  pendingDecision:s.pendingDecision?{kind:s.pendingDecision.kind,toPlayer:s.pendingDecision.toPlayer,options:s.pendingDecision.options}:null,
  winner:s.match?.winner??null, wins:s.match?.wins??null, call:s.rules?.call??null,
  table:{cue:ball({...t.cueBall,id:'cue'}),balls:t.balls.map(ball).sort((a,b)=>a.id-b.id)},
  strike:e.runtime.session.getLastResolvedStrike()?.strike??null,
  displayMatches,
  owner:e.runtime.getAnimationOwnerId(),
  panel:{turn:document.querySelector('#m-turn').textContent,result:document.querySelector('#m-result').textContent,bih:document.querySelector('#m-bih').textContent,decision:document.querySelector('#m-decision').textContent,outcome:document.querySelector('#m-outcome').textContent,g1:document.querySelector('#m-g1').textContent,g2:document.querySelector('#m-g2').textContent}
 }
}"""

def compare(a, b):
    keys = ['lifecycle','shooter','phase','groups','settled','ballInHand','placementCommitted','pendingDecision','winner','wins','call','table']
    diffs = [k for k in keys if a.get(k) != b.get(k)]
    sa, sb = a.get('strike') or {}, b.get('strike') or {}
    for k in ['vx','vy','spinFollow','spinSide','resolvedAngle','resolvedPower','policyProfile']:
        if sa.get(k) != sb.get(k):
            diffs.append('strike.' + k)
    return diffs

results = {'scenarios': [], 'errors': []}
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.on('pageerror', lambda e: results['errors'].append(str(e)[:400]))
    page.on('console', lambda m: results['errors'].append(m.text[:400]) if m.type == 'error' else None)

    page.goto('http://127.0.0.1:8362/eightball.html')
    page.wait_for_function('window.eightball && document.querySelector("#loading").hidden', timeout=60000)
    refs = page.evaluate("""async () => {
      const m = await import('/session/browser-reference.js')
      return m.scenarios.map(m.referenceScenario)
    }""")
    reference = {r['name']: r for r in refs}
    (here / 'browser-reference.json').write_text(json.dumps(refs, indent=2))

    for name, shots in scenarios:
        page.goto('http://127.0.0.1:8362/eightball.html')
        page.wait_for_function('window.eightball && window.practice && document.querySelector("#loading").hidden', timeout=60000)
        initial = page.evaluate(SUMMARY)['table']
        initial_same = initial == reference[name]['initial']
        page.evaluate("""() => {
          window.__owners = new Set(); window.__flightFrames = 0;
          const rt = window.eightball.runtime;
          const step = rt.session.stepPhysicsFrame.bind(rt.session);
          window.__steps = 0;
          rt.session.stepPhysicsFrame = (opts) => { window.__steps++; if (opts && opts.ownerId) window.__owners.add(opts.ownerId); return step(opts); };
        }""")
        observed = []
        camera_views = []
        for index, shot in enumerate(shots):
            before = page.evaluate(SUMMARY)
            if before['pendingDecision']:
                observed.append({'blocked': 'pending decision', 'state': before})
                break
            if before['ballInHand'] and not before['placementCommitted']:
                page.evaluate("() => window.eightball.place(150,150)")
            tip = shot.get('tip', [0, 0])
            page.evaluate("""async ([angle, tip, power]) => {
              const {game} = await import('/practice.js');
              const {tipToEnglish} = await import('/physics/strokeLab/tipEnglish.js');
              game.angle = angle; game.tip = tipToEnglish(tip[0], tip[1]);
              const slider = document.querySelector('#power'); slider.value = String(Math.round(power*100)); slider.dispatchEvent(new Event('input'));
            }""", [shot['angle'], tip, shot['power']])
            page.click('#shoot')
            page.wait_for_function('window.eightball.snapshot.lifecycle !== "rack_active" || window.eightball.shotLog.at(-1)?.ok === false', timeout=5000)
            if name == 'break then straight follow-up' and index == 1:
                for key in ['1', '3', '4', '2']:
                    page.keyboard.press(key)
                    page.wait_for_timeout(120)
                    camera_views.append(page.evaluate('practice.view'))
            page.wait_for_function('!["shot_in_flight"].includes(window.eightball.snapshot.lifecycle) && !practice.g.drops.length && !practice.g.follow', timeout=30000)
            page.wait_for_timeout(350)
            observed.append(page.evaluate(SUMMARY))

        expected = [s for s in reference[name]['steps'] if 'state' in s]
        actual = [s for s in observed if 'state' not in s or True]
        actual_states = [s['state'] if 'state' in s else s for s in observed]
        diffs = []
        for i, (exp, act) in enumerate(zip(expected, actual_states)):
            d = compare(exp['state'], act)
            if d:
                diffs.append({'shot': i + 1, 'fields': d})
        results['scenarios'].append({
            'name': name,
            'initialSame': initial_same,
            'matched': initial_same and not diffs and len(expected) == len(actual_states),
            'differences': diffs,
            'displayMatches': all(s.get('displayMatches', True) for s in actual_states),
            'steps': page.evaluate('window.__steps'),
            'owners': page.evaluate('[...window.__owners]'),
            'cameraViews': camera_views,
            'final': {k: actual_states[-1].get(k) for k in ['lifecycle','shooter','phase','groups','settled','ballInHand','pendingDecision','panel']},
            'log': page.evaluate('window.eightball.shotLog.map(s=>({ok:s.ok,power:s.power,profile:s.resolved?.policyProfile,angle:s.resolved?.resolvedAngle,powerResolved:s.resolved?.resolvedPower,spinFollow:s.resolved?.spinFollow,spinSide:s.resolved?.spinSide}))')
        })
        print(name, 'matched' if results['scenarios'][-1]['matched'] else results['scenarios'][-1]['differences'])

    # Decision buttons on an illegal break.
    page.goto('http://127.0.0.1:8362/eightball.html')
    page.wait_for_function('window.eightball && document.querySelector("#loading").hidden', timeout=60000)
    page.evaluate("""() => { const s=document.querySelector('#power'); s.value='12'; s.dispatchEvent(new Event('input')); }""")
    page.click('#shoot')
    page.wait_for_function('window.eightball.snapshot.lifecycle === "awaiting_decision"', timeout=30000)
    buttons = page.locator('#m-decision-actions button').all_text_contents()
    decision_before = page.evaluate(SUMMARY)
    if buttons:
        page.locator('#m-decision-actions button').first.click()
        page.wait_for_timeout(400)
    decision_after = page.evaluate(SUMMARY)
    results['decision'] = {'buttons': buttons, 'before': decision_before['pendingDecision'], 'afterLifecycle': decision_after['lifecycle'], 'afterDecision': decision_after['pendingDecision'], 'afterShooter': decision_after['shooter'], 'phase': decision_after['phase']}

    # Practice room still shoots through its own path.
    page.goto('http://127.0.0.1:8362/')
    page.wait_for_function('window.practice && document.querySelector("#loading").hidden', timeout=60000)
    practice_before = page.evaluate('({control:!!globalThis.playPool3DControl, eightball:!!window.eightball, cue:[practice.balls[0].x,practice.balls[0].y], shots:practice.g.shots})')
    page.click('#shoot')
    page.wait_for_function('practice.g.shots>0 && !practice.g.moving && !practice.g.drops.length && !practice.g.follow', timeout=30000)
    practice_after = page.evaluate('({shots:practice.g.shots, moving:practice.g.moving, visible:practice.balls.filter(b=>b.visible).length, cue:[practice.balls[0].x,practice.balls[0].y]})')
    results['practice'] = {'before': practice_before, 'after': practice_after}

    results['gpu'] = page.evaluate("""() => { const gl=practice.env.renderer.getContext(); const ext=gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }""")
    browser.close()

(here / 'integration-results.json').write_text(json.dumps(results, indent=2))
print(json.dumps({k: results[k] for k in ['decision','practice','gpu','errors']}, indent=2))

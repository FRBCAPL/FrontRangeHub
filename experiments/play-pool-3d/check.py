from pathlib import Path
exec(Path('test.py').read_text(encoding='utf-8-sig').split(' for i,n in enumerate')[0]+"""
 p.click('#drill');p.wait_for_timeout(920)
 p.mouse.click(720,675)
 assert abs(ev('practice.g.angle')-1.5708)<.01
 p.click('#shoot')
 p.wait_for_function('!practice.balls[0].visible')
 p.wait_for_function('practice.g.placing&&!practice.g.drops.length')
 print('scratch',ev('practice.g.events'))
 p.mouse.click(720,575)
 assert ev('practice.balls[0].visible&&!practice.g.placing')
 p.mouse.click(720,260)
 p.keyboard.press('Space')
 p.wait_for_function('practice.g.shots==2&&!practice.g.moving')
 print('repeat',ev('practice.g.events'))
 assert ev('practice.g.events.pocket===1')
 p.click('#rack');p.wait_for_timeout(1000)
 pred=ev('''async()=>{const P=await import('/physics/engine/poolPhysics.js'),S=await import('/physics/strokeLab/strokeMath.js');
 const [cue,...rest]=structuredClone(practice.balls);P.applyStrike(cue,S.resolveLabStrokeStrike({angle:0,power:.9}).strike);P.simulateUntilRest(cue,rest);return [cue,...rest].map(b=>[b.x,b.y,b.visible])}''')
 p.keyboard.press('Space');p.wait_for_function('practice.g.moving')
 p.wait_for_timeout(390);p.screenshot(path='break.png')
 p.wait_for_function('!practice.g.moving')
 assert ev('practice.balls.map(b=>[b.x,b.y,b.visible])')==pred
 print('All 16 final positions and visibility match simulateUntilRest')
 p.keyboard.press('d');assert p.locator('#stats').is_visible()
 p.keyboard.press('d');assert not p.locator('#stats').is_visible()
 p.mouse.move(680,410);p.mouse.down(button='right');p.mouse.move(920,360,steps=5);p.mouse.up(button='right')
 assert ev('practice.view')=='orbit'
 p.mouse.wheel(0,-150);p.wait_for_timeout(900)
 print('camera, zoom and diagnostics passed')
 b.close()
""")

from pathlib import Path
src=Path('continuity.py').read_text(encoding='utf-8-sig')
src=src.replace(' p.keyboard.press(\'3\');shot', ' p.keyboard.press(\'3\');shot')
src=src.replace(' def wait():', ''' def shot(n):p.wait_for_timeout(950)
 def wait():''')
src=src.replace(" print('PASS')", """ print('PASS')
 p.select_option('#quality','High')
 wait()
 print('High idle',ev('[room.width,room.height]'))
 assert ev('room.width===2160')
 assert ev('''async()=>{
   const r=practice.env.renderer,orig=r.render
   let draws=0
   r.render=function(...args){draws++;return orig.apply(this,args)}
   await new Promise(done=>setTimeout(done,600))
   r.render=orig;return draws===0
 }''')
 print('PASS zero stationary redraws')
 p.keyboard.press('d');wait()
 print('Diagnostics',p.locator('#stats').inner_text())
 p.keyboard.press('d')
 p.click('#rack');wait();p.keyboard.press('3');wait()
 p.keyboard.press('Space')
 p.wait_for_function('practice.g.moving')
 p.wait_for_timeout(500)
 print('motion',ev('[room.width,room.height]'))
 assert ev('room.width===1440')
 p.wait_for_function('!practice.g.moving');p.wait_for_timeout(1400)
 assert ev('room.width===2160')
 print('PASS post-shot restoration')
 """)
exec(src)

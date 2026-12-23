from pathlib import Path
exec(Path('test.py').read_text(encoding='utf-8-sig').split(' for i,n in enumerate')[0]+"""
 def wait():p.wait_for_timeout(870)
 def state():return ev('[practice.g.angle,practice.g.tip.tipX,practice.g.tip.tipY,+power.value]')
 def heading():return ev('''()=>{const m=practice.env.camera.matrixWorld.elements;return [m[0],m[2]]}''')
 def bounds():
  return ev('''()=>{const c=practice.env.camera;return [-1.27,1.27].flatMap(x=>[-.578,.578].map(z=>c.position.clone().set(x,0,z).project(c).toArray()))}''')
 def fit():
  print('bounds',bounds())
  assert all(abs(x)<.81 and abs(y)<.76 for x,y,z in bounds())
 p.click('#drill');wait()
 p.mouse.click(740,284)
 shot('standard-cut')
 prediction=ev('practice.guides.current.target')
 assert prediction['id']==3
 rail=next(q for q in prediction['path'] if q[2]=='rail')
 # Inspect the actual visible line buffer. The outgoing segment must end at that rail.
 assert ev('''([x,y])=>{
  const g=practice.env.scene.children.find(o=>o.children.some(m=>m.isLineSegments2))
  const geom=g.children.find(m=>m.isLineSegments2).geometry
  const a=geom.attributes.instanceEnd,b=geom.attributes.instanceStart,color=geom.attributes.instanceColorStart
  const k=2.54/540.77,tx=(x-300.385)*k,tz=(y-147.34)*k
  return Array.from({length:geom.instanceCount},(_,i)=>i).some(i=>color.getZ(i)<.1&&Math.hypot(a.getX(i)-tx,a.getZ(i)-tz)<.00001)
 }''',rail[:2])
 p.click('#shoot');p.wait_for_function('practice.g.moving')
 p.wait_for_function('!practice.g.moving')
 assert ev('[practice.balls[3].x,practice.balls[3].y]')==[prediction['x'],prediction['y']]
 print('Standard gold rail endpoint and actual cut matched')
 p.click('#reset');wait();p.mouse.click(740,284)
 p.keyboard.press('3');shot('standard-cue')
 p.keyboard.press('1');wait();fit()
 p.click('#orient');wait();assert abs(heading()[1])<.001
 p.mouse.click(720,283);p.keyboard.press('3');shot('standard-straight')
 p.keyboard.press('1');shot('standard-pot')
 p.click('#rack');wait()
 p.click('#spin',position={'x':29,'y':18})
 p.keyboard.press('3');wait()
 p.mouse.move(450,431);p.mouse.down();p.mouse.move(845,431,steps=6);p.mouse.up()
 p.wait_for_timeout(150)
 before=state();h=heading();print('before',before,h)
 p.keyboard.press('1')
 for i in range(6):
  p.wait_for_timeout(130)
  assert max(abs(a-b) for a,b in zip(heading(),h))<.001,(heading(),h)
 fit();shot('heading-diagonal')
 p.mouse.move(520,456);p.mouse.down(button='right');p.mouse.move(710,456,steps=10);p.mouse.up(button='right');wait()
 assert ev('practice.view')=='top'
 assert heading()!=h and state()==before
 fit()
 p.click('#orient');wait();assert abs(heading()[1])<.001 and state()==before
 p.keyboard.press('3');wait()
 print('after',state(),heading())
 assert state()==before and max(abs(a-b) for a,b in zip(heading(),h))<.001
 p.click('#rack');wait();p.keyboard.press('3');wait();h=heading()
 p.keyboard.press('1');wait();fit()
 assert max(abs(a-b) for a,b in zip(heading(),h))<.001
 print('PASS')
 b.close()
""")

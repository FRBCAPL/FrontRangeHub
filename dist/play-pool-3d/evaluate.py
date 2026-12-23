from pathlib import Path
exec(Path('test.py').read_text(encoding='utf-8-sig').split(' for i,n in enumerate')[0]+"""
 p.wait_for_function('practice.guides.current?.complete')
 print(ev('practice.guides.stats'))
 rows=ev("async()=> (await import('./validation.js')).validate()")
 Path('validation.json').write_text(json.dumps(rows,indent=2))
 for r in rows:print(r['name'],r['first'],r['preRails'],r['objectRails'],r['pockets'],r['err'],r['traceError'],round(r['ms'],1))
 b.close()
""")

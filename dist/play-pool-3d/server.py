from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit,unquote
here=Path(__file__).resolve().parent
front=here.parents[1]
art=here.parent/'hero-table'
roots={'three':front/'node_modules/three','maps':art/'studio-study/assets/browser','balls':art/'assets/textures','physics':front/'src/components/tenball'}
allowed={'constants.js','shotPowerDifficulty.js','engine/poolPhysics.js','strokeLab/labConfig.js','strokeLab/strokeMath.js','strokeLab/tipEnglish.js'}
# Read-only production modules used by the experimental GameSession page.
# The practice room does not request these paths.
session_prefixes=('session/','rules/')
session_files={'gameRules.js','matchFormat.js','computerOpponent.js','eightBallLogic.js','onePocketLogic.js','shotPowerSuggestion.js','admin/playPoolAdminStore.js'}
class Local(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  url=unquote(urlsplit(path).path).strip('/') or 'index.html'
  if url=='table.glb':return str(art/'comparison/D.glb')
  if url=='resin.png':return str(art/'corner-lab/resin.png')
  prefix,_,part=url.partition('/')
  root=roots.get(prefix,here)
  if root==here:part=url
  p=(root/part).resolve()
  session_module=prefix=='physics' and p.suffix=='.js' and (part in session_files or part.startswith(session_prefixes))
  if (prefix=='physics' and part not in allowed and not session_module) or not p.is_relative_to(root) or p.suffix not in {'.html','.js','.css','.jpg','.png'}:return str(here/'missing')
  return str(p)
 def log_message(self,*args):pass
ThreadingHTTPServer(('127.0.0.1',8362),Local).serve_forever()

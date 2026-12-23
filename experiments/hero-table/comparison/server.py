from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import urllib.parse
root=Path(__file__).resolve().parents[1]
three=root.parents[1]/'node_modules/three'
class Local(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  s=urllib.parse.unquote(urllib.parse.urlsplit(path).path).lstrip('/')
  base=three if s.startswith('three/') else root
  if base==three:s=s[6:]
  p=(base/s).resolve()
  if not p.is_relative_to(base) or p.suffix not in ['.glb','.gltf','.bin','.hdr','.jpg','.jpeg','.js','.css','.png','.html','.webp']:return str(root/'missing')
  return str(p)
 def log_message(self,*args):pass
ThreadingHTTPServer(('127.0.0.1',8357),Local).serve_forever()

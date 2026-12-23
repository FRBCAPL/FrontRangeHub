from PIL import Image
import json,struct,io
b=open('../external-models/3dvalley-table.glb','rb').read();n=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+n]);print(g['materials'])
out=Image.new('RGB',(768,384))
for i,t in enumerate(g['images']):
 v=g['bufferViews'][t['bufferView']];a=28+n+v.get('byteOffset',0);img=Image.open(io.BytesIO(b[a:a+v['byteLength']]))
 out.paste(img.resize((384,384)),(i*384,0))
out.save('atlas.jpg',quality=90)

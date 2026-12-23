from PIL import Image,ImageDraw
from pathlib import Path
views='approach throat detail sight line'.split()
s=Image.new('RGB',(1280,5*392),'#101317')
d=ImageDraw.Draw(s)
for i,v in enumerate(views):
 for j,k in enumerate('AB'):
  f=Path(k+'-'+v+'.png')
  if f.exists():
   x,y=j*640,i*392
   s.paste(Image.open(f).resize((640,360),Image.Resampling.LANCZOS),(x,y+32))
   d.text((x+12,y+9),('A    CYCLES' if not j else 'B    WEBGL')+'    /    '+v.upper(),fill='white')
s.save('Comparison.jpg',quality=95)



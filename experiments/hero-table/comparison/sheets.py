from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
def sheet(keys,views,name,w):
 h=w*9//16;im=Image.new('RGB',(w*len(keys),(h+32)*len(views)),'#111821');d=ImageDraw.Draw(im)
 for j,v in enumerate(views):
  for i,k in enumerate(keys):
   x=i*w;y=j*(h+32)
   p=Path('shots/'+k+'-'+v+'.png')
   if p.exists():
    try:im.paste(Image.open(p).convert('RGB').resize((w,h),Image.Resampling.LANCZOS),(x,y+32))
    except:continue
   d.text((x+9,y+5),k+'   /   '+v,fill='#efe0ba',font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',15))
 im.save(name+'.jpg',quality=94)
views='shooting standing corner side overhead equipment wide orbit'.split()
sheet('ABCD',views,'comparison',576)
sheet(['Aclay','Bclay','Cclay','Dclay'],views[:5],'clay',512)
sheet(['B','Blite','C','Clite','D','Dlite'],views[:5],'reduction',416)
sheet(['Aorig','A','Dorig','D'],views[:5],'finish',448)
sheet('D',['corner','side','standing'],'detail',560)
sheet('BC',['standing','corner','side'],'externals',480)
sheet(['Aclay','Bclay','Cclay','Dclay'],['profile'],'cabinet',540)

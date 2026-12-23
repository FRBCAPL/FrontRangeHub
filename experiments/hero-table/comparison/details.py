from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
def crops(groups,views,name,w=360,h=225):
 dst=Image.new('RGB',(w*len(groups),len(views)*(h+26)),'#151e28');d=ImageDraw.Draw(dst)
 for i,k in enumerate(groups):
  for j,(v,cx,cy) in enumerate(views):
   im=Image.open(f'shots/{k}-{v}.png');x=i*w;y=j*(h+26)
   dst.paste(im.crop((cx-w//2,cy-h//2,cx+w//2,cy+h//2)),(x,y+26))
   d.text((x+10,y+3),k+'  /  '+v,fill='white',font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',14))
 dst.save(name+'.jpg',quality=96)
crops('ABCD',[('corner',960,490),('side',960,430),('shooting',960,732)],'closeups')
crops(['Bclay','Cclay','Dclay'],[('corner',960,480),('side',960,430),('standing',650,765)],'shape')
crops(['B','Blite','C','Clite','D','Dlite'],[('corner',960,490),('side',960,430)],'lod',250,180)

# Analytic six-spot UV artwork with subpixel coverage, independent of scene lighting.
from PIL import Image
from math import pi,cos,sin,acos
from array import array
w,h=2048,1024
row=[max(abs(cos(2*pi*(i+.5)/w)),abs(sin(2*pi*(i+.5)/w))) for i in range(w)]
data=bytearray()
for j in range(h):
 t=pi*(j+.5)/h
 a,b=abs(cos(t)),sin(t)
 for k in row:
  f=max(0,min(1,.5+(.19-acos(max(a,k*b)))*h/pi))
  data.extend((round(237-64*f),round(232-213*f),round(219-197*f)))
Image.frombytes('RGB',(w,h),bytes(data)).save('resin.png')

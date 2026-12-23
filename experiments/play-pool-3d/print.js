import * as T from 'three'

// Match the original equatorial band and opposite medallions. Use square
// angular texels and antialiased glyph coverage instead of thresholded ink.
export function ballPrint(source,number){
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const ctx=canvas.getContext('2d')
 ctx.drawImage(source.image,0,0,512,512)
 const color=(x,y)=>'rgb('+[...ctx.getImageData(x,y,1,1).data].slice(0,3).join(',')+')'
 const base=color(128,256),cap=color(128,8)
 ctx.fillStyle=cap;ctx.fillRect(0,0,1024,512)
 ctx.fillStyle=base
 if(number>=9)ctx.fillRect(0,159,1024,194)
 else ctx.fillRect(0,0,1024,512)
 const r=512*.43/Math.PI
 for(const x of [0,512,1024]){
  ctx.fillStyle='#f3efe3'
  ctx.beginPath();ctx.arc(x,256,r,0,2*Math.PI);ctx.fill()
  ctx.fillStyle='#0b0c10'
  ctx.font='900 112px Arial, sans-serif'
  ctx.textAlign='center'
  const text=String(number),metrics=ctx.measureText(text)
  const h=metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent
  ctx.fillText(text,x,256+h/2,number>9?106:72)
  if(number===6||number===9)ctx.fillRect(x-19,303,38,6)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping
 return map
}

// Set once at rack time, then let the original world-space roll take over.
// +X is the number face, +Y the top of the print.
const n=new T.Vector3(-.35,.8,.48).normalize()
const right=new T.Vector3(1,0,0).addScaledVector(n,-n.x).normalize()
const north=n.clone().cross(right)
const rackPose=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(n,north,right.negate()))
export function setRackPose(b,i){
 if(!i)b.rotation.set(-.98,Math.PI*.5,0)
 else b.quaternion.copy(rackPose)
}


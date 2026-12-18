const {wheelResolver}=require('./resample')
const {toneFace}=require('./finishes')
const {getWheel,cars}=require('./catalog')
const {bodyAssets,geometry,paintBody}=require('./bodies')
const {resolvePath,files}=require('./bridge')
const TAU=Math.PI*2,cut=v=>Math.min(1,Math.max(0,v))
const canvas=(width,height=width)=>wx.createOffscreenCanvas({type:'2d',width,height})
function loadOne(owner,name){
 return resolvePath(name).then(path=>new Promise((resolve,reject)=>{
   const im=owner.createImage()
   let done=false
   const end=ok=>{
     if(done)return
     done=true;clearTimeout(timer)
     im.onload=null;im.onerror=null
     if(files[name][0]){try{wx.getFileSystemManager().unlinkSync(path)}catch(e){}}
     if(!ok)return reject(Error('无法读取 '+name))
     try{
       if(!['brake','face'].includes(files[name][2]))return resolve(im)
       const n=im.width
       if(!n||im.height!==n*2)throw Error(name)
       const cv=canvas(n),ctx=cv.getContext('2d')
       ctx.drawImage(im,0,0,n,n,0,0,n,n)
       const raw=ctx.getImageData(0,0,n,n)
       ctx.drawImage(im,0,n,n,n,0,0,n,n)
       const alpha=ctx.getImageData(0,0,n,n).data
       for(let i=0;i<alpha.length;i+=4){
         const a=alpha[i+1]
         raw.data[i+3]=a<14?0:a>241?255:a
       }
       ctx.putImageData(raw,0,0);resolve(cv)
     }catch(e){reject(e)}
   }
   const timer=setTimeout(()=>end(false),18000)
   im.onload=()=>end(true);im.onerror=()=>end(false);im.src=path
 }))
}
function pixels(im){
 const c=im.getContext('2d')
 return c.getImageData(0,0,im.width,im.height)
}
function radial(c,x,y,r,colors){
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  for(const [p,color] of colors)grad.addColorStop(p,color)
  return grad
}
function disk(c,x,y,r,color) {
  c.fillStyle=color
  c.beginPath();c.arc(x,y,r,0,TAU);c.fill()
}
function ring(c,r,width,color) {
  c.strokeStyle=color;c.lineWidth=width
  c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()
}
// Reuse the original frontal geometry for every color. Only native front
// photographs can take the direct atlas route. Gallery references never enter it.
function wheelFaces(load,valid){
  const cache=new Map()
  const reference='front/bbs-lmr-7y-sld'
  let plate,source,sourceKey
  return async (s,n)=>{
    const w=getWheel(s.wheel),f=w.finishes[s.finish]
    if(cache.has(f)){
      const cached=cache.get(f)
      cache.delete(f)
      cache.set(f,cached)
      return cached
    }
    const hardware=(f.shot&&f.shot.hardware)||
      (Object.prototype.hasOwnProperty.call(specific,f.asset)?specific[f.asset]:fitments[w.id])
    const darkLip=w.id===0&&f.lip==='BKBD'
    if(!plate&&(hardware||darkLip||f.asset===reference)){
      plate=await load(reference)
      if(!valid(n))return null
    }
    if(sourceKey!==f.asset){
      source=f.asset===reference?plate:await load(f.asset)
      sourceKey=f.asset
      if(!valid(n))return null
    }
    const result=finishFace(source,w,f,hardware,plate,darkLip)
    if(cache.size>=3)cache.delete(cache.keys().next().value)
    cache.set(f,result)
    return result
  }
}
function finishFace(im,w,f,hardware,plate,darkLip){
  const direct=w.option||f.raw
  if(direct&&!hardware)return im
  const result=canvas(im.width)
  const ctx=result.getContext('2d')
  if(direct){
    ctx.drawImage(im,0,0)
  }else{
    const img=pixels(im)
    if(darkLip){
      // The two LM-R photographs share their crop. Retain the dark inner
      // channel and recover the polished surface from the silver lip.
      const bright=pixels(plate).data
      const {width:n,data:d}=img
      for(let i=0;i<n*n;i++){
        const r=Math.hypot(i%n+.5-n/2,(i/n|0)+.5-n/2)*480/n
        if(r<=210)continue
        const blend=cut((r-210)/6)
        for(let c=4*i;c<4*i+3;c++)d[c]+=(bright[c]-d[c])*blend
      }
    }
    toneFace(img,w,f)
    ctx.putImageData(img,0,0)
  }
  if(hardware)installHardware(ctx,hardware,plate,result.width)
  return result
}
function backdrop(c,w,h,ground) {
  const bg=c.createLinearGradient(0,0,0,h)
  bg.addColorStop(0,'#e8ebef');bg.addColorStop(.66,'#e2e5ea')
  bg.addColorStop(.81,'#d7dbe0');bg.addColorStop(1,'#cdd1d7')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  c.save();c.translate(w*.49,ground-h*.33);c.scale(w*.64,h*.97)
  c.fillStyle=radial(c,0,0,1,[[0,'#ffffff'],[.48,'rgba(255,255,255,0.596)'],[1,'rgba(255,255,255,0.0)']]);c.fillRect(-1.4,-2,3,4)
  c.restore()
  const floor=c.createLinearGradient(0,ground-h*.22,0,ground+h*.18)
  floor.addColorStop(0,'rgba(201,205,211,0.0)');floor.addColorStop(.4,'rgba(201,205,211,0.267)');floor.addColorStop(1,'rgba(250,251,252,0.267)')
  c.fillStyle=floor;c.fillRect(0,0,w,h)
}
// Rotor diameters are fixed to the car. Only the rim scales with the selected wheel size.
// Each brake layer spans 480 mm, with 380 mm front and 370 mm rear swept discs.
const bmw={axles:[{x:447,y:563,j:0},{x:1559,y:561,j:1}],
  width:1802,height:601,cx:1027,cy:405,ground:705,inch:11.29,tireR:144}
const axleRadius=(frame,axle)=>axle.j&&frame.rearR?frame.rearR:frame.tireR
function contactShadow(c,frame){
  function shade(x,y,rx,ry,opacity){
    c.save();c.translate(x,y);c.scale(rx,ry)
    disk(c,0,0,1,radial(c,0,0,1,[[0,'rgba(13,16,22,'+opacity+')'],
      [.62,'rgba(13,16,22,'+opacity*.68+')'],[1,'rgba(13,16,22,0)']]))
    c.restore()
  }
  const {cx,width,ground,tireR:r,axles}=frame
  shade(cx,ground-r*.075,width*.56,r*.31,.31)
  shade(cx,ground-r*.035,width*.49,r*.15,.45)
  for(const a of axles){
    shade(a.x,ground-r*.015,r*1.02,r*.105,.68)
    shade(a.x,ground-r*.01,r*.48,r*.042,.9)
  }
}
// Bore centres are measured on the corrected 480-unit wheel plane.
// Entries store pitch radius, clockwise angle from 12 o'clock, head radius, count.
const fitments={
  1:[47,17,8.5],3:[52,-32,8.6],4:[48,18,8.8],5:[53,-18,8.4],
  7:[51,0,8.7],10:[45,18,8.5],11:[48,-4,8.8],12:[52,1,9.8],
  20:[52,0,9],21:[48,0,9.5],22:[46,6,10.4],23:[46,0,8],
  25:[46,-1,10],26:[46,0,9],27:[50,1,11.9],28:[47,-1,10.4],
  29:[48,3,11.3],30:[52,0,9.5],31:[68,30,11,6],32:[44.5,36,11],
  33:[50,0,13.4],35:[46,0,9.2],36:[51,0,11.7],37:[56,-3,10.8,4],
  38:[46,0,12.5],39:[49,36,9.2],40:[52,36,9.1],41:[50,0,9.6],
  513:[54,0,11],666:[51,0,11],763:[55,0,11],788:[53,0,11],
  826:[50,0,10],827:[47,0,10],
  42:[48,0,9],44:[45,0,8.1],825:[46,36,10],1000:[46,-2,9.8]
}
const specific={
  'front/advan-gt-beyond-photo-tbk':[46.5,17,8.6],
  'front/bbs-fir-evo-g87-cg':[46.5,-2,10.4],
  'front/advan-gt-premium-photo-tbp':[46,0,8.4],
  'front/advan-gt-premium-photo-gbp':[44,17,8.6],
  'front/bbs-rid-photo':[49,-4,8.6],
  'front/bbs-rid-photo-ds':[47,0,8.5],
  'front/bmw-666-2':[51,0,11],'front/bmw-763-1':[53,0,10],
  'front/bmw-827-1':[49,36,11],'front/bmw-788-1':null,'front/bmw-666-1':null,
  'front/825-grey':null,'front/825-silver':null
}
// Sample dark hex heads from the installed LM-R. Rendering them on the
// face keeps their positions identical across thumbnails, detail and export.
const bolts=Array.from({length:5},(_,i)=>[240+46*Math.sin(i*TAU/5),240-46*Math.cos(i*TAU/5)])
function installHardware(c,spec,plate,width){
  const [pitch,start,r,count=5]=spec
  const scale=plate.width/480
  c.save()
  c.scale(width/480,width/480)
  c.imageSmoothingQuality='high'
  for(let j=0;j<count;j++){
    const angle=(start/360+j/count)*TAU,x=240+Math.sin(angle)*pitch,y=240-Math.cos(angle)*pitch
    const [u,v]=bolts[j%bolts.length]
    c.save()
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    c.clip()
    c.drawImage(plate,(u-11.4)*scale,(v-11.4)*scale,22.8*scale,22.8*scale,x-r,y-r,2*r,2*r)
    c.restore()
  }
  c.restore()
}
// Shared studio illumination stays in car coordinates at every zoom level.
// Apply over the mounted metal, brakes and recesses before downsampling.
// The upper edge is shaded by the arch. The floor gives a soft lower fill.
function studioLight(c,r){
  c.save()
  const arch=c.createLinearGradient(0,-r,0,r)
  arch.addColorStop(0,'rgba(13,18,27,.17)')
  arch.addColorStop(.13,'rgba(16,21,31,.052)')
  arch.addColorStop(.36,'rgba(18,23,31,0)')
  arch.addColorStop(.65,'rgba(18,23,31,.018)')
  arch.addColorStop(1,'rgba(20,24,31,.105)')
  disk(c,0,0,r,arch)
  const side=c.createLinearGradient(-r,-.38*r,r,.38*r)
  side.addColorStop(0,'rgba(224,234,248,.038)')
  side.addColorStop(.37,'rgba(217,227,240,0)')
  side.addColorStop(1,'rgba(14,19,27,.055)')
  disk(c,0,0,r,side)
  c.restore()
}
function wheelSet(c,layout,s,rim,discs,tires,scale){
  const frame=geometry(s.car,s.wheel)||bmw
  const inch=frame.inch*144/axleRadius(frame,layout),brakeSpan=480*inch/25.4
  const {x,y,j}=layout,r=inch*.5*((j?s.rear:s.front)+1)
  c.save();c.translate(x,y)
  if(frame.m3||frame.profile){
    // Calibrate to the opaque tread in each source tile, excluding padding.
    const halfW=j?145.5:142,halfH=j?144:141.5
    c.drawImage(tires,316*j,0,316,312,-(j?158.5:158)*144/halfW,-(j?156:156.5)*144/halfH,316*144/halfW,312*144/halfH)
  }else if(frame===bmw){
    c.drawImage(tires,316*j,0,316,312,-158,-156,316,312)
  }else{
    // Each sidewall was sampled from the photographed tire, separately for
    // the four bead diameters. The car's contact patches stay fixed.
    c.drawImage(tires,((j?s.rear:s.front)-18)*384,j*384,384,384,-150,-150,300,300)
  }
  disk(c,0,0,r+2.8,'#090a0d')
  ring(c,r+2.3,1.05,'#4b4c51')
  disk(c,0,0,r+1,radial(c,0,0,r+1,[[0,'#242629'],[.77,'#101114'],[.88,'#050609'],[1,'#303238']]))
  c.drawImage(discs[j],-brakeSpan/2,-brakeSpan/2,brakeSpan,brakeSpan)
  // The dark hub is visible through the open lug bores in the photographs.
  if(s.wheel===825||s.wheel===1000||getWheel(s.wheel).finishes[s.finish].shot)disk(c,0,0,r*.268,'#151518')
  c.save()
  // Canvas shadows use device pixels even when a detail view is zoomed.

  c.shadowColor='rgba(10,7,8,.84)'
  c.shadowOffsetX=-1.4*scale
  c.shadowOffsetY=4.5*scale
  c.shadowBlur=7.8*scale
  c.drawImage(rim,-r,-r,r*2,r*2)
  c.restore()
  studioLight(c,r)
  c.restore()
}
// Bound the intermediate canvas independently of the car, cache finished
// tiles by axle/size, and avoid redrawing invisible wheels in detail views.
function mountedWheels(){
  const cache=new Map(),resolve=wheelResolver()
  const scratch=canvas(1),ctx=scratch.getContext('2d')
  const local=[{x:0,y:0,j:0},{x:0,y:0,j:1}]
  return (c,layout,s,face,scale,x,y,{frame,discs,tires},width,height,preview)=>{
    const ratio=axleRadius(frame,layout)/144
    scale*=ratio
    const size=Math.max(2,Math.round(320*scale))
    const left=Math.round(x-size/2),top=Math.round(y-size/2)
    if(left>=width||top>=height||left+size<=0||top+size<=0)return
    if(size>=640){
      c.save();c.translate(layout.x,layout.y);c.scale(ratio,ratio)
      wheelSet(c,local[layout.j],s,face,discs,tires,scale)
      c.restore()
      return
    }
    const j=layout.j
    const key=[s.car,s.wheel,s.finish,j,j?s.rear:s.front,size,preview].join('/')
    let tile=cache.get(key)
    if(tile){
      cache.delete(key)
    }else{
      const res=preview?size*2:detailResolution(size)
      if(scratch.width!==res){scratch.width=res;scratch.height=res}
      ctx.setTransform(1,0,0,1,0,0)
      ctx.clearRect(0,0,res,res)
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
      ctx.setTransform(res/320,0,0,res/320,res*.5,res*.5)
      wheelSet(ctx,local[j],s,face,discs,tires,res/320)
      tile=canvas(size)
      if(preview){
        // Keep the composited wheel on the canvas for the small side view.
        const target=tile.getContext('2d')
        target.imageSmoothingEnabled=true
        target.imageSmoothingQuality='high'
        target.drawImage(scratch,0,0,size,size)
      }else{
        resolve(scratch,tile)
      }
      if(cache.size>=4){
        const oldest=cache.keys().next().value,prev=cache.get(oldest)
        cache.delete(oldest)
        prev.width=prev.height=1
      }
    }
    cache.set(key,tile)
    c.save()
    c.setTransform(1,0,0,1,0,0)
    c.drawImage(tile,left,top)
    c.restore()
  }
}
function detailResolution(size){
  if(size<=236)return 704
  return size<=396?864:1024
}
function createStudio(cv,screenWidth) {
  if(!wx.createOffscreenCanvas)throw Error('请升级微信或开发者工具基础库')
  const mounted=mountedWheels()
  const owner=typeof cv.createImage==='function'?cv:canvas(1)
  const filesFor=(name)=>loadOne(owner,name)
  let sequence=0,disposed=false,targets=[],chain=Promise.resolve()
  const valid=n=>!disposed&&sequence===n
  const rim=wheelFaces(filesFor,valid)
  let prepared
  async function prepareCar(car,n){
    const prefix=cars[car].bmw?'':'981/'
    const brakes=['brake-front','brake-rear'].map(name=>(cars[car].brakePath||prefix)+name)
    const tires=prefix+'tires'
    const list=bodyAssets(car).concat(brakes,tires)
    if(car==='g87')list.push('shadow')
    const local=new Map()
    for(const key of list){
      if(!valid(n))return
      const im=prepared&&prepared.shared.get(key)||await filesFor(key)
      local.set(key,im)
    }
    if(!valid(n))return
    const body=paintBody(car,local,cars[car].paints)
    const shared=new Map(brakes.concat(tires).map(key=>[key,local.get(key)]))
    prepared={car,body,shared,frame:geometry(car)||bmw,discs:brakes.map(k=>local.get(k)),
      tires:local.get(tires),shadow:local.get('shadow')}
  }
  function draw(el,s,view,exp,face) {
    let w=el.width,h=el.height
    if(!w||!h)return
    const c=el.getContext('2d')
    c.setTransform(1,0,0,1,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
    const mobile=!exp||w/h<1.83
    const detail=view!=='side'
    const layer=s.wheel===825&&prepared.frame.m3?{...prepared,frame:geometry(s.car,s.wheel)}:prepared
    const {frame,body}=layer
    const {axles,width,height}=frame
    let {cx,cy}=frame
    let scale=exp?Math.min(w*.845/width,h*.817/height):Math.min(w*.932/width,h*.75/height)
    let tx=w*.5,ty=h*(exp?0.5:0.519)
    if(detail){
      const left=view==='front',a=axles[left?0:1]
      const diameter=2*axleRadius(frame,a)
      cx=a.x;cy=a.y;scale=Math.min(h*(mobile? 0.56:.648)/diameter,w*(mobile? 0.675:.55)/diameter)
      tx=w*(mobile? 0.5:left? 0.455:.545);ty=h*(mobile? 0.525:.547)
    }
    const ground=ty+scale*(frame.ground-cy)
    backdrop(c,w,h,ground)
    c.save();c.translate(tx,ty);c.scale(scale,scale);c.translate(-cx,-cy)
    // Vertical offset effectively reduces the arch gap, keeping the contact patches fixed.
    if(frame===bmw)c.drawImage(layer.shadow,0,0)
    else contactShadow(c,frame)
    const sprite=body(s.paint)
    const dims={g87:[2041,770],g80:[1440,499],g81:[1440,499],f87:[3000,1020],f82:[3000,1020],f80:[2048,665],g82:[2048,626],cayman:[1868,590],boxster:[2068,690]}[s.car]
    c.drawImage(sprite,0,s.drop*(frame===bmw? 0.396:frame.inch/25.4),dims[0],dims[1])
    const targets=[]
    for(const l of axles){
      const x=tx+(l.x-cx)*scale,y=ty+(l.y-cy)*scale
      // Keep the contact plane fixed. Lowered rear tires tuck behind the
      // actual M3 lip, which is shallower than the 981's circular mask.
      if(frame.m3){
        const lip=l.lip+s.drop*frame.inch/25.4
        c.save()
        c.beginPath()
        c.moveTo(l.x-145,frame.ground)
        if(l.j){
          c.lineTo(1016,lip+130)
          c.bezierCurveTo(1018,lip+50,1069,lip,1136,lip)
          c.bezierCurveTo(1198,lip,1247,lip+51,1249,lip+130)
        }else{
          c.lineTo(l.x-145,lip)
          c.lineTo(l.x+145,lip)
        }
        c.lineTo(l.x+145,frame.ground)
        c.closePath()
        c.clip()
      }else if(frame!==bmw&&s.drop){
        const radius=frame.profile?l.y-l.lip:(l.j?385:375)*frame.inch/25.4
        c.save();c.beginPath()
        c.arc(l.x,l.y+s.drop*frame.inch/25.4,radius,Math.PI,TAU)
        c.lineTo(l.x+radius,frame.ground+6);c.lineTo(l.x-radius,frame.ground+6);c.clip()
      }
      mounted(c,l,s,face,scale,x,y,layer,w,h,!exp&&!detail)
      if(frame.m3||(frame!==bmw&&s.drop))c.restore()
      targets.push({x,y,r:(axleRadius(frame,l)+2)*scale,view:l.j?'rear':'front'})
    }
    c.restore()
    return targets
  }
  async function paint(s,view,mode,n){
    if(!valid(n))return false
    if(!prepared||prepared.car!==s.car)await prepareCar(s.car,n)
    if(!valid(n))return false
    const face=await rim(s,n)
    if(!valid(n))return false
    const detail=view!=='side',exp=!!mode
    const mainW=Math.min(1650,Math.max(900,Math.floor((screenWidth||390)*3)))
    const w=!exp?mainW:mode==='hd'?(detail?2400:3840):(detail?1600:2040)
    const h=!exp?Math.round(mainW*353/750):mode==='hd'?(detail?1680:1800):(detail?1120:960)
    if(cv.width!==w)cv.width=w
    if(cv.height!==h)cv.height=h
    const points=draw(cv,s,view,exp,face)
    if(!exp)targets=points
    return true
  }
  return {
    draw(s,view,mode){
      const n=++sequence
      const next=chain.then(()=>paint(s,view,mode,n))
      chain=next.catch(()=>false)
      return next
    },
    hit(x,y,view){
      const wheel=targets.find(a=>Math.hypot(a.x-x*cv.width,a.y-y*cv.height)<=Math.max(64,a.r))
      return wheel?(view==='side'?wheel.view:'side'):null
    },
    dispose(){disposed=true;sequence++;prepared=null;targets=[]}
  }
}
module.exports={createStudio}

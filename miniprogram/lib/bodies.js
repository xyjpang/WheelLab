const {profiles}=require('./profiles')
const {hexRGB}=require('./catalog')
function offscreen(width,height){return wx.createOffscreenCanvas({type:'2d',width,height})}
function trace(ctx,path){
 const tokens=path.match(/[MLQC]|-?[0-9.]+/g)
 let k=0
 const next=()=>Number(tokens[k++])
 ctx.beginPath()
 while(k<tokens.length){
   const op=tokens[k++]
   if(op==='M')ctx.moveTo(next(),next())
   if(op==='L')ctx.lineTo(next(),next())
   if(op==='Q')ctx.quadraticCurveTo(next(),next(),next(),next())
   if(op==='C')ctx.bezierCurveTo(next(),next(),next(),next(),next(),next())
 }
 ctx.stroke()
}
// Pixel coordinates after the small camera roll corrections and tight crops
// in tools/make_bodies.py. The 981 wheelbase is 2,475 mm.
// Photo estimates, not workshop specifications. See docs/981-STANCE.md.
// The front arch fixes the height datum. Both tires meet one ground plane.
function sideFrame(front,rear,archTop,cx,width,roof){
  const px=(rear-front)/2475
  const tireR=336*px,rearR=347*px
  const ground=archTop+375*px+tireR
  const axles=[{x:front,y:ground-tireR,j:0},{x:rear,y:ground-rearR,j:1}]
  return {axles,cx,cy:(ground+roof)/2,width,height:ground-roof,ground,tireR,rearR,inch:25.4*px}
}
// BMW Individual G80 and G81 have the same crop and wheel openings.
// Use the midpoints at hub height, not the centers of the old tire masks.
// References: BMW P90551009 / P90492131 and HKSTUDIE G80 AWD / G81.
// Use the 1000 M as the baseline for aftermarket wheel simulations.
// The two gaps are side-view estimates with stock suspension, in mm.
const m3Gaps=[45,22]
function m3Frame(){
  const front=240,rear=1133,px=(rear-front)/2857
  const tireR=(20*12.7+285*.30)*px,rearR=(21*12.7+295*.25)*px
  const ground=483,roof=33
  const axles=[front,rear].map((x,j)=>{
    const lip=j?267.25:259.75
    return {x,j,lip,y:lip+m3Gaps[j]*px+(j?rearR:tireR)}
  })
  return {m3:true,axles,cx:719,cy:(ground+roof)/2,width:1390,height:ground-roof,
    ground,tireR,rearR,inch:25.4*px}
}
const frames={
  ...profiles,
  g80:m3Frame(),g81:m3Frame(),
  cayman:sideFrame(410,1444,266,926,1758,43),
  boxster:sideFrame(427,1654,282.5,1034,2002,35)
}
// Keep the measured hub centers fixed. Only the tire envelopes change.
const px=frames.g80.inch/25.4
const stock825={...frames.g80,tireR:(19*12.7+275*.35)*px,rearR:(20*12.7+285*.30)*px}
const gaps825=stock825.axles.map(({y,lip,j})=>Math.round((y-lip-(j?stock825.rearR:stock825.tireR))/px))
const gapsFor=wheel=>wheel===825?gaps825:m3Gaps
const geometry=(id,wheel)=>wheel===825&&frames[id]&&frames[id].m3?stock825:frames[id]
const bodyAssets=id=>{
  const name=id==='g87'?'chassis':(frames[id].profile?'models/':frames[id].m3?'m3/':'981/')+id
  return [name,name+'-light']
}

const metals=new Set(('C7R C4P 475 C68 C31 C4W C3G W14 C16 C33 C1X A75 B39 C1D B68 B67 B50 A29 A96 B51 C3Z '+
  'A39 A31 A32 A43 430 P7V A53 440').split(' '))
function paintType(p){
  if(p.matte||/frozen|matte/i.test(p.en))return 'satin'
  if(/pearl/i.test(p.en)||p.code==='P28'||p.code==='P6M')return 'pearl'
  return /metallic/i.test(p.en)||metals.has(p.code)?'metal':'solid'
}
const paintLabel=p=>({satin:'哑光漆',metal:'金属漆',pearl:'珠光漆',solid:'亮光纯色漆'})[paintType(p)]

// Match the centre of the door on each plate without lifting black shut lines
// or clipping white trim. These offsets operate in light-map units.
const bias={g80:4,g81:4,g82:2,g87:4,f80:4,f82:0,f87:6,cayman:-2,boxster:8}

// Interpolate the diffuse colour and angular metallic response with a
// shape-preserving cubic. Flat parts of a channel must stay flat.
function response(p,kind,id){
  const lo=hexRGB(p.low),mid=hexRGB(p.mid),hi=hexRGB(p.high)
  const satin=kind==='satin',solid=kind==='solid',pearl=kind==='pearl'
  const light=(mid[0]*.23+mid[1]*.67+mid[2]*.10)/255
  const knots=[0,44,83,124,164,203,255]
  const table=new Float32Array(768)
  for(let c=0;c<3;c++){
    const base=mid[c],dark=lo[c]+(base-lo[c])*(solid? 0.35:satin? 0.24:.04)
    const glow=hi[c]+(base-hi[c])*(solid? 0.36:satin? 0.24:.05)
    const shade=[2,dark*.52,dark,base,glow,glow+(255-glow)*(satin? 0.12:solid? 0.23:.29),glow+(255-glow)*.61]
    const slopes=shade.slice(1).map((v,i)=>(v-shade[i])/(knots[i+1]-knots[i]))
    const tangents=shade.map((v,i)=>{
      const a=slopes[i-1],b=slopes[i]
      if(i===0)return b
      if(i===slopes.length)return a
      return a*b<=0?0:2*a*b/(a+b)
    })
    for(let i=0,k=1;i<256;i++){
      const offset=(bias[id]||0)*Math.max(0,1-((i-120)/85)**2)
      const t=i+offset
      while(t>knots[k])k++
      const span=knots[k]-knots[k-1],q=(t-knots[k-1])/span,u=1-q
      table[3*i+c]=shade[k-1]*u*u*(1+2*q)+shade[k]*q*q*(1+2*u)+
        span*q*u*(u*tangents[k-1]-q*tangents[k])
    }
  }
  const gloss=(solid? 0.78:pearl?1:1.09)*(1-.39*light)
  const flakes=(satin? 0.55:solid?0:pearl?2.9:4.75)*(.72+.28*Math.min(1,light*3))
  return {table,gloss,flakes}
}

// Panel joints follow the unblurred body maps in native coordinates.
// Keep this narrow occlusion separate from the broad, diffuse satin response.
const m3Joints=[
  [1.75,.69,'M480 191 Q459 209 455 218 C450 237 447.8 257 448.4 283 C448.6 312 454 348 457 383 M807.4 178 C798.6 209 786.6 246 786.5 276 C786 313 787.6 338 785.5 366.6 M1112 166 Q1105 184 1092.8 203 L1065 251 C1038 291 1012 332 990.5 359 Q974 379 951 379.4'],
  [1.4,.52,'M430 383 Q441 384.8 457 383.5 Q654 376 786 366.6 Q842 360 862 358.7 M891 382.4 Q927 381.9 951 379.4 M987 365 L1019 364'],
  [1.35,.55,'M97 244 Q169 219 264 211.8 L378 202.8 Q401 202 425 189.8 Q449 181 465 172'],
  [1.3,.45,'M150 255 L174 276 M1208 290 L1296 263 Q1326 258 1338 226']
]
const m3Handles=[[702,200,776,236],[1000,184,1072,217]]
const satinPanels={
  g80:{width:1440,handles:m3Handles,joints:[...m3Joints,[1.15,.42,'M1360 161 Q1366 165 1372 173']]},
  g81:{width:1440,handles:m3Handles,joints:m3Joints},
  g82:{width:2048,handles:[[1068,240,1173,286]],joints:[
    [2.12,.59,'M635 225 Q611 250 606 264 C597 306 598 349 599.8 369 Q606 475 614 510 M1200 193 C1211 221 1226 265 1226 291 C1223 344 1206 397 1185.5 434 Q1172 462 1161 477 C1140 503 1081 502 1010 504'],
    [1.83,.47,'M480 514 Q700 508 1010 504 M1165 472 Q1280 463 1408 456.7'],
    [1.73,.51,'M137 295 Q241 253 505 237 Q545 236 573 216.6 L617 199'],
    [1.65,.44,'M181 308 L216 335 M1685 352 L1822 320.8 Q1860 315 1876 278 M1934 190 Q1947 197 1943 214']
  ]},
  g87:{width:2041,handles:[[1108,335,1215,375]],joints:[
    [1.75,.36,'M757 299 Q728 319 711 336 C699 350 697 393 699.9 426 Q706 513 720 581.5 M1237 292 L1254 317 Q1258 333 1257.7 360 C1256 433 1229 505 1208.7 563'],
    [1.47,.32,'M602 589 Q908 567 1209 563'],
    [1.61,.47,'M303 370 Q423 350 597 337.5 Q648 334 688 304'],
    [1.57,.39,'M292 406 Q338 410 363 427 M1655 432 L1785 374 M1674 254 Q1698 269 1730 275 L1844 290 Q1852 293 1870 323']
  ]}
}

// Rasterize once per body, only on the first satin selection. Store coverage
// and the light caught by the adjacent bevel for paintable pixels only.
function jointMask(id,width,height,pos,fields){
  const shape=satinPanels[id]
  if(!shape)return null
  const layer=offscreen(width,height)
  const ctx=layer.getContext('2d')
  ctx.scale(width/shape.width,width/shape.width)
  ctx.lineCap=ctx.lineJoin='round'
  for(const [size,alpha,path] of shape.joints){
    ctx.lineWidth=size;ctx.globalAlpha=alpha
    trace(ctx,path)
  }
  const mask=ctx.getImageData(0,0,width,height).data
  layer.width=layer.height=1
  const shadow=new Uint8Array(pos.length),lip=new Uint8Array(pos.length)
  for(let i=0;i<pos.length;i++){
    const k=pos[i]+3,m=mask[k]
    shadow[i]=m
    const adjacent=Math.max(mask[k-4]||0,mask[k-width*4]||0)
    if(adjacent>m)lip[i]=adjacent-m
    const j=i*4
    if(fields[j]>=fields[j+1])continue
    const x=(pos[i]>>>2)%width*shape.width/width,y=Math.floor((pos[i]>>>2)/width)*shape.width/width
    for(const [x0,y0,x1,y1] of shape.handles){
      if(x>=x0&&x<=x1&&y>=y0&&y<=y1){
        // Feather the recess so the surrounding panel stays diffuse.
        const u=(2*x-x0-x1)/(x1-x0),v=(2*y-y0-y1)/(y1-y0)
        const fade=Math.max(0,Math.min(1,(1-u*u-v*v)*7))
        shadow[i]=Math.max(m,fade*Math.min(138,Math.max(0,fields[j+1]-fields[j]-6)*1.55))
      }
    }
  }
  return {shadow,lip}
}

// Per-texel light maps are compiled from each model's own photograph.
// Indexing just the paintable area leaves badges, optics, tyres and glass alone.
function paintBody(id,images,paints){
  const [base,mask]=bodyAssets(id).map(key=>images.get(key))
  const {width,height}=base
  if(width!==mask.width||height!==mask.height)throw Error('Body map size mismatch '+id)
  const canvas=offscreen(width,height)
  const c=canvas.getContext('2d')
  c.drawImage(mask,0,0)
  const light=c.getImageData(0,0,width,height).data
  c.clearRect(0,0,width,height)
  c.drawImage(base,0,0)
  const source=c.getImageData(0,0,width,height),out=source.data
  let count=0
  for(let i=3;i<light.length;i+=4)if(light[i]&&out[i])count++
  const pos=new Uint32Array(count),fields=new Uint8Array(count*4)
  const edge=new Uint8Array(count*3),texture=new Int8Array(count)
  for(let o=0,j=0;o<out.length;o+=4){
    if(!light[o+3]||!out[o+3])continue
    pos[j]=o
    const a=light[o+3]/255
    for(let ch=0;ch<4;ch++)fields[j*4+ch]=light[o+ch]
    for(let ch=0;ch<3;ch++)edge[j*3+ch]=out[o+ch]*(1-a)+.5
    // Fixed grain in panel space prevents shimmer when zooming, saving or exporting.
    let h=Math.imul((o>>>2)^0x19dcde,0x7feb352d)
    h=Math.imul(h^(h>>>16),0x846ca68b)
    const pixel=o>>>2
    const cell=((pixel%width)>>>1)+((pixel/width)>>>1)*width
    let seed=Math.imul(cell^0x2a9d81,0x7feb352d)
    seed=Math.imul(seed^(seed>>>16),0x846ca68b)
    const grain=((h>>>24)-128)*.48+((seed>>>24)-128)*.34
    texture[j]=Math.min(127,grain+((h&255)>245?69:-2.8))
    j++
  }
  let current,joints
  return index=>{
    if(index===current)return canvas
    const paint=paints[index],kind=paintType(paint)
    const {table,gloss,flakes}=response(paint,kind,id)
    const satin=kind==='satin',solid=kind==='solid',pearl=kind==='pearl'
    const seams=satin?(joints||(joints=jointMask(id,width,height,pos,fields))):null
    for(let i=0,j=0,z=0;i<count;i++,j+=4,z+=3){
      const o=pos[i],a=fields[j+3]/255
      const value=fields[j],soft=fields[j+1]
      // Separate diffuse shading, metal flake brightness and clear-coat light.
      // The original light map determines where each reflection falls.
      const detail=value-soft
      const angle=satin?soft:solid?Math.round(value-.27*Math.max(-18,detail)):value
      const t=3*angle
      const band=Math.max(0,Math.min(1,(value-118)/60))
      const facet=Math.max(0,Math.min(1,(detail-2)/43))
      const spec=satin?0:Math.min(.975,gloss*(fields[j+2]/255+
        (solid?0:(.055*facet+.033*band)*band)))
      const grain=flakes*texture[i]/100*Math.min(1,angle/105)*(.52+.73*band+.7*facet)
      const shift=pearl?(value-125)*.068:0
      const occlusion=seams?seams.shadow[i]/255:0
      const lift=seams?seams.lip[i]/255*Math.max(0,32-table[t+1]*.14):0
      for(let ch=0;ch<3;ch++){
        let coat=table[t+ch]+grain+shift*(ch-1)
        if(seams)coat+=occlusion*(4+ch-coat)+lift
        out[o+ch]=edge[z+ch]+a*(coat+spec*((252+ch*1.5)-coat))
      }
    }
    c.putImageData(source,0,0)
    current=index
    return canvas
  }
}

module.exports={bodyAssets,geometry,paintBody,gapsFor,paintType}

const clamp=x=>Math.max(0,Math.min(1,x))
function palette(spec,stops=[0,48,96,149,198,233,255]){
 const values=[[4,4,6],...spec.split(' ').map(h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)))]
 const table=new Uint8ClampedArray(768)
 for(let s=1;s<stops.length;s++){
   for(let i=stops[s-1];i<=stops[s];i++){
     const a=(i-stops[s-1])/(stops[s]-stops[s-1])
     for(let j=0;j<3;j++)table[i*3+j]=values[s-1][j]*(1-a)+values[s][j]*a
   }
 }
 return table
}
// LM-R only. Match the face, recesses and glints in the BBS Japan DS/DB,
// Craft 2016 MGR-SLD and Wheel Specialists GL-BKBD product photographs.
// The source is a straight-on photo. Most illuminated spoke faces fall in 150–185.
const lmrStops=[0,35,85,125,150,168,185,208,235,255]
const lmrTables={
 DS:palette('25272c 696d74 999ba1 bebfc4 d4d6db e3e5e9 f4f6fa fcfdfd ffffff',lmrStops),
 // Aim for the cooler, lighter C4W Skyscraper Grey midtones in this studio.
 MGR:palette('2e3034 5b5f65 82868b 969ba1 a7acb2 b2b7be bfc4ca d0d3d8 e0e2e5',lmrStops),
 DB:palette('0c0c0e 1c1c20 303034 49494c 636366 868689 b8b8bc e2e2e4 fafafd',lmrStops),
 GL:palette('211910 544729 826838 a78a4e c9b477 e2d3a6 f7edd9 fbf6eb fffefb',lmrStops)
}
// Coordinates are measured on the straight-on LM-R photograph. Preserve its
// 20 titanium fasteners, five lug recesses and BBS cap in every finish.
function lmrHardware(){
 const circle=(n,r,start)=>Array.from({length:n},(_,i)=>{const a=(i+start)*Math.PI*2/n;return [240+r*Math.sin(a),240-r*Math.cos(a)]})
 const points=circle(20,190.6,-.5),lugs=circle(5,46,0)
 const map=new Uint8Array(960*960)
 for(const [coords,r] of [[points,7.2],[lugs,12.7]]){
   for(const [cx,cy] of coords){
     for(let y=Math.floor(2*(cy-r));y<2*(cy+r);y++)for(let x=Math.floor(2*(cx-r));x<2*(cx+r);x++){
       const dist=Math.hypot((x+.5)/2-cx,(y+.5)/2-cy)
       map[y*960+x]=Math.round(255*clamp((r-dist)/1.45))
     }
   }
 }
 return map
}

const fasteners=lmrHardware()
function tableFor(points){
 const table=new Uint8ClampedArray(256*3)
 for(let j=1;j<points.length;j++){
   const a=points[j-1],b=points[j]
   for(let v=a[0];v<=b[0];v++){
     const t=(v-a[0])/(b[0]-a[0])
     for(let c=1;c<4;c++)table[3*v+c-1]=a[c]+t*(b[c]-a[c])
   }
 }
 return table
}
// Sampled color transfers. Preserve the photographed highlights, engraved
// lettering, hub caps, fasteners and the two independent lip finishes.
function photoFace(image,w,f){
 const {shot}=f
 if(shot.direct)return
 const lut=tableFor(shot.map)
 const {width:n,data:d}=image
 const id=w.id,s=480/n
 const cap=shot.cap?({2:25,9:29,11:26,12:27.5,21:23,22:29,23:23,25:22.7,27:29,28:31,29:30,32:27,33:28,34:31,35:30,36:34,37:34}[id]||shot.cap[2]):0
 const isLM=id===4,bright=f.lip==='BKBD'
 for(let i=0;i<n*n;i++){
   const k=4*i
   if(!d[k+3])continue
   const x=(i%n+.5)*s,y=((i/n|0)+.5)*s
   if(cap&&(x-240)**2+(y-240)**2<cap*cap)continue
   const r=Math.sqrt((x-240)**2+(y-240)**2)
   // The S111SC has separate face, exposed fasteners and barrel materials.
   // Use the original warm metal as the face mask, including the ten tips.
   if(shot.twoPiece&&r>174&&d[k]-d[k+2]<18){
     if(shot.barrel<1&&r>199){
       const mix=clamp((r-199)/5)*clamp((240-r)/3)
       for(let c=0;c<3;c++)d[k+c]*=1-(1-shot.barrel)*mix
     }
     continue
   }
   if(shot.rim&&r>=shot.rim)continue
   if(shot.bolts&&r>30&&r<65&&shot.bolts.some(([u,v])=>(x-u-(id===2?2:0))**2+(y-v+(id===2?4:0))**2<109))continue
   if(isLM&&r>184){
     // At a side-on view only the narrow recess behind the machined edge reads dark.
     if(bright&&r>200){
       const a=clamp((r-200)/2)*clamp((212-r)/2)
       for(let j=0;j<3;j++){
         const v=d[k+j]
         d[k+j]=v+a*(255*Math.pow(v/255,3.2)-v)
       }
     }
     continue
   }
   if(id===8&&(r>169||d[k+2]-d[k]>19||r<74&&d[k]<90))continue
   if(isLM&&r<60&&d[k]<78)continue
   const v=Math.round(.27*d[k]+.57*d[k+1]+.16*d[k+2])
   // Keep the original neutral white decals on the spoke.
   if((id===1||id===10||id===3)&&x>310&&Math.abs(y-240)<19&&v>182&&d[k]-d[k+2]<24)continue
   if(id===5&&x>325&&y<180&&v>185&&d[k]-d[k+2]<24)continue
   // The source studio and dealer photographs use different lighting.
   // Compress reflections from the light box on the broad forged spokes.
   let l=v, gain=1, contrast=1
   if(id===33&&f.code==="DS"&&r>184){
     l=Math.min(255,Math.round(v+42*clamp((r-184)/17)*clamp((140-v)/95)))
   }else if(id===3){
     const q=clamp((v-90)/70)*clamp((217-v)/52)
     l=Math.round(v-29*q)
     contrast=1.26
     if(['MM','DG','DB','HM','GM','BK'].includes(f.code))gain=1.08
   }else if(id===2&&f.code==='DB'){
     gain=.79+.16*clamp((r-60)/103)
   }else if(id===1&&f.code==='RCB'){
     gain=1.23
     contrast=1.65
   }else if(id===8&&f.code==='PP'){
     l=Math.round(v+Math.max(-4,Math.min(5,(v-229)*.6)))
   }else if(id===11&&f.code==='Satin Black')gain=.74
   const gray=(lut[3*l]+lut[3*l+1]+lut[3*l+2])/3
   for(let j=0;j<3;j++)d[k+j]=(gray+(lut[3*l+j]-gray)*contrast)*gain
 }
}
function toneFace(image,w,f){
 if(f.shot)return photoFace(image,w,f)
 if(w.id!==0)return
 const table=lmrTables[f.face],diamondBlack=f.face==='DB'
 const {width:n,data:d}=image,scale=480/n,cap=31,hardwareMask=fasteners
 const limit=f.face==='GL'?181:200.8
 for(let i=0;i<n*n;i++){
   const k=i*4
   if(!d[k+3])continue
   const x=i%n+.5-n/2,y=(i/n|0)+.5-n/2
   const rr=(x*x+y*y)*scale*scale
   if(rr<=cap*cap||rr>=limit*limit)continue
   const r=Math.sqrt(rr)
   let a=clamp((r-cap)/2)*clamp((limit-r)/3)
   if(hardwareMask)a*=1-hardwareMask[Math.floor((Math.floor(i/n)+.5)*960/n)*960+Math.floor((i%n+.5)*960/n)]/255
   const v=Math.round(.27*d[k]+.57*d[k+1]+.16*d[k+2])
   // Metallic DB has silver glints on the ridges of the fork, unlike matte MGR.
   const glint=diamondBlack?clamp((r-103)/40)*clamp((190-r)/28)*clamp((v-72)/66):0
   const idx=Math.min(255,Math.round(v+glint*13))*3
   for(let ch=0;ch<3;ch++)d[k+ch]+=(table[idx+ch]-d[k+ch])*a
 }
}

module.exports={toneFace}

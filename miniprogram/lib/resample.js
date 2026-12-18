// The browser's Canvas minification kernel is platform-dependent. Resolve each
// complete wheel at its display size so the disc and the spokes share a grid.
function kernel(input,output){
  const ratio=input/output, support=2.5, width=ratio*support
  const stride=Math.ceil(2*width)+1
  const start=new Int32Array(output),count=new Int32Array(output)
  const weights=new Float32Array(output*stride)
  for(let i=0;i<output;i++){
    const center=(i+.5)*ratio-.5
    const first=Math.max(0,Math.ceil(center-width))
    const last=Math.min(input-1,Math.floor(center+width))
    const offset=i*stride
    let sum=0
    start[i]=first
    count[i]=last-first+1
    for(let j=first;j<=last;j++){
      const z=Math.PI*(j-center)/ratio
      const w=Math.abs(z)<1e-7?1:Math.sin(z)*Math.sin(z/support)*support/(z*z)
      sum+=w
      weights[offset+j-first]=w
    }
    for(let n=0;n<count[i];n++)weights[offset+n]/=sum
  }
  return {start,count,weights,stride}
}

// Filter in premultiplied alpha to avoid dark fringes on the transparent tire.
function wheelResolver(){
  let tmp=new Float32Array(0),plan
  return (src,dest)=>{
    const n=src.width,m=dest.width
    if(!plan||plan.n!==n||plan.m!==m)plan={n,m,...kernel(n,m)}
    const {start,count,weights,stride}=plan
    const data=src.getContext('2d').getImageData(0,0,n,n).data
    const ctx=dest.getContext('2d'),result=ctx.createImageData?ctx.createImageData(m,m):ctx.getImageData(0,0,m,m)
    const out=result.data
    if(tmp.length<n*m*4)tmp=new Float32Array(n*m*4)
    for(let y=0,k=0;y<n;y++){
      for(let x=0;x<m;x++,k+=4){
        let r=0,g=0,b=0,a=0,from=4*(y*n+start[x]),w=x*stride
        const end=w+count[x]
        for(;w<end;w++,from+=4){
          const weight=weights[w]*data[from+3]
          a+=weight
          r+=weight*data[from];g+=weight*data[from+1];b+=weight*data[from+2]
        }
        tmp[k]=r;tmp[k+1]=g;tmp[k+2]=b;tmp[k+3]=a
      }
    }
    for(let y=0,k=0;y<m;y++){
      const base=y*stride,end=base+count[y],row=4*start[y]*m
      for(let x=0;x<m;x++,k+=4){
        let r=0,g=0,b=0,a=0,j=row+x*4
        for(let w=base;w<end;w++,j+=4*m){
          const weight=weights[w]
          r+=weight*tmp[j];g+=weight*tmp[j+1];b+=weight*tmp[j+2];a+=weight*tmp[j+3]
        }
        if(a>.5){out[k]=r/a;out[k+1]=g/a;out[k+2]=b/a;out[k+3]=a}
      }
    }
    // A bounded, luma-only detail pass restores small highlights without
    // tinting the polished lip or creating a bright outline around the tire.
    const luma=new Uint8ClampedArray(m*m)
    for(let p=0;p<m*m;p++)luma[p]=.27*out[p*4]+.57*out[p*4+1]+.16*out[p*4+2]
    const strength=Math.min(.43,90/m)
    for(let y=1;y<m-1;y++)for(let x=1;x<m-1;x++){
      const p=y*m+x,k=4*p
      if(out[k+3]<254)continue
      const left=luma[p-1],right=luma[p+1],up=luma[p-m],down=luma[p+m]
      const diff=luma[p]-.25*(left+right+up+down)
      const boost=Math.max(-11,Math.min(11,diff*strength))
      out[k]+=boost;out[k+1]+=boost;out[k+2]+=boost
    }
    ctx.putImageData(result,0,0)
  }
}

module.exports={wheelResolver}

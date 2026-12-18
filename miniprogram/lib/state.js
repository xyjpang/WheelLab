const {wheels,cars,getWheel:byId,sizeFor}=require('./catalog')
const {profiles}=require('./profiles')
const {gapsFor}=require('./bodies')
const models=Object.keys(cars)
const titles=models.map(k=>cars[k].title)
const standard=cars.g87.initial
const keys=['wheel','finish','paint','front','rear','drop']
const encode=s=>s.car+'-'+keys.map(k=>s[k]).join('-')
function decode(value){
  if(typeof value!=='string'||value.length>54)return null
  const raw=value.split('-')
  const car=raw.length===6?'g87':raw.shift()
  if(!models.includes(car)||raw.length!==keys.length||raw.some(v=>!/^\d{1,4}$/.test(v)))return null
  const s={car}
  raw.forEach((v,i)=>{s[keys[i]]=Number(v)})
  const c=cars[car], w=c.wheels.find(w=>w.id===s.wheel)
  if(!w||!w.finishes[s.finish]||!c.paints[s.paint]||s.drop>35||s.drop%5||[s.front,s.rear].some(v=>v<18||v>21))return null
  return s
}
const brandsFor=car=>['全部品牌',...Array.from(new Set(cars[car].wheels.map(w=>w.brand)))]
const fitFor=(car,w)=>sizeFor(car,w)||(w.inch?[w.inch,w.inch]:null)
function swatch(p){
  const low='#'+p.low,mid='#'+p.mid,high='#'+p.high
  if(p.type==='satin')return 'linear-gradient(155deg,'+high+','+mid+' 49%,'+low+')'
  if(p.type==='solid')return 'linear-gradient(157deg,'+high+','+mid+' 42%,'+mid+' 59%,'+low+')'
  const shine=p.type==='pearl'?'0.32':'0.40'
  return 'linear-gradient(155deg,rgba(255,255,255,'+shine+'),transparent 38%,rgba(2,9,26,.04) 62%,rgba(6,16,32,.12)),linear-gradient(167deg,'+low+','+high+' 32%,'+high+' 40%,'+mid+' 46%,'+low+' 91%,'+mid+')'
}
const paintType=p=>({metal:'金属漆',satin:'哑光漆',solid:'纯色漆',pearl:'珠光漆'})[p.type]||''
const label=w=>w.fitment?'BMW '+w.name:w.option?w.name+' · '+w.option:w.brand+' '+w.name
function describe(s){
  const c=cars[s.car],w=byId(s.wheel),f=w.finishes[s.finish],p=c.paints[s.paint],fit=fitFor(s.car,w)
  const suspension=c.bmw?'':({0:'标准悬架',10:'PASM',20:'X73'})[s.drop]||''
  const stance=s.drop?'降低 '+s.drop+' mm'+(suspension?' · '+suspension:''):suspension||'原厂车高'
  let gap=''
  if(c.m3||c.profile){
    const gaps=profiles[s.car]&&profiles[s.car].gaps||gapsFor(w.id)
    const distance=a=>a<0?'遮住约 '+(-a)+' mm':'约 '+a+' mm'
    gap='模拟轮眉间隙　前'+distance(gaps[0]-s.drop)+' · 后'+distance(gaps[1]-s.drop)
  }
  const spec=fit?((s.front!==fit[0]||s.rear!==fit[1])?'已自定义尺寸。':'')+w.name+' 原配前 '+fit[0]+'″、后 '+fit[1]+'″。':''
  return {id:encode(s),car:c.title,model:c.name,series:c.series,wheel:label(w),name:f.name,code:f.code,paint:p.name,
    paintCode:p.code||p.category||'',paintType:paintType(p),swatch:swatch(p),paired:!!f.paired,
    size:'前 '+s.front+'″ / 后 '+s.rear+'″',stance,gap,spec,suspension,x:f.x,y:f.y,refPack:w.refPack||'',single:w.finishes.length===1}
}
function order(w){
  if(w.id===0)return [0,6,1,5,2,7,3,4]
  if(w.id===36)return [2,3,0,1]
  return w.finishes.map((_,i)=>i)
}
function options(tab,s,filter,history,query){
  const car=cars[s.car]
  if(tab==='paint'){
    const term=(query||'').trim().toLowerCase().replace(/\s+/g,'')
    return car.paints.filter(p=>!term||[p.name,p.en,p.code,p.category,paintType(p),p.type==='satin'?'磨砂':''].join('').toLowerCase().replace(/\s+/g,'').includes(term))
      .map(p=>({id:p.id,meta:[p.code||p.category,paintType(p)].filter(Boolean).join(' · '),label:p.name,swatch:swatch(p)}))
  }
  if(tab==='wheel')return car.wheels.filter(w=>filter==='全部品牌'||filter===w.brand).map(w=>{
    const f=w.finishes[history[w.id]]||w.finishes[w.defaultFinish||0]
    return {id:w.id,meta:w.option?w.inch+'″ · '+w.option:w.brand,label:w.name,x:f.x,y:f.y}
  })
  if(tab==='finish'){
    const w=byId(s.wheel)
    return order(w).map(i=>{
      const f=w.finishes[i],part=f.name.split(' / ')
      return {id:i,meta:w.fitment?w.name:f.label||f.code,label:part[0],edge:part[1]||'',x:f.x,y:f.y}
    })
  }
  return []
}
module.exports={byId,cars,wheels,models,titles,standard,encode,decode,describe,options,order,brandsFor,fitFor,label}

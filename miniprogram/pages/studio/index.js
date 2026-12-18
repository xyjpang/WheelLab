const {standard,cars,models,titles,brandsFor,fitFor,byId,describe,encode,decode,options}=require('../../lib/state')
const {createStudio}=require('../../lib/engine')
const LAST='wl224.selection', SAVED='wl224.presets', PREFIX='wl224.car.'
const brands=brandsFor('g87')
function read(key){try{return wx.getStorageSync(key)}catch(e){return null}}
function write(key,value){try{wx.setStorageSync(key,value);return true}catch(e){return false}}
const tell=title=>wx.showToast({title,icon:'none'})
const current=e=>e.currentTarget.dataset
const record=(s,extra)=>Object.assign({},s,extra)
Page({
 data:{
  carNames:titles,carIndex:0,query:'',config:standard,detail:describe(standard),view:'side',tab:'wheel',brands,brandIndex:0,selected:0,items:[],anchor:'',
  tabs:[{id:'wheel',name:'轮毂款式'},{id:'finish',name:'轮毂配色'},{id:'paint',name:'车身颜色'},{id:'size',name:'尺寸姿态'}],
  views:[{id:'side',name:'整车'},{id:'front',name:'前轮'},{id:'rear',name:'后轮'}],
  axles:[{id:'front',name:'前轮尺寸'},{id:'rear',name:'后轮尺寸'}],inches:[18,19,20,21],
  savedList:[],isSaved:false,loading:true,error:'',shots:[],working:false
 },
 onLoad(query){
  this._alive=true;this._boot=0;this._job=0;this._lock=false
  this._history={}
  const stored=read(SAVED)||read('g87.presets.1')
  this._saved=Array.isArray(stored)?stored.map(decode).filter(Boolean):[]
  const incoming=decode(query&&query.s)
  const s=incoming||decode(read(LAST))||decode(read("g87.selection.1"))||record(standard)
  const mode=query&&['front','rear'].includes(query.v)?query.v:'side'
  this.sync(s,'wheel',mode,0,!!incoming)
 },
 onShow(){
  if(this._comparison){
    const id=this._comparison
    this._comparison=null
    return this.exportScene({currentTarget:{dataset:{id,tag:'配色'}}})
  }
 },
 onReady(){this.boot()},
 onUnload(){
  this._alive=false;this._boot++;this._job++
  if(this._studio)this._studio.dispose()
  this._studio=null;this._cv=null
 },
 boot(){
  const seq=++this._boot
  if(this._studio)this._studio.dispose()
  this._studio=null
  this.setData({loading:true,error:''})
  this.createSelectorQuery().select('#scene').fields({node:true,size:true}).exec(async rows=>{
    try{
      if(!this._alive||seq!==this._boot)return
      if(!rows||!rows[0]||!rows[0].node)throw new Error('请使用支持 Canvas 2D 的微信版本')
      this._cv=rows[0].node
      const api=await createStudio(this._cv,rows[0].width)
      if(!this._alive||seq!==this._boot)return api.dispose()
      this._studio=api
      await this.render()
    }catch(e){
      if(this._alive&&seq===this._boot)this.problem(e)
    }
  })
 },
 problem(e){
  console.warn('WheelLab',e)
  this.setData({loading:false,error:/微信|基础库/.test(e.message)?e.message:'素材加载失败，请重试'})
 },
 async render(){
  if(!this._studio||this._lock)return
  const job=++this._job
  this.setData({loading:true,error:''})
  try{
    const ok=await this._studio.draw(this.data.config,this.data.view)
    if(ok&&this._alive&&job===this._job)this.setData({loading:false,error:''})
  }catch(e){if(this._alive&&job===this._job)this.problem(e)}
 },
 sync(config,tab,view,brandIndex,shared=false){
  const d=this.data,id=encode(config),changed=d.detail.id!==id
  const carChanged=d.config.car!==config.car
  const brands=carChanged?brandsFor(config.car):d.brands
  if(!brands[brandIndex])brandIndex=0
  const query=tab==='paint'&&!carChanged?d.query:''
  const patch={tab,view,brandIndex,query}
  if(carChanged){
    patch.carIndex=models.indexOf(config.car)
    patch.brands=brands
  }
  if(changed){
    patch.config=config
    patch.detail=describe(config)
  }
  // Saving and removing are the only operations that change the preset list.
  if(this._saved.length!==d.savedList.length)patch.savedList=this._saved.map(describe)
  patch.isSaved=(patch.savedList||d.savedList).some(s=>s.id===id)

  const previous=this._history[config.wheel]
  const lastFinish=previous===undefined?(byId(config.wheel).defaultFinish||0):previous
  const refreshWheels=this._history[d.config.wheel]===undefined||lastFinish!==config.finish
  this._history[config.wheel]=config.finish
  if(carChanged||tab!==d.tab||brandIndex!==d.brandIndex||
     (tab==='wheel'&&refreshWheels)||(tab==='finish'&&config.wheel!==d.config.wheel)){
    patch.items=options(tab,config,brands[brandIndex],this._history,query)
  }
  const items=patch.items||d.items
  patch.selected=config[tab]===undefined?-1:config[tab]
  const pos=items.findIndex(item=>item.id===patch.selected)
  patch.anchor=items.length?'opt-'+tab+'-'+items[Math.max(0,pos-1)].id:''
  const dirty=changed||d.view!==view
  this.setData(patch)
  if(changed&&!shared){write(LAST,id);write(PREFIX+config.car,id)}
  if(dirty)this.render()
 },
 switchCar(e){
   if(this._lock)return
   const car=models[Number(e.detail.value)]
   if(!car||car===this.data.config.car)return
   const last=decode(read(PREFIX+car))
   const next=last&&last.car===car?last:record(cars[car].initial)
   this.sync(next,'wheel','side',0)
 },
 searchPaint(e){
   if(this._lock||this.data.tab!=='paint')return
   const query=e.detail.value||'',d=this.data
   const items=options('paint',d.config,'',this._history,query)
   this.setData({query,items,anchor:items.length?'opt-paint-'+items[0].id:''})
 },
 clearSearch(){
   this.searchPaint({detail:{value:''}})

 },
 apply(extra){
  if(this._lock)return
  const d=this.data,s=record(d.config,extra)
  if(!decode(encode(s)))return
  this.sync(s,d.tab,d.view,d.brandIndex)
 },
 switchTab(e){
  if(this._lock)return
  const d=this.data,t=current(e).tab
  this.sync(d.config,t==='saved'&&d.tab==='saved'?'wheel':t,d.view,d.brandIndex)
 },
 tapScene(e){
  if(this._lock||!this._studio||this.data.loading||this.data.error)return
  const touch=(e.changedTouches&&e.changedTouches[0])||(e.touches&&e.touches[0])
  this.createSelectorQuery().select('#scene').boundingClientRect(box=>{
   if(!this._alive||!box||this._lock||!this._studio)return
   const px=touch?touch.clientX:e.detail.x
   const py=touch?touch.clientY:e.detail.y
   const d=this.data
   const hit=this._studio.hit((px-box.left)/box.width,(py-box.top)/box.height,d.view)
   if(hit)this.sync(d.config,d.tab,hit,d.brandIndex)
   else this.exportScene()
  }).exec()
 },
 switchView(e){
  if(this._lock)return
  const d=this.data
  this.sync(d.config,d.tab,current(e).view,d.brandIndex)
 },
 filter(e){
  if(this._lock)return
  const d=this.data
  this.sync(d.config,'wheel',d.view,Number(e.detail.value))
 },
 choose(e){
  const id=Number(current(e).id)
  if(this.data.tab==='wheel'){
    const w=byId(id)
    if(!w)return
    const fit=fitFor(this.data.config.car,w)
    const finish=w.finishes[this._history[id]]?this._history[id]:w.defaultFinish||0
    const patch={wheel:id,finish}
    if(fit){patch.front=fit[0];patch.rear=fit[1]}
    this.apply(patch)
  }
  else if(this.data.tab==='finish')this.apply({finish:id})
  else if(this.data.tab==='paint')this.apply({paint:id})
 },
 resizeWheel(e){
  const p=current(e)
  this.apply({[p.axle]:Number(p.size)})
 },
 lower(e){this.apply({drop:Number(e.detail.value)})},
 save(){
  if(this._lock)return
  const d=this.data
  if(d.isSaved)return this.sync(d.config,'saved',d.view,d.brandIndex)
  this._saved.unshift(record(d.config))
  const good=write(SAVED,this._saved.map(encode))
  this.sync(d.config,d.tab,d.view,d.brandIndex)
  tell(good?'已存入我的方案':'存储空间不足，仅本次可用')
 },
 remove(e){
  if(this._lock)return
  const id=current(e).id
  wx.showModal({title:'移除这套搭配？',content:'当前试装画面不会改变。',confirmText:'移除',confirmColor:'#c33a3a',success:res=>{
    if(!res.confirm||!this._alive)return
    this._saved=this._saved.filter(s=>encode(s)!==id)
    if(!write(SAVED,this._saved.map(encode)))tell('移除未能写入本机')
    const d=this.data
    this.sync(d.config,'saved',d.view,d.brandIndex)
  }})
 },
 restore(e){
  const s=decode(current(e).id)
  if(!s||this._lock)return
  this.sync(s,'wheel','side',0)
  wx.pageScrollTo({scrollTop:0,duration:180})
 },
 reset(){
  if(this._lock)return
  this._history={}
  const original=record(cars[this.data.config.car].initial)
  this.sync(original,'wheel','side',0)
  write(PREFIX+original.car,encode(original))
  write(LAST,encode(original))
 },
 references(){
  if(this._lock||this.data.loading)return
  const s=this.data.config,pack=byId(s.wheel).refPack
  if(!pack)return tell('该款暂无品牌参考图')
  wx.navigateTo({
   url:'/'+pack+'/index?wheel='+s.wheel+'&finish='+s.finish,
   events:{selected:payload=>{
     if(!this._alive||s.wheel!==this.data.config.wheel)return
     if(payload.compare){
       const pair=record(s,{finish:Number(payload.i)})
       if(decode(encode(pair)))this._comparison=encode(pair)
       return
     }
     this.apply({finish:Number(payload.i)})
     this.sync(this.data.config,'finish',this.data.view,this.data.brandIndex)
   }},
   fail:()=>tell('未能加载参考图，请检查网络')
  })
 },
 file(){
  return new Promise((resolve,reject)=>{
    const cv=this._cv,w=cv.width,h=cv.height
    const timer=setTimeout(()=>reject(new Error('图片生成超时')),12000)
    const done=()=>{
      if(!this._alive){clearTimeout(timer);reject(new Error('页面已关闭'));return}
      try{
        wx.canvasToTempFilePath({canvas:cv,x:0,y:0,width:w,height:h,destWidth:w,destHeight:h,fileType:'png',
          success:r=>{clearTimeout(timer);resolve(r.tempFilePath)},
          fail:err=>{clearTimeout(timer);reject(err)}},this)
      }catch(err){clearTimeout(timer);reject(err)}
    }
    if(cv.requestAnimationFrame)cv.requestAnimationFrame(done)
    else setTimeout(done,35)
  })
 },
 async capture(s,view){
   for(const mode of ['hd','small']){
     try{
       if(!this._alive||!await this._studio.draw(s,view,mode))throw Error('无法绘制')
       return await this.file()
     }catch(err){
       if(mode==='small'||!this._alive)throw err
       console.warn('Retrying smaller export',err)
     }
   }
 },
 async exportScene(e){
  if(this._lock||this.data.loading||this.data.error)return
  const other=e&&current(e).id
  const a=this.data.config,b=other==='stock'?record(cars[a.car].stock,{paint:a.paint}):decode(other)
  if(b&&encode(a)===encode(b))return tell('两套搭配一致，请换一套')
  this._lock=true;this._job++
  this.setData({working:true})
  const view=this.data.view
  let first,second,err
  try{
    first=await this.capture(a,view)
    if(b)second=await this.capture(b,view)
  }catch(e){err=e}
  finally{
    if(this._alive){
      try{await this._studio.draw(a,view)}catch(e){err=e}
    }
    this._lock=false
    if(this._alive)this.setData({working:false})
  }
  if(!this._alive)return
  if(err){console.warn('Export',err);return tell('生成失败，请重试')}
  if(b){
    this.setData({shots:[{path:first,tag:'当前',info:describe(a)},{path:second,tag:other==='stock'?'原厂':(current(e).tag||'已存'),info:describe(b)}]})
  }else wx.previewImage({current:first,urls:[first],fail:()=>tell('请在手机微信中预览')})
 },
 inspect(e){wx.previewImage({current:current(e).path,urls:this.data.shots.map(s=>s.path)})},
 useComparison(){
   const shot=this.data.shots[1]
   if(!shot||this._lock)return
   const next=decode(shot.info.id)
   this.dismiss()
   if(!next)return
   this.sync(next,shot.tag==='配色'?'finish':'wheel',this.data.view,0)
 },
 dismiss(){this.setData({shots:[]})},
 onShareAppMessage(){
   const d=this.data.detail
   return {title:d.car+' · '+d.paint+' × '+d.wheel+' · '+d.name,path:'/pages/studio/index?s='+d.id+'&v='+this.data.view}
 }
})

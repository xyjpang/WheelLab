const {byId,order,label}=require('./state')
function createPage(pkg){
 return {
  data:{name:'',items:[],selected:0,zoom:''},
  onLoad(q){
   const w=byId(Number(q.wheel))
   if(!w||w.refPack!==pkg)return
   const items=order(w).map(i=>{
     const f=w.finishes[i]
     return {i,name:f.name,code:f.code,source:f.source||'',paired:!!f.paired,method:f.mode?f.mode:f.raw?'原图配色':f.paired?'搭配预览':'参考调色',
       src:f.ref?'/'+pkg+'/photos/'+f.ref:'',x:f.x,y:f.y}
   })
   this.setData({name:label(w),items,selected:Number(q.finish)})
  },
  enlarge(e){
   const path=e.currentTarget.dataset.src
   if(path)this.setData({zoom:path})
  },
  closeZoom(){this.setData({zoom:''})},
  choose(e){
   const i=Number(e.currentTarget.dataset.id)
   const ch=this.getOpenerEventChannel()
   if(ch&&ch.emit)ch.emit('selected',{i,compare:e.currentTarget.dataset.action==='compare'})
   wx.navigateBack()
  }
 }
}
module.exports={createPage}

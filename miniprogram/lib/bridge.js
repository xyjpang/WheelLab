// Load a subpackage on demand. On older runtimes its small bootstrap page
// registers the identical decoder through the shared App instance.
const {packs,files}=require('./assets')
let queue=Promise.resolve()
function page(id,decode){
  return {onLoad(){
    const app=getApp()
    app.bundles[id]=decode
    const done=app.pending[id]
    wx.navigateBack({delta:1,complete(){if(done)done(decode)}})
  }}
}
function openPack(id){
  return new Promise((resolve,reject)=>{
    const app=getApp()
    if(app.bundles[id])return resolve(app.bundles[id])
    let timer=setTimeout(()=>fail(new Error('素材分包加载超时')),24000)
    function fail(e){clearTimeout(timer);delete app.pending[id];reject(e)}
    app.pending[id]=decoder=>{clearTimeout(timer);delete app.pending[id];resolve(decoder)}
    wx.navigateTo({url:'/'+id+'/index',fail})
  })
}
const active={}
function getDecoder(id){
  const app=getApp()
  if(app.bundles[id])return Promise.resolve(app.bundles[id])
  if(active[id])return active[id]
  const job=Promise.resolve().then(()=>packs[id]()).then(f=>{
    if(typeof f!=='function')throw Error('待加载分包')
    return f
  }).catch(()=>{
    const result=queue.then(()=>openPack(id))
    queue=result.catch(()=>null)
    return result
  })
  active[id]=job.then(f=>{delete active[id];app.bundles[id]=f;return f},e=>{delete active[id];throw e})
  return active[id]
}
function resolvePath(name){
  const [pack,file]=files[name]
  if(!pack)return Promise.resolve('/assets/'+file)
  return getDecoder(pack).then(decode=>{
    const fs=wx.getFileSystemManager()
    const path=wx.env.USER_DATA_PATH+'/wl2224-'+file
    fs.writeFileSync(path,decode(file),'base64')
    return path
  })
}
module.exports={resolvePath,page,files}

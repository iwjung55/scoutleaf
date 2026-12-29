// Exercise real service workers with two builds in an isolated persistent
// profile. Taking the loopback server away tests a cold restart without HTTP.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {once}=require('node:events')
const {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync}=require('node:fs')
const {createServer}=require('node:http')
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const engine=require('playwright')[process.env.BROWSER||'chromium']

function otherBuild(root){
 for(const file of ['build.mjs','src','assets','model/weights.json','model/detect.js','crops/LICENSE']){
  cpSync(file,join(root,file),{recursive:true})
 }
 const file=join(root,'src/index.html')
 writeFileSync(file,readFileSync(file,'utf8').replace('<html lang="en">','<html lang="en" data-build="second">'))
 execFileSync(process.execPath,['build.mjs'],{cwd:root})
 return join(root,'dist')
}

async function savePhoto(p,station){
 const pick=p.waitForEvent('filechooser')
 await p.locator('.empty [data-go=capture]').tap()
 await (await pick).setFiles('assets/card.jpg')
 await p.locator('.lens-confirm').tap()
 await p.fill('#station',station)
 await p.locator('[data-days="7"]').tap()
 await p.locator('#hasSpray').tap()
 await p.locator('#changed').tap()
 await p.fill('#cost','84')
 await p.locator('#hasBefore').tap()
 await p.fill('#oldCount','38')
 await p.locator('#weekBefore').tap()
 await p.locator('#submitEntry').tap()
 assert.match(await p.innerText('.metric'),/50% fewer per day/)
 return stored(p)
}
async function stored(p){
 const entries=await p.evaluate(()=>localStorage.getItem(JournalStore.key))
 assert.equal(JSON.parse(entries).length,2)
 assert.doesNotMatch(entries,/data:image/)
 return entries
}
async function reopen(p,entries){
 assert.equal(await stored(p),entries)
 await p.locator('#entries [data-record]').first().tap()
 assert.match(await p.innerText('.metric'),/50% fewer per day/)
 assert.equal(await p.locator('.photoPiece img').count(),0)
}

async function install(p,site){
 return p.evaluate(async site=>{
  const reg=await navigator.serviceWorker.getRegistration(site)
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('No service worker update')),15000)
   reg.addEventListener('updatefound',()=>{
    const next=reg.installing
    const check=()=>{
     if(['installed','redundant','activating','activated'].includes(next.state)){
      clearTimeout(timer)
      resolve(next.state)
     }
    }
    next.addEventListener('statechange',check)
    check()
   },{once:true})
   reg.update().catch(reject)
  })
 },site)
}

async function run(){
 const {preview}=await import('../tools/serve.mjs')
 const dir=mkdtempSync(join(tmpdir(),'scoutleaf-restart-'))
 let ctx,server
 const launch=()=>engine.launchPersistentContext(join(dir,'profile'),{
  executablePath:process.env.BROWSER_PATH||undefined, serviceWorkers:'allow',
  viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'
 })
 try{
  const v1=preview(),v2=preview(otherBuild(dir))
  const failures=[]
  const file=pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href
  let release='first'
  server=createServer((req,res)=>{
   if(req.url==='/control')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Outside the app</title>')
   if(!req.url.startsWith('/field/'))return res.writeHead(404).end()
   req.url=req.url.slice('/field'.length)
   if(release==='interrupted'&&req.url==='/assets/card.jpg')return res.writeHead(503).end()
   const old=release==='first'||release==='mixed'&&req.url==='/index.html'
   ;(old?v1:v2).emit('request',req,res)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const site=base+'/field/'
  const launchPage=async()=>{
   ctx=await launch()
   ctx.setDefaultTimeout(12000)
   ctx.on('request',req=>{
    if(/^https?:/.test(req.url())&&(!req.url().startsWith(base+'/')||req.method()!=='GET'))failures.push(req.method()+' '+req.url())
   })
   const p=ctx.pages()[0]||await ctx.newPage()
   p.on('pageerror',err=>failures.push(err.message))
   return p
  }
  let p=await launchPage()
  await p.goto(file+'#journal')
  const standalone=await savePhoto(p,'Standalone')
  await p.goto(site+'#journal')
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
  const served=await savePhoto(p,'Installed')
  const control=await ctx.newPage()
  await control.goto(base+'/control')
  const sibling='scoutleaf-'+site+'-another/-1234567890abcdef'
  await control.evaluate(name=>caches.open(name).then(()=>true),sibling)
  const cacheKeys=()=>control.evaluate(()=>caches.keys())
  const previous=(await cacheKeys()).find(k=>k.startsWith('scoutleaf-'+site+'-')&&k!==sibling)
  assert.ok(previous)
  for(const failure of ['interrupted','mixed']){
   release=failure
   assert.equal(await install(control,site),'redundant',failure+' build must not replace a working install')
   assert.ok((await cacheKeys()).includes(previous))
   assert.equal(await stored(p),served)
  }
  release='second'
  assert.equal(await install(control,site),'installed')
  // An open review stays on the current build while an update is waiting.
  assert.equal(await p.locator('html').getAttribute('data-build'),null)
  assert.equal(await stored(p),served)
  await p.close()
  await control.evaluate(async ([site,previous])=>{
   for(let i=0;i<120;i++){
    const reg=await navigator.serviceWorker.getRegistration(site)
    if(reg.active?.state==='activated'&&!(await caches.keys()).includes(previous))return
    await new Promise(done=>setTimeout(done,50))
   }
   throw Error('Waiting release did not take over after the last app tab closed.')
  },[site,previous])
  const keys=await cacheKeys()
  assert.ok(keys.includes(sibling),'other Scoutleaf installation must survive')
  assert.equal(keys.filter(k=>k.startsWith('scoutleaf-'+site+'-')&&k!==sibling).length,1,JSON.stringify(keys))
  await ctx.close()
  await new Promise(done=>{server.close(done);server.closeAllConnections()})
  p=await launchPage()
  for(const link of ['?launch=field#journal','index.html?return=1#journal','#journal']){
   const response=await p.goto(site+link)
   assert.ok(response?.fromServiceWorker(),link+' should open without the server')
   assert.equal(await p.locator('html').getAttribute('data-build'),'second')
   await reopen(p,served)
  }
  // Actually decode and count from the offline cache after a browser restart.
  await p.locator('[data-go=home]').first().tap()
  await p.locator('.heroText [data-go=sample]').tap()
  assert.match(await p.innerText('.lens-number'),/19/)
  await p.goto(file+'#journal')
  await reopen(p,standalone)
  assert.deepEqual(failures,[])
  console.log(engine.name(),'passed interrupted and mixed updates, cache isolation, offline cold restart, photo review and standalone records.')
 }finally{
  await ctx?.close()
  server?.close()
  rmSync(dir,{force:true,recursive:true,maxRetries:3})
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})

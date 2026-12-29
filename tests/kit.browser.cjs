// Run from "source" in an extracted kit with Playwright accessible via NODE_PATH.
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const engine=process.env.BROWSER||'chromium'
const folder=resolve(process.env.KIT_ROOT||'..','Practice cards')
async function run(){
 const b=await require('playwright')[engine].launch({executablePath:process.env.BROWSER_PATH||process.env[engine.toUpperCase()+'_PATH']})
 try{
  const context=await b.newContext({offline:true,isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:360,height:800}})
  context.setDefaultTimeout(15000)
  const errors=[]
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.stack)))
  context.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const page=await context.newPage()
  await page.goto(pathToFileURL(resolve(folder,'Start here.html')).href)
  await page.evaluate(async()=>{
   await document.fonts.ready
   for(const pic of document.images)await pic.decode()
   for(const item of document.querySelectorAll('details'))item.open=true
  })
  const cards=await page.evaluate(()=>Array.from(document.images,i=>[i.naturalWidth,i.naturalHeight]))
  assert.deepEqual(cards,Array(5).fill([5184,3456]))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const [app]=await Promise.all([context.waitForEvent('page'),page.locator('.open').tap()])
  const tap=s=>app.locator(s).tap()
  await tap('.heroText [data-go=sample]')
  await tap('.lens-replace')
  const [picker]=await Promise.all([app.waitForEvent('filechooser'),tap('#sheet [data-go=tryFile]')])
  await picker.setFiles(resolve(folder,'1258.jpg'))
  await app.locator('.lens-frame').waitFor()
  assert.equal(await app.locator('.lens-number').innerText(),'27')
  await tap('.lens-sections')
  await tap('.lens-next')
  await tap('.lens-next')
  assert.match(await app.locator('.lens-position').innerText(),/^3 of /)
  await tap('[data-go=exit]')
  await app.locator('.heroText').waitFor()
  assert.deepEqual(await app.evaluate(()=>Object.keys(localStorage)),[])
  await app.close()
  await page.locator('details a').last().tap()
  await page.waitForURL(/Scoutleaf-accuracy.html#photo-1258$/)
  assert.equal(await page.locator('#choose').inputValue(),'1258')
  assert.match(await page.locator('#read').innerText(),/27 circles · 29 labels/)
  assert.deepEqual(errors,[])
  console.log(engine,'passed extracted practice cards, demo upload, section 3, demo privacy, answer and audit links.')
 }finally{await b.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})

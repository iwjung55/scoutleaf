// Small-screen regression for the file picker through the saved review.
// CSS scaling exercises large labels. This does not change device settings.
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const engine=require('playwright')[process.env.BROWSER||'chromium']
const narrow={width:320,height:568},wide={width:568,height:320}

async function run(){
 const browser=await engine.launch({executablePath:process.env.BROWSER_PATH||undefined})
 try{
  const p=await browser.newPage({viewport:wide,hasTouch:true,isMobile:true,offline:true,reducedMotion:'reduce'})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message+'\n'+e.stack))
  const at=s=>p.locator(s),tap=s=>at(s).tap()
  const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  async function onScreen(...selectors){
   await settle()
   for(const s of selectors){
    const b=await at(s).boundingBox()
    const {width,height}=p.viewportSize()
    assert.ok(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=width+1&&b.y+b.height<=height+1,s+' clipped '+JSON.stringify(b))
   }
  }
  await p.goto(pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href)
  await p.evaluate(()=>document.fonts.ready)
  const chosen=p.waitForEvent('filechooser')
  await tap('.heroText [data-go=capture]')
  await (await chosen).setFiles('assets/card.jpg')
  await tap('.lens-crop')
  await onScreen('.lens-apply','.lens-cancel','.lens-reset','.lens-crop-photo')
  await at('.lens-corner').first().press('Shift+ArrowRight')
  const crop=await at('#lens-crop-size').textContent()
  await p.setViewportSize(narrow)
  await onScreen('.lens-apply','.lens-cancel','.lens-reset')
  assert.equal(await at('#lens-crop-size').textContent(),crop)
  await p.setViewportSize(wide)
  await tap('.lens-apply')
  await at('.lens-crop-dialog').waitFor({state:'detached'})
  await tap('.lens-sections')
  await onScreen('.lens-number','.lens-next','.lens-frame','.lens-confirm')
  const before=await at('.lens-number').textContent()
  await tap('.lens-frame')
  const count=await at('.lens-number').textContent()
  assert.equal(Math.abs(Number(count)-Number(before)),1)
  await tap('.lens-next')
  const position=await at('.lens-position').textContent()
  await p.setViewportSize(narrow)
  await settle()
  assert.equal(await at('.lens-position').textContent(),position)
  assert.equal(await at('.lens-number').textContent(),count)
  await tap('.lens-overview')
  await tap('.lens-crop') // Undo the crop before inspecting the dialog again.
  await p.addStyleTag({content:`body, .field, input[type=date], .lens .lens-crop-actions button {font-size:24px!important}`})
  await tap('.lens-crop')
  await settle()
  assert.ok(await at('.lens-crop-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  for(const selector of ['.lens-reset','.lens-cancel','.lens-apply']){
   assert.ok(await at(selector).evaluate(e=>e.scrollWidth<=e.clientWidth+1),selector+' text overflow')
  }
  await tap('.lens-cancel')
  await tap('.lens-confirm')
  await at('#station').fill('Greenhouse A')
  await tap('[data-days="7"]')
  await tap('#hasSpray')
  await tap('#changed')
  await tap('#hasBefore')
  await tap('#weekBefore')
  await at('#oldCount').fill('38')
  for(const s of ['#from','#to','#sprayed','#oldFrom','#oldTo']){
   const width=await at(s).evaluate(e=>e.getBoundingClientRect().width/parseFloat(getComputedStyle(e).fontSize))
   assert.ok(width>=9.5,s+' too narrow for a date and picker at 150%')
  }
  await tap('#submitEntry')
  assert.match(await at('.metric').innerText(),/50% fewer per day/)
  await tap('#journalLink')
  assert.equal(await at('[data-record]').count(),2)
  assert.deepEqual(errors,[])
  console.log(engine.name(),'passed compact crop, guided review, rotation, enlarged actions and date fields through saved comparison.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

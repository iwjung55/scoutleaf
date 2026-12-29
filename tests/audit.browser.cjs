const {existsSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {signature}=require('../docs/accuracy.json')
const e=process.env.BROWSER||'chromium'
const archive=process.env.AUDIT_HTML||['out/Scoutleaf-accuracy.html','../Scoutleaf-accuracy.html'].find(x=>existsSync(x))
assert.ok(archive,'Build the photo audit first or use the packaged report.')
async function run(){
 const b=await require('playwright')[e].launch({executablePath:process.env.BROWSER_PATH||process.env[e.toUpperCase()+'_PATH']})
 try{
  const p=await b.newPage({offline:true,viewport:{width:375,height:812},hasTouch:true,isMobile:true})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.stack))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const t=s=>p.locator(s).innerText()
  const tap=s=>p.locator(s).tap()
  const change=(s,val)=>p.locator(s).selectOption(val)
  // Same fingerprint as tools/measure.cjs. The journal and the personal
  // tester must both use the scanner that generated the published figures.
  for(const asset of ['dist/offline/Scoutleaf.html',archive]){
   await p.goto(pathToFileURL(resolve(asset)).href+'#journal')
   const scanner=await p.evaluate(()=>[
    document.querySelector('#detector').textContent,JSON.stringify(weights),Lens.scan.toString()
   ].join('\n'))
   assert.equal(createHash('sha256').update(scanner).digest('hex'),signature,asset+' differs from the measured scanner')
  }
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await t('#headline'),'57 of 74 within two')
  assert.equal(await p.locator('#simulation tbody tr').count(),11)
  assert.match(await t('#read'),/59 circles · 47 labels/)
  assert.match(await t('#paired'),/29% lower/)
  assert.match(await t('#paired'),/unchanged/)
  await change('#example','1005,1175')
  assert.match(await t('#paired'),/32% higher/)
  assert.match(await t('#paired'),/11% lower/)
  await change('#example','1209,1207')
  assert.match(await t('#paired'),/50% lower/)
  const detail=await t('#read')
  await tap('#next');assert.notEqual(await t('#read'),detail);await tap('#back')
  assert.equal(await t('#read'),detail)
  for(const width of [320,390,860,1280]){
   await p.setViewportSize({width,height:820})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'page should fit '+width)
  }
  await tap('#zoom');await tap('#zoom')
  assert.ok(await p.evaluate(()=>document.querySelector('#viewport').scrollWidth>=3.9*document.querySelector('#viewport').clientWidth))
  await tap('#zoom')
  async function hasMarks(){return p.evaluate(()=>{
   const c=document.querySelector('canvas')
   return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x>0)
  })}
  assert.ok(await hasMarks())
  await tap('#ai');await tap('#human');assert.ok(!(await hasMarks()))
  await tap('#human');assert.ok(await hasMarks())
  await tap('#ai')
  await change('#group','external')
  assert.equal(await t('#headline'),'3 of 28 within two')
  assert.match(await t('#read'),/818 circles · 3,686 labels/)
  await change('#browser','webkit')
  assert.equal(await t('#headline'),'3 of 26 within two')
  assert.match(await t('#read'),/Manual count requested/)
  assert.match(await t('#finding'),/5,006/)
  await change('#group','fresh')
  assert.equal(await t('#headline'),'56 of 74 within two')
  await change('#group','repeat')
  assert.equal(await p.locator('#choose option').count(),70)
  await change('#group','related')
  assert.equal(await p.locator('#choose option').count(),84)
  await p.locator('#examplePhotos button').last().tap()
  assert.equal(await p.locator('#choose').inputValue(),'1207')
  assert.match(await t('#read'),/18 circles · 18 labels/)
  const n=await p.evaluate(async()=>{
   for(const card of cards){
    const im=new Image()
    im.src='data:image/jpeg;base64,'+card.jpg
    await im.decode()
    if(im.naturalWidth!==1100||Math.abs(im.naturalHeight-im.naturalWidth*card.height/card.width)>1)throw Error('Preview '+card.id)
   }
   return cards.length
  })
  assert.equal(n,256)
  assert.deepEqual(errors,[])
  console.log(e,'offline report passed, 256 previews, overlays, groups, zoom and both engines')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

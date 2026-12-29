// Opt-in browser coverage. Run with Playwright on NODE_PATH and its Chromium installed.
// No network, project build, device camera, or real user data required.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const read = name => fs.readFileSync(name, 'utf8')
const base64 = name => fs.readFileSync('assets/' + name).toString('base64')
const styles = read('src/style.css').replace('__SANS__', 'data:font/woff2;base64,'+base64('sans.woff2'))
  .replace('__SERIF__', 'data:font/woff2;base64,'+base64('serif.woff2'))
  .replace('__HAND__', 'data:font/woff2;base64,'+base64('pencil.woff2')) + read('src/lens.css')
const html = read('src/index.html').replace('__STYLES__',styles).replace('__WEB__','')
  .replace('__BRAND__',read('src/brand.html')).replace('__ENGINE__','').replace('__BUNDLE__','')
const source = 'data:image/jpeg;base64,' + base64('card.jpg')
async function test() {
  const engine = require('playwright')[process.env.BROWSER || 'chromium']
  const browser = await engine.launch({executablePath:process.env.BROWSER_PATH})
  try {
    const page = await browser.newPage({viewport:{width:1360,height:820},hasTouch:true,offline:true})
    const errors = []
    page.on('pageerror',e=>errors.push(e))
    await page.setContent(html)
    for (const path of ['src/icons.js','model/detect.js','src/lens.js']) await page.addScriptTag({path})
    await page.evaluate(async ({source,lens,weights}) => {
      window.weights = weights
      window.SKETCHES = {lens}
      window.source = source
      window.openCard = (file,initial) => {
        window.cleanup?.()
        window.cleanup = Lens.mount(document.querySelector('main'), {file,initial,
          onConfirm(value){window.result = value},
          onCancel(){window.cancelled = true},
          onReplace(){window.replaced = true}})
      }
      document.querySelector('#practice').hidden = false
      const data = Uint8Array.from(atob(source.split(',')[1]), c=>c.charCodeAt(0))
      openCard(new File([data], 'photo.jpg', {type:'image/jpeg'}))
    },{source,lens:read('assets/lens.svg').replaceAll('#163926','currentColor'),weights:require('../model/weights.json')})
    const frame = page.locator('.lens-frame')
    const count = async () => Number(await page.locator('.lens-number').textContent())
    const click = name => page.locator('.lens-'+name).click()
    const screenshot = async name => {
      if (process.env.LENS_SHOTS) await page.screenshot({path:'tests/lens-'+name+'.png',fullPage:true})
    }
    await frame.waitFor()
    const start = await count()
    assert.ok(start>0)
    if (engine.name() === 'chromium') assert.equal(start,19)
    await page.waitForTimeout(850)
    await screenshot('desktop')
    await click('confirm')
    const first = await page.evaluate(()=>[result.marks[0],result.count,result.confirmed,result.photo.startsWith('data:image/jpeg;base64,')])
    assert.deepEqual(first.slice(1),[start,true,true])
    const rect = await frame.boundingBox()
    const pt = first[0]
    await page.mouse.click(rect.x+rect.width*pt[0], rect.y+rect.height*pt[1])
    assert.equal(await count(),start-1)
    await click('undo')
    assert.equal(await count(),start)
    await click('in')
    const [cx,cy] = [rect.x+rect.width/2, rect.y+rect.height/2]
    await page.mouse.move(cx,cy)
    await page.mouse.down()
    await page.mouse.move(cx+40,cy+50,{steps:4})
    await page.mouse.up()
    assert.equal(await count(),start)
    await page.mouse.click(cx+40,cy+50)
    assert.equal(await count(),start+1)
    await click('confirm')
    const [u,v] = await page.evaluate(()=>result.marks.at(-1))
    assert.ok(Math.abs(u-.5)<.003 && Math.abs(v-.5)<.003)
    await click('fit')
    await click('undo')
    await frame.focus()
    await page.keyboard.press(']')
    await page.keyboard.press('Enter')
    assert.equal(await count(), start-1)
    await click('undo')
    await click('visibility')
    await frame.click()
    assert.equal(await count(),start)
    await page.setViewportSize({width:390,height:844})
    await page.waitForTimeout(80)
    await screenshot('mobile')
    const mobile = await frame.boundingBox()
    await page.touchscreen.tap(mobile.x+mobile.width*.1,mobile.y+mobile.height*.5)
    assert.equal(await count(),start+1)
    await click('confirm')
    await page.evaluate(()=>openCard(null,result))
    await frame.waitFor()
    assert.equal(await count(),start+1)
    await click('toggle')
    const input = page.locator('.lens-input')
    for (const text of ['','-2','3.5','1x','1000001']) {
      await input.fill(text)
      assert.ok(await page.locator('.lens-confirm').isDisabled())
    }
    await input.fill('42')
    await screenshot('manual')
    await click('confirm')
    assert.deepEqual(await page.evaluate(()=>[result.marks,result.count]),[[],42])
    await page.evaluate(()=>{
      const canvas=document.createElement('canvas')
      canvas.width=600; canvas.height=980
      openCard(canvas.toDataURL())
    })
    await input.waitFor()
    await screenshot('blank')
    assert.ok(await page.locator('.lens-confirm').isDisabled())
    await input.fill('0')
    await click('confirm')
    assert.equal(await page.evaluate(()=>result.count),0)
    await page.evaluate(()=>openCard(new File(['broken'], 'err.jpg', {type:'image/jpeg'})))
    await page.locator('.lens-error').waitFor()
    await click('back')
    await click('replace')
    assert.ok(await page.evaluate(()=>cancelled && replaced))
    assert.deepEqual(errors,[])
    console.log(engine.name(), start, 'suggested circles. All photo checks passed.')
  } finally { await browser.close() }
}
test().catch(err=>{console.error(err);process.exitCode=1})

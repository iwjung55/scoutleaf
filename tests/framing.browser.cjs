// Run after build.mjs with Playwright on NODE_PATH. Only synthetic frames and the bundled card are used.
const {pathToFileURL} = require('node:url')
const {resolve} = require('node:path')
const assert = require('node:assert/strict')
const engine = require('playwright')[process.env.BROWSER || 'chromium']
const site = pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href

async function run() {
  const browser = await engine.launch({executablePath:process.env.BROWSER_PATH})
  try {
    const mobile = engine.name() === 'webkit'
    const page = await browser.newPage({
      viewport:mobile ? {width:390,height:844} : {width:1280,height:800},
      hasTouch:true,isMobile:mobile,offline:true,reducedMotion:'reduce'
    })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', e => errors.push([e.message,e.stack].join('\n')))
    // Mount the lens harness outside the home page's scroll animation.
    await page.goto(site+'#journal')
    const lens = name => page.locator('.lens-'+name)
    // Keep WebKit's emulated phone on touch for both the photo and the controls.
    const click = (name,options) => mobile ? lens(name).tap(options) : lens(name).click(options)
    const corner = i => lens('corner').nth(i)
    const box = () => lens('crop-photo').boundingBox()
    const status = () => page.locator('#lens-crop-size').textContent()
    const screenshot = async name => {
      if (process.env.LENS_SHOTS) await page.screenshot({path:'tests/'+engine.name()+'-'+name+'.png'})
    }
    const open = async () => {
      await click('crop')
      await lens('crop-dialog').waitFor()
      await page.evaluate(async()=>{await document.fonts.ready})
      assert.ok(await lens('crop-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
    }
    const rescan = async () => {
      await click('apply')
      await lens('crop-dialog').waitFor({state:'detached'})
      assert.equal(await lens('crop').innerText(),'Undo crop')
    }
    await page.evaluate(async () => {
      const card = new Image()
      card.src = SAMPLE
      await card.decode()
      window.testPhoto = async (w,h) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#214c38'
        ctx.fillRect(0,0,w,h)
        ctx.drawImage(card,w/4,h/4,w/2,h/2)
        const blob = await new Promise(resolve=>canvas.toBlob(resolve))
        return new File([blob],'test.png',{type:'image/png'})
      }
      window.review = (file,initial) => {
        window.release?.()
        window.release = Lens.mount(document.querySelector('main'),{file,initial,
          onConfirm(data){window.checked = data},onCancel(){window.release()}})
      }
      review(await testPhoto(2400,1600))
    })

    // A small card surrounded by foliage should not silently confirm zero.
    await lens('input').waitFor()
    assert.ok(await lens('confirm').isDisabled())
    await lens('input').fill('0')
    await click('confirm')
    await page.evaluate(()=>review(null,checked))
    await lens('input').waitFor()
    assert.equal(await lens('input').inputValue(),'0')
    assert.match(await lens('warning').innerText(),/yellow card/)
    await page.evaluate(async()=>review(await testPhoto(2400,1600)))
    await lens('input').fill('0')
    await click('in')
    await open()
    await screenshot('crop')
    await corner(0).press('Shift+ArrowRight')
    await corner(0).press('Shift+ArrowDown')
    assert.match(await status(),/1800 × 1200/)
    await click('reset')
    assert.match(await status(),/2400 × 1600/)
    await page.keyboard.press('Escape')
    await lens('crop-dialog').waitFor({state:'detached'})
    assert.equal(await lens('input').inputValue(),'0')
    assert.equal(await lens('fit').innerText(),'2×')

    // Drag in desktop mode and use actual taps on the phone. The box must survive rotation.
    await open()
    const rect = await box()
    for (const [i,n] of [[0,.25],[3,.75]]) {
      const x = rect.x+n*rect.width, y = rect.y+n*rect.height
      if (mobile) await page.touchscreen.tap(x,y)
      else {
        const r = await corner(i).boundingBox()
        await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
        await page.mouse.down()
        await page.mouse.move(x,y,{steps:6})
        await page.mouse.up()
      }
    }
    const originalSize = await status()
    assert.match(originalSize,/^(11[89]\d|12[01]\d) × (79\d|80\d) px/)
    await page.setViewportSize({width:844,height:390})
    await screenshot('landscape')
    assert.ok(await lens('crop-dialog').evaluate(el=>el.scrollHeight<=el.clientHeight))
    await page.setViewportSize({width:320,height:610})
    await screenshot('small')
    assert.equal(await status(),originalSize)
    assert.ok(await lens('crop-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
    await rescan()
    await lens('number').waitFor()
    assert.ok(Number(await lens('number').innerText())>0)
    await screenshot('checked')
    await click('crop')
    assert.equal(await lens('input').inputValue(),'0')
    assert.equal(await lens('fit').innerText(),'2×')
    assert.ok(await page.evaluate(()=>checked.manual && !checked.marks.length && checked.count===0))

    // A cancelled rescan must not overwrite an edit or release a late result.
    await click('fit')
    await click('toggle')
    await click('frame',{position:{x:16,y:16}})
    await open()
    await page.evaluate(()=>{
      document.querySelector('.lens-apply').click()
      document.querySelector('.lens-cancel').click()
    })
    assert.equal(await lens('number').innerText(),'1')
    await open()
    for (let step=0;step<3;step++) {
      for (const dir of ['Right','Down']) await corner(0).press('Shift+Arrow'+dir)
      for (const dir of ['Left','Up']) await corner(3).press('Shift+Arrow'+dir)
    }
    assert.match(await status(),/1200 × 800/)
    await rescan()
    await click('crop')
    assert.equal(await lens('number').innerText(),'1')
    await click('undo')
    assert.equal(await lens('number').innerText(),'0')

    // Only the selected pixels and their corresponding marks leave the lens.
    await open()
    for (const n of [.25,.75]) {
      const r = await box()
      await page.touchscreen.tap(r.x+r.width*n,r.y+r.height*n)
    }
    await rescan()
    await click('confirm')
    const confirmed = await page.evaluate(async () => {
      const img = new Image()
      img.src = checked.photo
      await img.decode()
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(img,0,0,1,1)
      return {count:checked.count,marks:checked.marks,manual:checked.manual,pixel:[...ctx.getImageData(0,0,1,1).data]}
    })
    assert.ok(confirmed.count>0 && !confirmed.manual)
    assert.equal(confirmed.marks.length,confirmed.count)
    assert.ok(confirmed.marks.flat().every(n=>n>=0 && n<=1))
    assert.ok(confirmed.pixel[0]>110 && confirmed.pixel[1]>100, 'cropped output should show the yellow card')
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/data:image|marks/)

    // A crop may enlarge the view but cannot invent detail on a tiny card.
    await page.evaluate(async()=>review(await testPhoto(96,64)))
    await lens('input').waitFor()
    await open()
    await rescan()
    assert.ok(await lens('input').isVisible())
    assert.ok(await lens('confirm').isDisabled())
    await lens('input').fill('0')
    await click('confirm')
    assert.ok(await page.evaluate(()=>checked.manual && checked.count===0))
    await page.evaluate(()=>review(null,checked))
    await lens('input').waitFor()
    await open()
    assert.match(await status(),/^6\d × 4\d px/)
    await rescan()
    assert.ok(await lens('input').isVisible())
    assert.ok(await lens('confirm').isDisabled())
    assert.deepEqual(errors,[])
    console.log(engine.name(),'passed crop review, keyboard, touch, cancel, undo and manual zero.')
  } finally { await browser.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})

// Run after node build.mjs with Playwright on NODE_PATH. No camera or network needed.
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const engine = require('playwright')[process.env.BROWSER || 'chromium']
const file = pathToFileURL(resolve(__dirname,'../dist/offline/Scoutleaf.html')).href
const card = resolve(__dirname,'../assets/card.jpg')

async function run() {
  const browser = await engine.launch({executablePath:process.env.BROWSER_PATH})
  try {
    const page = await browser.newPage({
      offline:true, serviceWorkers:'block', viewport:{width:390,height:844},
      isMobile:true, hasTouch:true, reducedMotion:'reduce'
    })
    page.setDefaultTimeout(9000)
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url())})
    const at = selector => page.locator(selector)
    const tap = selector => at(selector).tap()
    const demo = () => tap('.heroText [data-go=sample]')
    const clean = async () => {
      assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[])
      assert.deepEqual(await page.evaluate(()=>Object.keys(sessionStorage)),[])
      assert.equal(await page.evaluate(()=>JSON.stringify(history.state).includes('data:image/')),false)
    }
    async function choose(action, capture, image) {
      await tap('.lens-replace')
      assert.match(await at('#sheet').innerText(),/fictional/i)
      const pending = page.waitForEvent('filechooser')
      await tap('#sheet [data-go='+action+']')
      const input = await pending
      assert.equal(await input.element().getAttribute('capture'),capture)
      await input.setFiles(image)
      await at('.lens-frame').waitFor()
      assert.ok(await at('#practice').isVisible())
    }

    // Delay one dispatch to a real Worker so that even fast machines exercise cancellation.
    await page.addInitScript(()=>{
      const info = window.probe = {pause:true, waiting:false, cancelled:false, finished:0}
      window.Worker = class extends Worker {
        postMessage(...args) {
          if (document.body.dataset.page !== 'lens') return super.postMessage(...args)
          this.addEventListener('message',()=>info.finished++)
          if (!info.pause) return super.postMessage(...args)
          info.pause = false
          info.waiting = true
          this.timer = setTimeout(()=>super.postMessage(...args),6000)
        }
        terminate() {
          if (this.timer) {
            clearTimeout(this.timer)
            info.cancelled = true
          }
          super.terminate()
        }
      }
    })
    await page.goto(file)
    await clean()
    await demo()
    await page.waitForFunction(()=>window.probe.waiting)
    await at('.lens-progress').waitFor()
    await tap('.lens-back')
    await page.waitForFunction(()=>window.probe.cancelled)
    assert.equal(await page.evaluate(()=>window.probe.finished),0)
    await at('.heroText').waitFor()
    assert.ok(await at('#practice').isHidden())
    await clean()

    // A synthetic yellow card has two separated pale flecks, unlike the included sample.
    const png = await page.evaluate(()=>{
      const c = document.createElement('canvas')
      c.width = 2048
      c.height = 1365
      const ctx = c.getContext('2d')
      ctx.fillStyle = 'rgb(230,190,25)'
      ctx.fillRect(0,0,c.width,c.height)
      ctx.fillStyle = 'rgb(240,225,210)'
      ctx.fillRect(300,270,6,8)
      ctx.fillRect(1600,930,6,8)
      return c.toDataURL().split(',')[1]
    })
    await demo()
    const sample = Number(await at('.lens-number').innerText())
    assert.ok(sample>2)
    await choose('tryCamera','environment',card)
    assert.equal(Number(await at('.lens-number').innerText()),sample)
    await choose('tryFile',null,{name:'practice.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
    assert.equal(await at('.lens-number').innerText(),'2')
    assert.equal(await page.evaluate(()=>window.probe.finished),3)
    await tap('.lens-confirm')
    assert.match(await at('.demoNote').innerText(),/fictional/i)
    assert.equal(await at('.photoPiece svg g').count(),2)
    assert.match(await at('.compareRow').first().innerText(),/38 adults/)
    assert.match(await at('.compareRow').last().innerText(),/2 adults/)
    await tap('.reportFoot [data-go=journal]')
    assert.equal(await at('.entry').count(),2)
    await clean()
    await tap('#practice [data-go=exit]')
    await tap('#journalLink')
    await at('.journal .empty').waitFor()
    assert.equal(await at('.entry').count(),0)
    await page.reload()
    await at('.journal .empty').waitFor()
    await clean()

    // With no Worker API the embedded classifier must still handle a chosen file.
    await page.evaluate(()=>{window.Worker = undefined})
    await tap('.journal [data-go=sample]')
    assert.equal(Number(await at('.lens-number').innerText()),sample)
    await choose('tryFile',null,card)
    assert.equal(Number(await at('.lens-number').innerText()),sample)
    assert.equal(await page.evaluate(()=>window.probe.finished),0)
    await tap('.lens-confirm')
    await tap('#practice [data-go=exit]')
    await at('.journal .empty').waitFor()
    await clean()
    assert.deepEqual(errors,[])
    console.log(engine.name(),'passed demo isolation, touch chooser, worker cancellation and fallback.')
  } finally { await browser.close() }
}
run().catch(err=>{console.error(err);process.exitCode=1})

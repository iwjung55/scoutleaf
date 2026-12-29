// Run against the offline build with BROWSER=chromium or webkit.
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const engine = require('playwright')[process.env.BROWSER || 'chromium']
const site = pathToFileURL(resolve(__dirname,'../dist/offline/Scoutleaf.html')).href

async function run() {
  const browser = await engine.launch({executablePath:process.env.BROWSER_PATH})
  try {
    const page = await browser.newPage({
      viewport:{width:375,height:667}, isMobile:true, hasTouch:true,
      offline:true, serviceWorkers:'block', reducedMotion:'reduce'
    })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url())})
    const at = selector => page.locator(selector)
    const tap = selector => at(selector).tap()

    async function checkPrivacy() {
      const {stored,route} = await page.evaluate(()=>({
        stored:localStorage.length+sessionStorage.length,
        route:JSON.stringify([history.state,location.search,location.hash])
      }))
      assert.equal(stored,0)
      assert.doesNotMatch(route,/Zigzag|7384|6195|data:image|blob:|card\.jpg|"marks"|"photo"/i)
    }
    async function backToPrompt() {
      await page.goBack()
      assert.equal(await at('#sheet[open] h2').innerText(),'Leave this check?')
      await checkPrivacy()
    }
    async function onScreen(name) {
      await at('body[data-page="'+name+'"]').waitFor()
      await at('#sheet').waitFor({state:'hidden'})
      await page.waitForFunction(name=>history.state?.view===name,name)
      await checkPrivacy()
    }
    async function exerciseDraft(name,fields) {
      for (const [selector,value] of Object.entries(fields)) await at(selector).fill(value)
      await checkPrivacy()
      // Cancel and a browser Forward gesture must both keep live, unsaved input.
      for (const resume of [()=>tap('#sheet [data-go=close]:text-is("Cancel")'),()=>page.goForward()]) {
        await backToPrompt()
        await resume()
        await onScreen(name)
        for (const [selector,value] of Object.entries(fields)) {
          await at(selector).waitFor()
          assert.equal(await at(selector).inputValue(),value)
        }
      }
      await backToPrompt()
      await tap('#accept')
      await onScreen('home')
      await page.goForward()
      await onScreen('home')
    }

    await page.goto(site)
    await tap('[data-go=manual]')
    await exerciseDraft('details',{'#station':'Zigzag 4','#count':'7384'})

    const choose = async selector=>{
      const picker = page.waitForEvent('filechooser')
      await tap(selector)
      await (await picker).setFiles(resolve(__dirname,'../assets/card.jpg'))
      await at('.lens-frame').waitFor()
    }
    await choose('[data-go=pick]')
    await tap('.lens-toggle')
    await exerciseDraft('lens',{'.lens-input':'6195'})
    // A shortcut changes a date without firing input. Closing with Escape
    // must return to the same screen without adding a navigation step.
    await tap('[data-go=manual]')
    await tap('[data-days="7"]')
    const hung = await at('#from').inputValue()
    const length = await page.evaluate(()=>history.length)
    await backToPrompt()
    await page.keyboard.press('Escape')
    await onScreen('details')
    assert.equal(await at('#from').inputValue(),hung)
    assert.equal(await page.evaluate(()=>history.length),length)
    await at('.skip').focus()
    await page.keyboard.press('Enter')
    await onScreen('details')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'main')
    assert.equal(await page.evaluate(()=>history.length),length)
    await tap('#editBack')
    await onScreen('home')

    // Discard an earlier scan without losing the confirmed current card.
    await choose('[data-go=pick]')
    await tap('.lens-confirm')
    await tap('#hasBefore')
    await at('#oldCount').fill('8')
    await choose('#oldPhoto')
    await tap('.lens-toggle')
    await at('.lens-input').fill('0')
    await page.goBack()
    assert.equal(await at('#sheet[open] h2').innerText(),'Discard photo changes?')
    await tap('#accept')
    await onScreen('details')
    assert.equal(await at('#oldCount').inputValue(),'8')
    // The discarded earlier photo must not be replaced by the current one.
    await page.goForward()
    await onScreen('details')
    assert.equal(await at('#oldCount').inputValue(),'8')
    assert.equal(await at('#adjustMarks').count(),1)
    assert.deepEqual(errors,[])
    console.log(engine.name(),'passed. Back, Cancel, Forward and Leave for manual and photo drafts.')
  } finally { await browser.close() }
}
run().catch(error=>{ console.error(error); process.exitCode=1 })

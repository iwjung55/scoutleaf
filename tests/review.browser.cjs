// Optional section review. Run after build.mjs with the same Playwright setup as framing.browser.cjs.
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {resolve} = require('node:path')
const engine = require('playwright')[process.env.BROWSER || 'chromium']

async function run() {
  const browser = await engine.launch({executablePath:process.env.BROWSER_PATH})
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},offline:true,isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(8000)
    await page.goto(pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href+'#journal')
    await page.evaluate(async () => {
      await document.fonts.ready
      window.openReview = (initial,file) => {
        window.release?.()
        window.release = Lens.mount(document.querySelector('main'),{file,initial,
          onConfirm:data=>window.confirmed=data,onCancel:()=>openReview(window.confirmed)})
      }
      // Encode normalized coordinates in the red and green channels to see
      // which pixels actually appeared, independently of the viewport math.
      window.fixture = (w,h,count,points) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        const pixels = ctx.createImageData(w,h)
        for (let y=0,i=0; y<h; y++) for (let x=0; x<w; x++,i+=4) {
          pixels.data[i] = x*255/(w-1)
          pixels.data[i+1] = y*255/(h-1)
          pixels.data[i+3] = 255
        }
        ctx.putImageData(pixels,0,0)
        if (count === null) return openReview(null,canvas.toDataURL())
        const marks = points || Array.from({length:count},(_,i)=>[(i%40+.5)/40,(Math.floor(i/40)+.5)/Math.ceil(count/40)])
        openReview({photo:canvas.toDataURL(),marks,count,manual:false})
      }
      window.bounds = () => {
        const canvas = document.querySelector('.lens-frame canvas')
        const pixel = (x,y) => [...canvas.getContext('2d').getImageData(x,y,1,1).data].slice(0,2)
        return [...pixel(0,0),...pixel(canvas.width-1,canvas.height-1)]
      }
      openReview(null,SAMPLE)
    })
    const get = name => page.locator('.lens-'+name)
    const tap = name => get(name).tap()
    const count = async () => Number(await get('number').innerText())
    const point = async (u,v) => {
      const r = await get('frame').boundingBox()
      await page.touchscreen.tap(r.x+r.width*u,r.y+r.height*v)
    }
    const position = () => get('position').innerText()

    // The sample can be confirmed immediately, with no walk-through required.
    const start = await count()
    assert.ok(start>0 && await get('route').isHidden())
    assert.match(await get('warning').innerText(),/miss whiteflies on dense cards/)
    await tap('confirm')
    await tap('sections')
    assert.equal(await position(),'1 of 6')
    assert.ok(await get('prev').isDisabled())
    await tap('next')
    await tap('in')
    await tap('visibility')
    await point(.5,.5)
    assert.equal(await count(),start)
    await point(.5,.5)
    assert.equal(Math.abs(await count()-start),1)
    await tap('back')
    assert.equal(await count(),start)
    assert.equal(await get('fit').innerText(),'1×')
    assert.ok(await get('route').isHidden() && await get('undo').isDisabled())

    // A keyboard user stays in the visible section, then can switch to a
    // single touch without the instructions moving the controls on blur.
    await page.evaluate(()=>fixture(1200,800,2,[[.9,.9],[.2,.2]]))
    await tap('sections')
    const topLeft = await page.evaluate(()=>bounds())
    await get('frame').press(']')
    assert.deepEqual(await page.evaluate(()=>bounds()),topLeft)
    await page.keyboard.press('Enter')
    assert.equal(await count(),1)
    await tap('next')
    assert.equal(await position(),'2 of 6')
    await tap('confirm')
    assert.deepEqual(await page.evaluate(()=>confirmed.marks),[[.9,.9]])

    // Just outside the first viewport is a mark whose touch target would
    // otherwise extend back into the photo even though no ink is visible.
    await page.evaluate(()=>fixture(1200,800,1,[[(1+13/348)/2.74,.5/1.87]]))
    await tap('sections')
    await point(.996,.5)
    assert.equal(await count(),2)

    await page.evaluate(()=>fixture(1200,800,0))
    assert.match(await get('guide').innerText(),/missed whiteflies/)
    await get('sections').press('Enter')
    assert.ok(await get('next').evaluate(el=>el.matches(':focus')))
    // The same insect appears on both sides of a seam. A tap toggles the
    // existing circle rather than counting a second insect in the next view.
    await point(.94,.5)
    await tap('confirm')
    const [x,y] = await page.evaluate(()=>confirmed.marks[0])
    assert.ok(Math.abs(x-.343)<.005 && Math.abs(y-.267)<.005)
    await tap('next')
    assert.equal(await position(),'2 of 6')
    await point(.07,.5)
    assert.equal(await count(),0)
    await tap('undo')
    assert.equal(await count(),1)
    const view = await page.evaluate(()=>bounds())
    await tap('in')
    await tap('center')
    assert.deepEqual(await page.evaluate(()=>bounds()),view)
    await tap('prev')
    await get('next').press('Enter')
    assert.equal(await position(),'2 of 6')
    await tap('crop')
    await tap('cancel')
    assert.equal(await position(),'2 of 6')
    await tap('crop')
    await tap('apply')
    await get('crop-dialog').waitFor({state:'detached'})
    assert.ok(await get('route').isHidden())
    await tap('crop')
    assert.equal(await position(),'2 of 6')
    assert.deepEqual(await page.evaluate(()=>bounds()),view)
    await tap('undo')
    assert.equal(await count(),0)
    await tap('overview')
    assert.equal(await get('fit').innerText(),'1×')
    await tap('toggle')
    await get('input').fill('0')
    await tap('sections')
    assert.match(await get('guide').innerText(),/overlap/)
    await tap('confirm')
    assert.ok(await page.evaluate(()=>confirmed.manual && !confirmed.marks.length && confirmed.count===0))
    await get('input').fill('42')
    await tap('confirm')
    await page.evaluate(()=>openReview(confirmed))
    assert.equal(await get('toggle').innerText(),'Start circles from zero')
    await tap('toggle')
    assert.equal(await count(),0)
    await tap('toggle')
    assert.equal(await get('input').inputValue(),'42')

    // Nearby insects must remain independently editable at high magnification.
    await page.evaluate(()=>fixture(1200,800,0))
    for (let i=0;i<3;i++) await tap('in')
    assert.equal(await get('fit').innerText(),'8×')
    await point(.5,.5)
    await point(.55,.5)
    assert.equal(await count(),2)
    await point(.5,.5)
    assert.equal(await count(),1)
    await tap('undo')
    assert.equal(await count(),2)

    for (const [w,h] of [[1200,120],[120,1200]]) {
      await page.evaluate(args=>fixture(...args),[w,h,0])
      assert.match(await get('error').innerText(),/Crop the photo to one card/)
      assert.equal(await get('sections').count(),0)
    }
    for (const [w,h,n] of [[800,1200,0],[1200,300,0],[300,1200,0],[900,900,100],[1200,800,2000]]) {
      await page.evaluate(args=>fixture(...args),[w,h,n])
      await page.setViewportSize({width:320,height:610})
      await tap('sections')
      assert.ok(await get('route').evaluate(el=>el.scrollWidth<=el.clientWidth))
      if (n) assert.match(await get('warning').innerText(),/miss whiteflies on dense cards/)
      const initialZoom = parseFloat(await get('fit').innerText())
      assert.ok(initialZoom>1 && initialZoom<16)
      for (let i=0;i<3 && !await get('in').isDisabled();i++) await tap('in')
      assert.equal(await get('fit').innerText(),'16×')
      assert.ok(await get('in').isDisabled())
      await tap('center')
      const first = await page.evaluate(()=>bounds())
      await page.setViewportSize({width:844,height:390})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      assert.ok((await page.evaluate(()=>bounds())).every((v,i)=>Math.abs(v-first[i])<=2))
      const views = await page.evaluate(()=>{
        const list = []
        while (!document.querySelector('.lens-route').hidden && list.length<60) {
          list.push(bounds())
          document.querySelector('.lens-next').click()
        }
        return list
      })
      assert.ok(views.length>=4 && views.length<60)
      assert.equal(new Set(views.map(v=>v.join())).size,views.length)
      for (let x=0;x<=255;x+=5) for (let y=0;y<=255;y+=5) {
        assert.ok(views.some(([l,t,r,b])=>x>=l-1 && x<=r+1 && y>=t-1 && y<=b+1),'unseen area on '+w+' × '+h)
      }
      assert.ok(await get('route').isHidden())
      assert.equal(await get('fit').innerText(),'1×')
      assert.equal(await count(),n)
    }

    // Verify that a close-up samples the original but keeps the crop. Record
    // dimensions only on this test frame. The confirmed JPEG stays bounded.
    const watchSource = () => get('frame').evaluate(frame=>{
      const ctx = frame.querySelector('canvas').getContext('2d')
      const drawImage = ctx.drawImage.bind(ctx)
      ctx.drawImage = (image,...args) => {
        window.sampleSize = [image.naturalWidth,image.naturalHeight]
        drawImage(image,...args)
      }
    })
    await page.setViewportSize({width:390,height:844})
    for (const [w,h] of [[3200,800],[800,3200]]) {
      await page.evaluate(args=>fixture(...args),[w,h,null])
      await watchSource()
      await tap('sections')
      assert.deepEqual(await page.evaluate(()=>sampleSize),[w,h])
      await tap('crop')
      await tap('apply')
      await get('crop-dialog').waitFor({state:'detached'})
      if (await get('input').isVisible()) await get('input').fill('0')
      await tap('sections')
      assert.deepEqual(await page.evaluate(()=>sampleSize),[w,h])
      const first = await page.evaluate(()=>bounds())
      assert.ok(first.slice(0,2).every(v=>Math.abs(v-26)<=3))
      for (let i=1;i<4;i++) await tap('next')
      assert.ok((await page.evaluate(()=>bounds())).slice(2).every(v=>Math.abs(v-229)<=3))
      await tap('confirm')
      await page.evaluate(()=>openReview(confirmed))
      await watchSource()
      await tap('sections')
      assert.deepEqual(await page.evaluate(()=>sampleSize),w>h ? [2048,512] : [512,2048])
      assert.ok((await page.evaluate(()=>bounds())).every((v,i)=>Math.abs(v-first[i])<=6))
    }
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/data:image|marks|section/)
    assert.deepEqual(errors,[])
    console.log(engine.name(),'passed section coverage, touch edits, manual zero, discarded edits, crop recovery and dense cards.')
  } finally { await browser.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1})

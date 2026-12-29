// Optional offline UI check. Run node build.mjs, fetch the two corpora as
// described in crops/AUDIT.md, then run node tools/field-proof.cjs with Playwright.
// Photos are genuine. The pairing, dates, leaf observations and cost are fictional.
// The scan totals check the versions listed in docs/accuracy.csv. Other browser
// versions may decode the same JPEG differently. FIELD_APP selects an alternate build.
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const pw = require('playwright')
const splits = require('../crops/audit-splits.json')
process.chdir(resolve(__dirname,'..'))
const site = pathToFileURL(resolve(process.env.FIELD_APP || 'dist/offline/Scoutleaf.html')).href
const read = path => readFileSync(path,'utf8')
const independent = JSON.parse(read('.check/independent/manifest.json'))
const [header,...audit] = read('docs/accuracy.csv').trim().split(/\r?\n/)
assert.ok(header.startsWith('engine,mode,source,group,split,photo,labels,automatic,marks,'))

function fixture(engine,id) {
  // Only the first nine machine-generated columns are needed. Later text may contain commas.
  const rows = audit.map(line=>line.split(',',9)).filter(r=>r[0]===engine && r[1]==='original' && r[5]===String(id))
  assert.equal(rows.length,1,'Missing or duplicate audit row for '+id)
  const [,,source,group,split,,labels,auto,marks] = rows[0]
  assert.ok(auto==='True' ? /^\d+$/.test(marks) : auto==='False' && marks==='')
  const expected = marks==='' ? null : Number(marks)
  if (source==='independent') {
    const item = independent.find(photo=>photo.id===id)
    assert.equal(item.split,'test')
    assert.equal(split,item.split)
    assert.equal(item.points.length,Number(labels))
    return {id,file:item.file,labels:Number(labels),expected}
  }
  assert.equal(source,'primary')
  assert.equal(group,'fresh')
  assert.ok(splits[split].includes(id) && !splits.train.includes(id))
  const xml = read('crops/annotations/'+id+'.xml')
  const number = (s,key) => Number(s.match(new RegExp('<'+key+'>(\\d+)</'+key+'>'))[1])
  const width = number(xml,'width'), height = number(xml,'height')
  const boxes = [...xml.matchAll(/<object>([\s\S]*?)<\/object>/g)]
    .filter(([,s])=>s.includes('<name>WF</name>'))
    .map(([,s])=>[number(s,'xmin')/width,number(s,'ymin')/height,number(s,'xmax')/width,number(s,'ymax')/height])
  assert.equal(boxes.length,Number(labels))
  return {id,file:'crops/images/'+id+'.jpg',labels:boxes.length,boxes,expected}
}

// Compare the visible preview circles with the WF boxes, one circle per box.
// The page gets only a JPEG through the picker, followed by ordinary touch edits.
async function corrections(preview,card) {
  const points = await preview.locator('svg g').evaluateAll(groups=>groups.map(g=>{
    const {e,f} = g.transform.baseVal.getItem(0).matrix
    return [e/g.ownerSVGElement.viewBox.baseVal.width,f/g.ownerSVGElement.viewBox.baseVal.height]
  }))
  const remaining = card.boxes.slice(), edits = []
  for (const [x,y] of points) {
    const i = remaining.findIndex(([l,t,r,b])=>x>=l && x<=r && y>=t && y<=b)
    if (i<0) edits.push({x,y,delta:-1})
    else remaining.splice(i,1)
  }
  for (const [l,t,r,b] of remaining) edits.push({x:(l+r)/2,y:(t+b)/2,delta:1})
  return edits
}

async function run(engine) {
  const browser = await pw[engine].launch({executablePath:process.env[engine.toUpperCase()+'_PATH'] || undefined})
  const errors = []
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
      offline:true,serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,timezoneId:'UTC'})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
    const at = s=>page.locator(s), tap = s=>at(s).tap(), fill = (s,v)=>at(s).fill(v)
    const content = s=>at(s).innerText()
    const view = async name=>{
      await at('body[data-page="'+name+'"]').waitFor()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow')
    }
    await page.clock.setFixedTime(new Date('2026-09-17T12:00:00Z'))
    await page.goto(site)
    console.log(engine,browser.version(),'390 × 844, offline')

    async function choose(card,earlier) {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'),tap(earlier?'#oldPhoto':'[data-go=pick]')])
      assert.equal(await picker.element().getAttribute('capture'),null)
      await picker.setFiles(card.file)
      await at('.lens-frame').waitFor()
      await view('lens')
      const manual = await at('.lens-input').isVisible()
      const observed = manual ? null : Number(await content('.lens-number'))
      console.log(card.id,observed ?? 'manual','vs',card.labels,'labels')
      assert.equal(observed,card.expected,engine+' '+card.id+' disagrees with docs/accuracy.csv')
      if (manual) {
        assert.equal(await at('.lens-input').inputValue(),'')
        assert.ok(await at('.lens-confirm').isDisabled())
        assert.match(await content('.lens-warning'),/overlapping|reliable/i)
      }
    }
    async function confirm() {
      await tap('.lens-confirm')
      await view('details')
    }
    // The two missed insects on 1258 are close enough that a tap on the
    // second used to remove the first even at full zoom. Pan with a pointer
    // between zoom steps, then send separate touches at the two label centers.
    async function focusPair(frame,edits) {
      assert.equal(edits.length,2)
      assert.ok(edits.every(e=>e.delta===1))
      const midX = (edits[0].x+edits[1].x)/2, midY = (edits[0].y+edits[1].y)/2
      const box = await frame.boundingBox()
      const {width,height} = await frame.evaluate(el=>({width:el.clientWidth,height:el.clientHeight}))
      let cx=.5, cy=.5, zoom=1
      while (zoom<8) {
        await tap('.lens-in')
        const next = parseFloat(await content('.lens-fit'))
        assert.ok(next>zoom)
        zoom=next
        const center = v=>Math.min(1-.5/zoom,Math.max(.5/zoom,v))
        const dx = Math.round((cx-center(midX))*width*zoom)
        const dy = Math.round((cy-center(midY))*height*zoom)
        const x = Math.round(box.x+(width-dx)/2), y = Math.round(box.y+(height-dy)/2)
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(x+dx,y+dy,{steps:6})
        await page.mouse.up()
        cx=center(cx-dx/(width*zoom))
        cy=center(cy-dy/(height*zoom))
      }
      return (x,y)=>({x:width*(.5+(x-cx)*zoom),y:height*(.5+(y-cy)*zoom)})
    }
    async function checkCard(id,earlier=false) {
      const card = fixture(engine,id)
      await choose(card,earlier)
      await confirm()
      const preview = at(earlier?'#inspectEarlier':'.miniPrint')
      const circles = preview.locator('svg g')
      assert.equal(await circles.count(),card.expected)
      const edits = await corrections(preview,card)
      if (edits.length) {
        await tap(earlier?'#inspectEarlier':'#adjustMarks')
        const frame = at('.lens-frame')
        await frame.waitFor()
        const {width,height} = await frame.boundingBox()
        const project = id===1258 ? await focusPair(frame,edits) : (x,y)=>({x:x*width,y:y*height})
        let total = card.expected
        for (const {x,y,delta} of edits) {
          const touch = ()=>frame.tap({position:project(x,y)})
          await touch()
          assert.equal(Number(await content('.lens-number')),total+delta)
          if (total===card.expected) {
            await tap('.lens-undo')
            assert.equal(Number(await content('.lens-number')),total)
            await touch()
          }
          total+=delta
        }
        assert.equal(Number(await content('.lens-number')),card.labels)
        await confirm()
      }
      assert.equal(await circles.count(),card.labels)
      assert.deepEqual(await corrections(preview,card),[],id+' still has unmatched marks or labels')
      console.log(id,edits.length,'touch edits, checked',card.labels)
    }
    async function checkResult() {
      await view('result')
      assert.equal(await at('.report').getAttribute('data-status'),'support')
      assert.match(await content('.metric'),/50% fewer per day/)
      assert.match(await content('.finding'),/can’t prove/)
      assert.deepEqual(await at('.compareRow p').allTextContents(),['36 adults over 7 days','18 adults over 7 days'])
      assert.deepEqual(await at('.compareRow .hand').allTextContents(),['5.14 / day','2.57 / day'])
    }
    await checkCard(1207)
    await fill('#station','Simulation / A')
    await tap('[data-days="7"]')
    await tap('#hasSpray')
    await fill('#sprayed','2026-09-09')
    await fill('#cost','84')
    await tap('label:has(input[value=fewer])')
    await tap('#hasBefore')
    await fill('#oldFrom','2026-09-01')
    await fill('#oldTo','2026-09-08')
    await checkCard(1209,true)
    assert.equal(await at('#oldCount').inputValue(),'36')
    await tap('#submitEntry')
    await checkResult()
    assert.equal(await at('.photoPiece svg g').count(),18)
    await tap('#estimate summary')
    await fill('#margin','4')
    assert.match(await content('#covered'),/21 saleable plants/)
    console.log('Simulated seven-day periods, 36 → 18 adults, 50% fewer per day, C$84 at C$4 per plant needs 21 plants')
    await tap('.reportFoot [data-go=journal]')
    await page.reload()
    await view('journal')
    assert.equal(await at('.entry').count(),2)
    await at('.entry').first().tap()
    await checkResult()
    assert.equal(await at('.photoPiece').count(),0)
    assert.equal(await at('#margin').inputValue(),'')

    async function saveSingle(name,count) {
      await fill('#station',name)
      await tap('[data-days="7"]')
      await tap('#submitEntry')
      await view('result')
      assert.equal(await at('.report').getAttribute('data-status'),'baseline')
      assert.equal((await content('.metric')).trim(),count+' whiteflies')
    }
    await tap('#mast [data-go=home]')
    await checkCard(1025)
    await saveSingle('Simulation / blank',0)
    await tap('#mast [data-go=home]')
    await checkCard(1135)
    await saveSingle('Simulation / misses',31)
    await tap('#mast [data-go=home]')
    await checkCard(1258)
    await saveSingle('Simulation / nearby pair',29)

    await tap('#mast [data-go=home]')
    const dense = fixture(engine,'pst_DSC0039')
    await choose(dense)
    if (dense.expected!==null) assert.match(await content('.lens-warning'),/dense/i)
    await tap('.lens-sections')
    assert.match(await content('.lens-position'),/^1 of /)
    await tap('.lens-next')
    assert.match(await content('.lens-position'),/^2 of /)
    await tap('.lens-overview')
    if (dense.expected!==null) await tap('.lens-toggle')
    assert.ok(await at('.lens-confirm').isDisabled())
    await fill('.lens-input',String(dense.labels))
    await confirm()
    await saveSingle('Simulation / dense',dense.labels)
    await tap('.reportFoot [data-go=journal]')
    await tap('[data-go=backup]')
    const [download] = await Promise.all([page.waitForEvent('download'),tap('#downloadBackup')])
    const chunks = []
    for await (const part of await download.createReadStream()) chunks.push(part)
    await download.delete()
    const text = Buffer.concat(chunks).toString()
    assert.doesNotMatch(text,/data:image|marks|photo|exif/i)
    const {cards} = JSON.parse(text)
    assert.equal(cards.length,6)
    assert.ok(cards.every(c=>c.confirmed))
    const counts = cards.sort((a,b)=>a.count-b.count).map(c=>[c.count,c.source])
    assert.deepEqual(counts,[[0,'camera'],[18,'camera'],[29,'camera'],[31,'camera'],[36,'camera'],[3686,'manual']])
    assert.deepEqual(cards.find(c=>c.count===18).spray,{date:'2026-09-09',cost:84,name:''})
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state])),/data:image|marks|photo|exif/i)
    assert.deepEqual(errors,[])
    console.log(engine,'passed touch edits, simulated comparison, reopen, dense fallback and six-card backup')
  } finally {
    await browser.close()
  }
}

;(async()=>{
  for (const engine of ['chromium','webkit']) await run(engine)
})().catch(e=>{ console.error(e); process.exitCode=1 })

// Optional offline check. Run from source with Playwright and the extracted
// practice cards, or after fetching the public originals and building the report.
const assert = require('node:assert/strict')
const {existsSync, readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const engine = process.env.BROWSER || 'chromium'
const kit = resolve(process.env.KIT_ROOT || '..')
const report = process.env.AUDIT_HTML || [
  process.env.KIT_ROOT && resolve(kit,'Scoutleaf-accuracy.html'),
  'out/Scoutleaf-accuracy.html',resolve(kit,'Scoutleaf-accuracy.html')
].find(path=>path && existsSync(path))
const cards = [resolve(kit,'Practice cards'),resolve('crops/images')]
  .find(dir=>[1207,1025].every(id=>existsSync(resolve(dir,id+'.jpg'))))
assert.ok(report && cards,'Provide the built report and practice cards, or set KIT_ROOT to an extracted kit.')

// Use just the numeric fields preceding the free-text warnings in the audit CSV.
const records = readFileSync(resolve(__dirname,'../docs/accuracy.csv'),'utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>line.split(',',11))
function card(id) {
  const matches = records.filter(row=>row[0]===engine && row[1]==='original' &&
    row[2]==='primary' && row[3]==='fresh' && row[5]===String(id))
  assert.equal(matches.length,1)
  const [,,,,,,reference,automatic,marks,signed,absolute] = matches[0]
  assert.equal(automatic,'True')
  return {id,reference,marks,signed,absolute}
}

async function run() {
  const browser = await require('playwright')[engine].launch({
    executablePath:process.env.BROWSER_PATH || process.env[engine.toUpperCase()+'_PATH']
  })
  try {
    const page = await browser.newPage({offline:true,acceptDownloads:true,hasTouch:true,
      isMobile:true,viewport:{width:375,height:812}})
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror',e=>errors.push(e.stack))
    page.context().on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
    const at = s=>page.locator(s), tap = s=>at(s).tap(), text = s=>at(s).innerText()
    const rows = at('#myRows tr'), reference = at('#reference')
    const verifyPrivacy = async()=>{
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/\.jpg|data:image|blob:/i)
      assert.deepEqual(errors,[])
    }
    const open = async()=>{
      if (!await reference.isVisible()) await tap('#tryOwn')
      await reference.waitFor()
    }
    const empty = async()=>{
      assert.equal(await rows.count(),0)
      assert.equal(await reference.inputValue(),'')
      assert.ok(await at('#saveOwn').isDisabled() || await at('#saveOwn').isHidden())
    }
    await page.goto(pathToFileURL(resolve(report)).href)
    await page.evaluate(()=>document.fonts.ready)
    await open()
    await empty()
    for (const bad of ['','-1','1.5','1000001']) {
      await reference.fill(bad)
      assert.ok(await at('#chooseOwn').isDisabled(),'A valid hand count must come before choosing a photo')
      if (bad) assert.match(await text('#myResult'),/whole number/)
      assert.equal(await rows.count(),0)
    }
    await reference.fill('1000000')
    assert.ok(await at('#chooseOwn').isEnabled())
    async function scan({id,reference:hand,marks,signed}) {
      const before = await rows.count()
      await reference.fill(hand)
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'),tap('#chooseOwn')])
      await chooser.setFiles(resolve(cards,id+'.jpg'))
      await rows.nth(before).waitFor()
      assert.equal(await rows.count(),before+1)
      assert.deepEqual(await rows.first().locator('td').allTextContents(),
        [String(before+1),hand,marks,Number(signed)>0?'+'+signed:signed])
      const result = await text('#myResult')
      assert.ok(result.includes(marks+' suggested, '+hand+' by hand'))
      assert.match(result,Number(signed)===0?/totals match/:Number(signed)>0?/above your count/:/below your count/)
      assert.equal(await reference.inputValue(),'')
      assert.ok(await at('#chooseOwn').isDisabled())
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('input[type=file]')].every(f=>!f.files.length)))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await verifyPrivacy()
    }
    const positive = card(1207), blank = card(1025)
    await scan(positive)
    await scan(blank)
    const exact = [positive,blank].filter(c=>c.absolute==='0').length
    const average = (Number(positive.absolute)+Number(blank.absolute))/2
    const summary = await text('#mySummary')
    assert.ok(summary.includes(exact+' of 2 automatic counts were exact'))
    assert.ok(summary.includes('Average absolute error '+average+'.'))
    await tap('#tryOwn')
    assert.ok(await reference.isHidden())
    await open()
    assert.equal(await rows.count(),2)
    assert.equal(await text('#mySummary'),summary)
    const [download] = await Promise.all([page.waitForEvent('download'),tap('#saveOwn')])
    assert.match(download.suggestedFilename(),/\.csv$/i)
    const chunks = []
    for await (const chunk of await download.createReadStream()) chunks.push(chunk)
    await download.delete()
    const csv = Buffer.concat(chunks).toString().replace(/^\uFEFF/,'').trim()
    assert.doesNotMatch(csv,/1207|1025|\.jpe?g|filename|data:image|base64|exif|blob:|file:\/\//i)
    assert.deepEqual(csv.split(/\r?\n/),[
      'photo,hand_count,automatic_count,signed_error,absolute_error',
      ...[positive,blank].map((c,i)=>[i+1,c.reference,c.marks,c.signed,c.absolute].join(','))
    ])
    await tap('#clearOwn')
    await empty()
    await verifyPrivacy()
    // With a deliberately higher reference, the same image must get the same
    // raw count. The error changes sign and the trial numbering starts over.
    await scan({...positive,reference:'20',signed:String(Number(positive.marks)-20)})
    await page.reload()
    await open()
    await empty()
    await verifyPrivacy()
    console.log(engine,'passed offline personal counts, validation, anonymous CSV, clearing and reload')
  } finally {
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})

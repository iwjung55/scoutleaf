// Two real tabs in one disposable, offline browser profile.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const engine = require('playwright')[process.env.BROWSER || 'chromium']
const file = pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href + '#journal'

async function manual(page, station, count) {
  await page.click('main [data-go=manual]')
  await page.fill('#station', station)
  await page.fill('#count', String(count))
  await page.click('[data-days="7"]')
}

async function refused(page, reason) {
  await page.waitForSelector('#sheet[open], .report')
  assert.equal(await page.isVisible('.report'), false, 'A refused write must not show a saved report')
  assert.match(await page.innerText('#sheet'), reason)
  await page.click('#sheet .iconBtn')
  assert.equal(await page.inputValue('#station'), 'South')
  assert.equal(await page.inputValue('#count'), '12')
}

async function run() {
  const browser = await engine.launch({ executablePath: process.env.BROWSER_PATH })
  try {
    const context = await browser.newContext({
      offline: true, serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce'
    })
    context.setDefaultTimeout(12000)
    const errors = []
    context.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
    context.on('page', page => page.on('pageerror', e => errors.push(e.message + ' ' + e.stack)))
    const a = await context.newPage(), b = await context.newPage()
    await Promise.all([a.goto(file), b.goto(file)])
    await manual(a, 'North', 7)
    await manual(b, 'South', 12)

    // Change the form or leave it in the same turn as submitting. A queued
    // lock behind the request lets us check the outcome without a timer.
    const interrupted = async leave => a.evaluate(async leave => {
      document.querySelector('#submitEntry').click()
      if (leave) document.querySelector('#editBack').click()
      else {
        const count = document.querySelector('#count')
        count.value = '8'
        count.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await navigator.locks.request(JournalStore.key, () => {})
      return localStorage.getItem(JournalStore.key)
    }, leave)
    assert.equal(await interrupted(false), null)
    assert.equal(await a.inputValue('#count'), '8')
    assert.equal(await interrupted(true), null)
    await manual(a, 'North', 7)

    // A held lock makes the collision deterministic without relying on timing.
    await a.evaluate(() => new Promise((held, reject) => {
      const request = navigator.locks.request(JournalStore.key, () => new Promise(release => {
        window.releaseLock = () => { release(); return request }
        held()
      }))
      request.catch(reject)
    }))
    await b.click('#submitEntry')
    await refused(b, /another tab is saving/i)
    assert.equal(await b.evaluate(() => localStorage.getItem(JournalStore.key)), null)
    await a.evaluate(() => window.releaseLock())
    await a.evaluate(() => {
      const submit = document.querySelector('#submitEntry')
      submit.click()
      submit.click()
    })
    await a.waitForSelector('.report')
    assert.equal(await a.isVisible('#sheet'), false)
    await b.waitForFunction(() => localStorage.getItem(JournalStore.key) !== null)
    await b.click('#submitEntry')
    await refused(b, /reload/i)
    await b.click('#editBack')
    await b.reload()
    assert.equal(await b.locator('.entry').count(), 1)
    assert.match(await b.innerText('.entry'), /North[\s\S]*7 whiteflies/)

    // A stale tab must not silently export the obsolete count.
    await a.click('main [data-go=edit]')
    await a.fill('#count', '23')
    await a.click('#submitEntry')
    await a.waitForSelector('.report')
    await b.waitForFunction(() => JSON.parse(localStorage.getItem(JournalStore.key))[0].count === 23)
    let downloads = 0
    b.on('download', () => downloads++)
    await b.click('main [data-go=export]')
    await b.waitForSelector('#sheet[open]')
    assert.match(await b.innerText('#sheet'), /reload/i)
    await b.reload()
    const ready = b.waitForEvent('download')
    await b.click('main [data-go=export]')
    const download = await ready
    const parts = []
    for await (const chunk of await download.createReadStream()) parts.push(chunk)
    await download.delete()
    assert.equal(downloads, 1)
    const csv = Buffer.concat(parts).toString().trim().split(/\r?\n/)
    assert.equal(csv.length, 2)
    assert.match(csv[1], /^North,[^,]+,[^,]+,23,/)
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'passed conflicting cross-tab saves, draft retention and stale CSV protection.')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })

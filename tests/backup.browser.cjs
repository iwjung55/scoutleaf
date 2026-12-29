const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const engine = require('playwright')[process.env.BROWSER || 'chromium']
const file = pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href + '#journal'
const cards = [{
  id: 'test-1', station: '<b>West</b>', from: '2024-04-01', to: '2024-04-08',
  count: 0, confirmed: true, source: 'camera', note: '<img src=x>\n"Sample"',
  leaf: 'same', spray: { name: 'Sample <A>', date: '2024-04-01', cost: 17.25 }
}]
const stations = ['<b>West</b>', 'East']
const journalKey = 'scoutleaf.whitefly.v1'
const stationKey = 'scoutleaf.stations.v1'

async function run() {
  const browser = await engine.launch({ executablePath: process.env.BROWSER_PATH })
  const errors = []
  const device = async width => {
    const page = await browser.newPage({
      offline: true, acceptDownloads: true, hasTouch: true, isMobile: true,
      reducedMotion: 'reduce', viewport: { width, height: 700 }
    })
    page.setDefaultTimeout(9000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
    await page.goto(file)
    return page
  }
  const set = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, value])
  const read = page => page.evaluate(([a, b]) =>
    [a, b].map(key => JSON.parse(localStorage.getItem(key))), [journalKey, stationKey])
  try {
    const from = await device(390)
    await set(from, journalKey, cards)
    await set(from, stationKey, stations)
    await from.reload()
    await from.click('[data-go=backup]')
    const pending = from.waitForEvent('download')
    await from.click('#downloadBackup')
    const download = await pending
    assert.match(download.suggestedFilename(), /Scoutleaf-backup-.*\.json$/)
    const parts = []
    for await (const chunk of await download.createReadStream()) parts.push(chunk)
    const bytes = Buffer.concat(parts)
    await download.delete()
    assert.doesNotMatch(bytes.toString(), /data:image|marks|photo|exif/)
    await from.close()

    const to = await device(320)
    const show = () => to.click('[data-go=backup]')
    const choose = async (buffer = bytes) => {
      const pending = to.waitForEvent('filechooser')
      await to.click('#chooseBackup')
      await (await pending).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
    }
    const fits = async () => assert.ok(await to.locator('#sheet').evaluate(d => d.scrollWidth <= d.clientWidth))
    assert.deepEqual(await read(to), [null, null])
    await show()
    await fits()
    assert.equal(await to.locator('#downloadBackup').count(), 0)
    await choose(Buffer.from('{}'))
    await to.waitForSelector('#sheet .fieldError:not(:empty)')
    assert.equal(await to.locator('[data-go=restore]').count(), 0)
    await choose()
    await to.waitForSelector('#backupList')
    await fits()
    assert.match(await to.innerText('#backupList'), /C\$17\.25/)
    assert.match(await to.innerText('#backupList'), /<img src=x>/)
    assert.equal(await to.locator('#backupList img,#backupList b').count(), 0)
    await to.keyboard.press('Escape')
    await to.waitForSelector('#sheet', { state: 'hidden' })
    assert.deepEqual(await read(to), [null, null])

    await show()
    await choose()
    await to.waitForSelector('#backupList')
    await set(to, stationKey, ['Existing'])
    await to.click('[data-go=restore]')
    await to.waitForSelector('#sheet .fieldError:not(:empty)')
    assert.match(await to.innerText('#sheet'), /changed/)
    assert.deepEqual(await read(to), [null, ['Existing']])
    await to.reload()
    await show()
    await choose()
    // A quota failure after writing the list must undo only this restore.
    await to.evaluate(key => {
      const real = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === key) {
          Storage.prototype.setItem = real
          throw new DOMException('Full', 'QuotaExceededError')
        }
        return real.call(this, k, v)
      }
    }, journalKey)
    await to.click('[data-go=restore]')
    await to.waitForSelector('#sheet .fieldError:not(:empty)')
    assert.deepEqual(await read(to), [null, ['Existing']])
    await to.click('[data-go=restore]')
    await to.waitForSelector('.entry')
    await to.reload()
    assert.deepEqual(await read(to), [cards, ['Existing', ...stations]])
    await show()
    await choose()
    await to.waitForSelector('[data-go=retry]')
    assert.equal(await to.locator('[data-go=restore]').count(), 0)
    await to.click('#sheet [data-go=close].btn')
    await to.click('main [data-go=home]')
    await to.click('#firstTurn [data-go=sample]')
    await to.click('.lens-confirm')
    await to.click('#journalLink')
    await to.waitForSelector('.journal')
    assert.equal(await to.locator('main [data-go=backup]').count(), 0)
    assert.deepEqual(await read(to), [cards, ['Existing', ...stations]])
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'passed offline backup, device transfer, cancellation, stale preview and demo isolation.')
  } finally {
    await browser.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })

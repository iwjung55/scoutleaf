// Run after building dist/offline/Scoutleaf.html. Requires Playwright on NODE_PATH.
// Set BROWSER_PATH for a local browser executable, or use Playwright's Chromium.
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const file = pathToFileURL(path.resolve(__dirname, '../dist/offline/Scoutleaf.html')).href
const header = 'station,from,to,count,leaf,note'
const cards = [
  header,
  'North 1,2026-01-01,2026-01-08,42,none,Baseline',
  'North 1,2026-01-09,2026-01-16,21,none,"=1+1, <b>keep as text</b>"',
  'South,2026-01-05,2026-01-12,0,same,Checked',
  'West,2025-12-21,2025-12-28,4,none,Old'
].join('\r\n')
const sprays = [
  'station,date,name,cost',
  ' NORTH   1 ,2026-01-08,"Test, A",42.25',
  'East,2026-01-05,Unmatched,0'
].join('\r\n')

async function check(browser, width) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', acceptDownloads: true,
    viewport: { width, height: 870 }, timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push('External request ' + req.url())
  })
  const at = selector => page.locator(selector)
  const click = selector => at(selector).click()
  const text = selector => at(selector).innerText()
  const count = selector => at(selector).count()
  const preview = async (csv, kind = 'cards') => {
    await click('main [data-go=import]')
    if (kind === 'sprays') await click('#sheet label:has([value=sprays])')
    const chooser = page.waitForEvent('filechooser')
    await click('#chooseCsv')
    await (await chooser).setFiles({ name: kind + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await at('#sheet .previewLog').waitFor()
    return text('#sheet')
  }
  const confirm = async () => {
    await click('#sheet [data-go=commit]')
    await at('#sheet').waitFor({ state: 'hidden' })
    await at('#entries').waitFor()
  }
  const exported = async () => {
    const pending = page.waitForEvent('download')
    await click('main [data-go=export]')
    const download = await pending
    const parts = []
    for await (const part of await download.createReadStream()) parts.push(part)
    const csv = Buffer.concat(parts).toString('utf8')
    await download.delete()
    return csv
  }
  const stations = async () => {
    await click('main .journalTools [data-go=round]')
    await at('.roundSummary').waitFor()
  }
  const roster = async value => {
    await click('[data-round=roster]')
    await at('#locations').fill(value)
    await click('#rosterForm button[type=submit]')
    await at('#sheet').waitFor({ state: 'hidden' })
  }

  try {
    await page.clock.setFixedTime(new Date('2026-01-16T20:00:00Z'))
    await page.goto(file)
    await click('#journalLink')
    await at('.journal .empty').waitFor()
    assert.equal(await at('#volatile').isVisible(), false)
    assert.match(await preview(cards), /4 new card/)
    assert.equal(await count('.entry'), 0)
    await confirm()
    assert.equal(await count('.entry'), 4)
    assert.match(await preview(cards), /4 skipped/)
    assert.equal(await count('#sheet [data-go=commit]'), 0)
    await click('#sheet .actions [data-go=close]')
    const match = await preview(sprays, 'sprays')
    assert.match(match, /1 skipped/)
    assert.match(match, /Test, A/)
    assert.match(match, /42\.25/)
    await confirm()
    assert.equal(await count('.entry'), 4)
    await click('#needs')
    assert.equal(await count('.entry'), 1)
    assert.match(await text('.entry'), /North 1/)
    await click('#allCards')
    await at('#filter').fill('SoUTh')
    assert.equal(await count('.entry'), 1)
    assert.match(await text('.entry'), /0 whiteflies/)
    await at('#filter').fill('')
    await stations()
    await roster('North 1\nSouth\nWest\nEast\n south ')
    assert.match(await text('.roundSummary'), /2 of 4/)
    assert.match(await text('.roundSummary'), /1 spray record/)
    assert.match(await text('.roundReport tr:has-text("South")'), /0 per day/)
    assert.match(await text('.roundReport tr:has-text("East")'), /No card saved/)
    assert.match(await text('.roundReport tr:has-text("West")'), /No recent card/)
    await click('[data-span="30"]')
    assert.match(await text('.roundSummary'), /3 of 4/)
    assert.match(await text('.roundReport tr:has-text("West")'), /4 in 7 days/)
    await click('[data-span="7"]')
    await click('.roundReport td button:has-text("Test, A")')
    assert.equal(await at('.report').getAttribute('data-status'), 'uncertain')
    assert.match(await text('.metric'), /50% fewer/)
    assert.equal(await text('blockquote'), '=1+1, <b>keep as text</b>')
    assert.equal(await count('blockquote b'), 0)
    await click('#estimate summary')
    await at('#margin').fill('5')
    assert.match(await text('#covered'), /9 saleable plants/)
    await click('.leafLine [data-go=plants]')
    await click('#sheet [data-leaf=fewer]')
    await at('#sheet').waitFor({ state: 'hidden' })
    assert.equal(await at('.report').getAttribute('data-status'), 'support')
    await click('#journalLink')
    const csv = await exported()
    assert.ok(csv.includes('North 1,2026-01-09,2026-01-16,21,fewer,"\'=1+1, <b>keep as text</b>",2026-01-08,"Test, A",42.25'))
    assert.doesNotMatch(csv, /data:image|Unmatched|photo|marks|margin/)
    const bad = await preview([header,
      'Possible,2026-01-09,2026-01-16,3,none,No partial import',
      'Broken,2026-01-09,2026-01-16,-1,none,Negative'].join('\n'))
    assert.match(bad, /Line 3/)
    assert.equal(await count('#sheet [data-go=commit]'), 0)
    await click('#sheet .actions [data-go=close]')
    assert.equal(await exported(), csv)

    await page.reload()
    await at('.entry').first().waitFor()
    assert.equal(await exported(), csv)
    await stations()
    assert.match(await text('.roundSummary'), /2 of 4/)
    assert.doesNotMatch(await text('.roundSummary'), /without a leaf/)
    assert.match(await text('.roundReport tr:has-text("North 1")'), /Fewer/)
    await click('[data-round=back]')
    await click('main [data-go=home]')
    await click('#nextTurn button')
    await at('.report .demoNote').waitFor({ timeout: 20000 })
    await click('.leafLine [data-go=plants]')
    await click('#sheet [data-leaf=more]')
    await click('#journalLink')
    assert.equal(await count('.entry'), 2)
    assert.equal(await count('main [data-go=import]'), 0)
    await stations()
    await roster('Demo only')
    assert.match(await text('.roundReport'), /Demo only/)
    await click('#practice [data-go=exit]')
    await click('#journalLink')
    assert.equal(await exported(), csv)
    await stations()
    assert.match(await text('.roundSummary'), /2 of 4/)
    assert.doesNotMatch(await text('.roundReport'), /Demo only/)
    await click('[data-round=back]')

    await click('.entry:has-text("Test, A"), .entry:has-text("Both checks improved")')
    await click('main [data-go=delete]')
    await click('#sheet .actions [data-go=close]')
    assert.equal(await count('.report'), 1)
    await click('main [data-go=delete]')
    await click('#accept')
    await at('#entries').waitFor()
    assert.equal(await count('.entry'), 3)
    await page.reload()
    await at('.entry').first().waitFor()
    assert.equal(await count('.entry'), 3)
    assert.doesNotMatch(await exported(), /Test, A|2026-01-16,21/)
    // Only paint the first notebook pages for a large file. Search must
    // find a station that has not yet rendered and still allow a follow-up.
    const extra = Array.from({length:65},(_,i)=>'Warm '+String(i+1).padStart(2,'0')+',2025-04-01,2025-04-08,1,none,')
    assert.match(await preview([header,...extra].join('\n')),/65 new card/)
    await confirm()
    assert.equal(await count('.entry'),30)
    await click('#showMore')
    assert.equal(await count('.entry'),60)
    await at('#filter').fill('Warm 65')
    assert.equal(await count('.entry'),1)
    assert.equal(await at('#showMore').isHidden(),true)
    await click('.entry')
    const nextPhoto=page.waitForEvent('filechooser')
    await click('[data-go=nextCard]')
    await (await nextPhoto).setFiles('assets/card.jpg')
    await click('.lens-confirm')
    assert.equal(await at('#station').inputValue(),'Warm 65')
    await click('#last')
    assert.equal(await at('#from').inputValue(),'2025-04-08')
    assert.deepEqual(errors, [])
    console.log('Offline record flow passed at ' + width + ' px')
  } catch (error) {
    console.error({ width, page: page.url(), errors, body: (await text('body')).slice(-1300) })
    throw error
  } finally {
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH })
  try {
    for (const width of [1280, 390]) await check(browser, width)
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })

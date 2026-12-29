import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import '../src/ledger.js'
import '../src/reconcile.js'
import '../src/evidence.js'
import '../src/round.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const cards = read('docs/examples/example-cards.csv')
const sprays = read('docs/examples/example-sprays.csv')
const stations = read('docs/examples/example-stations.txt').trim().split(/\r?\n/)
const collected = '2026-09-16'

// Keep the fixture independent of the computer's current date and real browser data.
function practice() {
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [2026, 8, 16, 12])) }
  }
  const sandbox = { Date: Clock }
  runInNewContext(read('src/journal-store.js'), sandbox)
  const storage = {
    value: null,
    getItem() { return this.value },
    setItem(key, value) { this.value = value }
  }
  const journal = sandbox.JournalStore.open(storage)
  for (const [kind, file, expected] of [['cards', cards, 3], ['sprays', sprays, 1]]) {
    const preview = Reconcile.preview(file, kind, journal.rows, collected)
    assert.deepEqual(preview.errors, [])
    assert.deepEqual(preview.skipped, [])
    assert.equal(preview.changes.length, expected)
    const additions = preview.changes.map(({ record }, i) => ({
      ...record, id: record.id || 'practice-' + i, source: 'import', confirmed: true
    }))
    assert.equal(journal.commit(additions), true)
  }
  return sandbox.JournalStore.open(storage).rows
}

test('the two example imports attach a single spray to the later B4 card', () => {
  const records = practice()
  assert.equal(records.length, 3)
  assert.equal(records.filter(card => card.spray).length, 1)
  const card = records.find(record => record.spray)
  assert.equal(card.station, 'House 3 / B4')
  assert.equal(card.spray.date, '2026-09-08')
  assert.equal(card.spray.cost, 84)
  assert.equal(card.from, '2026-09-09')
  assert.equal(card.to, collected)
  assert.equal(card.count, 19)
  assert.equal(card.leaf, 'fewer')
  const result = Evidence.review(card, records)
  assert.equal(result.previous.from, '2026-08-31')
  assert.equal(result.previous.to, '2026-09-07')
  assert.equal(result.previous.count, 38)
  assert.equal(result.previousRate, 38 / 7)
  assert.equal(result.rate, 19 / 7)
  assert.equal(result.change, -50)
  assert.equal(result.status, 'support')
  const exported = Ledger.parse(Ledger.csv(records), { cents: true })
  assert.deepEqual(exported.errors, [])
  assert.equal(exported.records.length, 3)
  assert.equal(exported.records.find(row => row.spray).spray.cost, 84)
})

test('example stations distinguish a confirmed zero from a missing card and an older collection', () => {
  const records = practice()
  const review = Round.rows(records, stations, collected, 7)
  assert.equal(review.length, 3)
  assert.ok(review.every(row => row.expected))
  assert.equal(review.filter(row => row.recent).length, 2)
  const zero = review.find(row => row.station === 'House 3 / B5')
  assert.equal(zero.count, 0)
  assert.equal(zero.rate, 0)
  assert.equal(zero.latest.confirmed, true)
  const gap = review.find(row => row.station === 'House 3 / C2')
  assert.equal(gap.latest, null)
  assert.equal(gap.count, null)
  assert.equal(gap.rate, null)
  const older = Round.rows(records, stations, '2026-12-27', 30)
  assert.ok(older.every(row => !row.recent))
  assert.equal(older.find(row => row.station === zero.station).latest.count, 0)
  assert.equal(older.find(row => row.station === gap.station).latest, null)
})

test('sprays need the card file first and repeating either import cannot add duplicates', () => {
  const early = Reconcile.preview(sprays, 'sprays', [], collected)
  assert.equal(early.changes.length, 0)
  assert.equal(early.skipped.length, 1)
  const records = practice()
  assert.equal(Reconcile.preview(cards, 'cards', records, collected).changes.length, 0)
  assert.equal(Reconcile.preview(sprays, 'sprays', records, collected).changes.length, 0)
})

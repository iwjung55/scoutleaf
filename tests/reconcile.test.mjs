import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/ledger.js'
import '../src/reconcile.js'

const { preview } = globalThis.Reconcile
const today = '2026-03-30'
const first = Object.freeze({
  id: 'a', station: 'North House', from: '2026-03-01', to: '2026-03-07',
  count: 40, leaf: 'none', note: '', spray: null, confirmed: true
})
const last = Object.freeze({
  ...first, id: 'b', from: '2026-03-10', to: '2026-03-20',
  count: 30, leaf: 'fewer', photo: 'data:image/jpeg;base64,AA==', marks: [[1, 2]]
})
const history = Object.freeze([last, first])
const spray = { date: '2026-03-08', name: 'Sample', cost: 1.13 }
const sprayRow = 'North House,2026-03-08,Sample,1.13'
const cards = (rows, records = []) => preview(Ledger.csv(rows), 'cards', records, today)
const sprays = (rows, records = history) =>
  preview(['station,date,name,cost', ...rows].join('\n'), 'sprays', records, today)

test('new cards are confirmed without IDs, with existing and in-file duplicates skipped', () => {
  const result = cards([first, { ...last, spray }, { ...last, station: ' north   HOUSE ', spray }], [first])
  assert.deepEqual(result.errors, [])
  assert.equal(result.skipped.length, 2)
  assert.equal(result.changes.length, 1)
  assert.ok(result.changes[0].reason)
  assert.deepEqual(result.changes[0].record, {
    station: last.station, from: last.from, to: last.to, count: 30,
    leaf: 'fewer', note: '', spray, confirmed: true
  })
})

test('conflicting and overlapping rows block the entire batch regardless of order', () => {
  for (const conflict of [
    { ...first, count: 32 }, { ...first, note: 'different' }, { ...first, leaf: 'more' },
    { ...first, spray: { ...spray, date: first.to } }, { ...first, from: '2026-03-05' }
  ]) {
    for (const result of [cards([last, conflict], [first]), cards([conflict, first]), cards([first, conflict])]) {
      assert.ok(result.errors.length)
      assert.deepEqual(result.changes, [])
    }
  }
  assert.equal(cards([first, { ...last, from: first.to }, { ...first, station: 'South' }]).changes.length, 3)
})

test('bad dates, text, counts, costs and malformed files produce no partial imports', () => {
  for (const invalid of [
    { to: '2026-04-01' }, { note: 'x'.repeat(2001) }, { station: 'x'.repeat(81) },
    { count: 1000001 }, { spray: { ...spray, date: '2026-03-21' } },
    { spray: { ...spray, name: 'x'.repeat(101) } }, { spray: { ...spray, cost: 100000001 } },
    { spray: { ...spray, cost: 1.001 } }
  ]) {
    const result = cards([first, { ...last, ...invalid }])
    assert.ok(result.errors.length, JSON.stringify(invalid))
    assert.deepEqual(result.changes, [])
  }
  assert.equal(cards([{ ...last, note: 'x'.repeat(2000), station: 'x'.repeat(80), count: 1000000,
    spray: { ...spray, name: 'x'.repeat(100), cost: 100000000 } }]).changes.length, 1)
  const broken = preview(Ledger.csv([first]) + 'broken,row', 'cards', [], today)
  assert.ok(broken.errors.length)
  assert.deepEqual(broken.changes, [])
  assert.ok(cards(Array(1001).fill(first)).errors.length)
})

test('spray matching accepts either boundary and preserves all local data', () => {
  for (const date of [first.to, spray.date, last.from]) {
    const result = sprays(['  North  HOUSE ,' + date + ',Sample,1.13'])
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.skipped, [])
    assert.ok(result.changes[0].reason)
    assert.deepEqual(result.changes[0].record, { ...last, spray: { ...spray, date } })
  }
  assert.equal(last.spray, null)
  assert.equal(history[0], last)
})

test('unmatched sprays, overlapping histories and unconfirmed counts are explained skips', () => {
  for (const records of [
    [], [first], [last], [first, { ...last, station: 'South' }], [first, { ...last, confirmed: false }],
    [first, last, { ...first, id: 'c' }], [first, last, { ...last, id: 'c' }],
    [first, last, { ...first, id: 'c', to: '2026-03-09' }]
  ]) {
    const result = sprays([sprayRow], records)
    assert.deepEqual(result.changes, [])
    assert.deepEqual(result.errors, [])
    assert.equal(result.skipped.length, 1)
  }
  const result = sprays(['North House,2026-03-04,,', 'North House,2026-03-15,,'])
  assert.equal(result.skipped.length, 2)
  assert.deepEqual(result.changes, [])
})

test('two distinct sprays in one gap are both skipped, identical CSV rows count once', () => {
  for (const other of ['North House,2026-03-09,Sample,1.13', 'North House,2026-03-08,Other,1.13',
    'North House,2026-03-08,Sample,0']) {
    for (const rows of [[other, sprayRow], [sprayRow, other]]) {
      const result = sprays(rows)
      assert.deepEqual(result.changes, [])
      assert.equal(result.skipped.length, 2)
      assert.ok(result.skipped.every(message => /multiple/i.test(message)))
    }
  }
  const repeated = sprays([sprayRow, sprayRow])
  assert.equal(repeated.skipped.length, 1)
  assert.equal(repeated.changes.length, 1)
})

test('existing sprays stay untouched while other intervals can match', () => {
  const third = { ...last, from: last.to, to: '2026-03-25', id: 'c' }
  for (const existing of [spray, { ...spray, cost: null }]) {
    const result = sprays([sprayRow, 'North House,2026-03-20,,'], [third, { ...last, spray: existing }, first])
    assert.equal(result.skipped.length, 1)
    assert.equal(result.changes.length, 1)
    assert.deepEqual(result.changes[0].record, { ...third, spray: { date: last.to, name: '', cost: null } })
  }
})

test('invalid spray logs never update even if other rows could match', () => {
  for (const invalid of ['South,2026-04-01,,', 'South,2026-03-08,,1.005', 'South,2026-03-08,,100000001']) {
    const result = sprays([sprayRow, invalid])
    assert.ok(result.errors.length)
    assert.deepEqual(result.changes, [])
  }
})

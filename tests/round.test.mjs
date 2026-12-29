import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/evidence.js'
import '../src/round.js'

const { rows } = globalThis.Round
const asOf = '2026-09-16'
const card = (id, station, changes = {}) => ({
  id, station, from: '2026-09-09', to: asOf, count: 13, leaf: 'none',
  note: '', confirmed: true, spray: null, source: 'manual', ...changes
})
const spray = date => ({ date, name: 'Soap', cost: 12.5 })
const key = station => station.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
function at(summary, station) {
  const matches = summary.filter(row => key(row.station) === key(station))
  assert.equal(matches.length, 1, station)
  assert.equal(typeof matches[0].next, 'string')
  return matches[0]
}

test('without a roster the round includes only stations collected by the selected date', () => {
  assert.deepEqual(rows([], [], asOf, 7), [])
  const north = card('a', 'North')
  const later = card('b', 'North', { from: asOf, to: '2026-09-23', spray: spray('2026-09-17') })
  const future = card('c', 'South', { from: '2026-09-17', to: '2026-09-24' })
  const result = rows([later, north, future], [], asOf, 7)
  assert.equal(result.length, 1)
  const row = at(result, 'North')
  assert.equal(row.expected, false)
  assert.equal(row.latest.id, north.id)
  assert.equal(row.recent, true)
  assert.equal(row.count, 13)
  assert.equal(row.rate, 13 / 7)
  assert.equal(row.sprayRecord, null)
  assert.equal(row.missingLeaf, false)
})

test('a roster alone shows expected stations without inventing counts or plant checks', () => {
  const result = rows([], ['East', 'West'], asOf, 14)
  assert.equal(result.length, 2)
  for (const station of ['East', 'West']) {
    const row = at(result, station)
    assert.equal(row.expected, true)
    assert.equal(row.latest, null)
    assert.equal(row.recent, false)
    assert.equal(row.count, null)
    assert.equal(row.rate, null)
    assert.equal(row.sprayRecord, null)
    assert.equal(row.missingLeaf, false)
  }
})

test('roster and records share a station across differences in case and spacing', () => {
  const old = card('a', ' North  1 ', { from: '2026-09-02', to: '2026-09-09' })
  const latest = card('b', 'NORTH 1', { count: 0, spray: spray(old.to), leaf: 'fewer' })
  const other = card('c', 'Bench 3')
  const result = rows([latest, other, old], ['north 1', ' NORTH   1', 'South 2'], asOf, 7)
  assert.equal(result.length, 3)
  const row = at(result, 'North 1')
  assert.equal(row.expected, true)
  assert.equal(row.latest.id, latest.id)
  assert.equal(row.count, 0)
  assert.equal(row.rate, 0)
  assert.equal(row.sprayRecord.id, latest.id)
  assert.equal(row.missingLeaf, false)
  assert.equal(at(result, 'South 2').latest, null)
  assert.equal(at(result, 'Bench 3').expected, false)
})

for (const [span, end, start, stale, hung] of [
  [7, asOf, '2026-09-10', '2026-09-09', '2026-09-02'],
  [14, '2026-01-07', '2025-12-25', '2025-12-24', '2025-12-17'],
  [30, '2024-03-29', '2024-02-29', '2024-02-28', '2024-02-21']
]) {
  test(span + ' calendar days include the first and last dates and exclude the preceding date', () => {
    const records = [
      card('a', 'First', { from: hung, to: start }),
      card('b', 'Last', { from: start, to: end, spray: spray(end) }),
      card('c', 'Old', { from: hung, to: stale, spray: spray(hung) })
    ]
    const result = rows(records, [], end, span)
    assert.equal(at(result, 'First').recent, true)
    assert.equal(at(result, 'First').count, 13)
    assert.equal(at(result, 'Last').recent, true)
    assert.equal(at(result, 'Last').sprayRecord.id, 'b')
    const old = at(result, 'Old')
    assert.equal(old.latest.id, 'c')
    assert.equal(old.recent, false)
    assert.equal(old.count, null)
    assert.equal(old.rate, null)
    assert.equal(old.sprayRecord.id, 'c')
    assert.equal(old.missingLeaf, true)
  })
}

test('the latest spray follows spray dates even when later cards describe earlier treatments', () => {
  const treated = card('a', 'North', {
    from: '2026-09-02', to: '2026-09-09', spray: spray('2026-09-02')
  })
  const earlierSpray = card('b', 'North', {
    to: '2026-09-12', spray: spray('2026-09-01'), leaf: 'fewer'
  })
  const latest = card('c', 'North', { from: '2026-09-12', leaf: 'same' })
  for (const records of [[treated, earlierSpray, latest], [latest, earlierSpray, treated]]) {
    const row = at(rows(records, [], asOf, 7), 'North')
    assert.equal(row.latest.id, latest.id)
    assert.equal(row.sprayRecord.id, treated.id)
    assert.equal(row.missingLeaf, true)
  }
})

test('only a spray with an absent or unchecked plant observation needs a leaf entry', () => {
  const absent = card('a', 'Absent', { spray: spray('2026-09-09') })
  delete absent.leaf
  const records = [
    absent,
    card('b', 'None', { spray: spray('2026-09-09') }),
    card('c', 'Unsure', { spray: spray('2026-09-09'), leaf: 'unsure' }),
    card('d', 'No spray')
  ]
  const result = rows(records, [], asOf, 7)
  assert.equal(at(result, 'Absent').missingLeaf, true)
  assert.equal(at(result, 'None').missingLeaf, true)
  assert.equal(at(result, 'Unsure').missingLeaf, false)
  assert.equal(at(result, 'Unsure').sprayRecord.leaf, 'unsure')
  assert.equal(at(result, 'No spray').missingLeaf, false)
})

test('unconfirmed estimates never supply a count or rate and tiny confirmed rates keep precision', () => {
  const records = [
    card('a', 'Estimate', { confirmed: false }),
    card('b', 'Confirmed', { from: '2025-09-16', count: 1 })
  ]
  const result = rows(records, [], asOf, 7)
  assert.equal(at(result, 'Estimate').count, null)
  assert.equal(at(result, 'Estimate').rate, null)
  assert.equal(at(result, 'Confirmed').rate, 1 / 365)
})

test('building a round leaves the journal, nested sprays and roster unchanged', () => {
  const records = Object.freeze([
    Object.freeze(card('a', 'West', { spray: Object.freeze(spray('2026-09-09')) })),
    Object.freeze(card('b', 'East', { from: '2026-09-01', to: '2026-09-08' }))
  ])
  const roster = Object.freeze(['West', 'East'])
  const before = structuredClone({ records, roster })
  rows(records, roster, asOf, 7)
  assert.deepEqual({ records, roster }, before)
})

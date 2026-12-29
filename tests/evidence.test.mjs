import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/evidence.js'

const { review } = globalThis.Evidence
const first = Object.freeze({
  id: 'a', station: 'North 1', from: '2026-03-05', to: '2026-03-09',
  count: 16, leaf: 'none', note: '', spray: null
})
const last = Object.freeze({
  ...first, id: 'b', from: '2026-03-11', to: '2026-03-21',
  count: 20, leaf: 'fewer', spray: { date: '2026-03-10', name: '', cost: null }
})
const check = (changes = {}, before = {}) => review({ ...last, ...changes }, [{ ...first, ...before }])

test('uses elapsed days and rates, even when the count increases', () => {
  const result = review(last, [first, last])
  assert.equal(result.previous, first)
  assert.equal(result.days, 10)
  assert.equal(result.previousDays, 4)
  assert.equal(result.previousRate, 4)
  assert.equal(result.rate, 2)
  assert.equal(result.change, -50)
  assert.equal(result.trend, 'down')
  assert.equal(result.status, 'support')
  assert.match(result.detail, /can’t prove/)
  assert.ok(result.title && result.next)
})

test('station comparison ignores case, extra whitespace, self, and future visits', () => {
  const older = { ...first, id: 'old', from: '2026-02-01', to: first.from }
  const future = { ...last, id: 'new', from: last.to, to: '2026-03-22' }
  const station = { ...first, station: '  NORTH  \t1 ' }
  const history = Object.freeze([future, station, { ...last }, older, { ...first, id: 'c', station: 'North 2' }])
  assert.equal(review(last, history).previous, station)
  assert.equal(review(last, [...history].reverse()).previous, station)
  assert.equal(review(first, [future]).status, 'baseline')
})

test('a spray cannot supply a missing comparison', () => {
  const result = check({}, { station: 'Other' })
  assert.equal(result.status, 'missing')
  assert.equal(result.previous, null)
  assert.equal(result.previousRate, null)
  assert.equal(result.previousDays, null)
  assert.equal(result.change, null)
  assert.equal(result.trend, 'unknown')
  assert.equal(result.rate, 2)
  assert.equal(check({ station: '  ' }).status, 'missing')
  assert.equal(check({ spray: null }).status, 'trend')
  assert.equal(check({ spray: null }, { spray: last.spray }).status, 'trend')
})

test('timing must put the spray between the two cards, with changeover order explicit', () => {
  for (const date of [first.to, last.from]) {
    const result = check({ spray: { date } })
    assert.equal(result.status, 'support')
    assert.match(result.detail, /assumes/)
  }
  assert.equal(check({ from: first.to, spray: { date: first.to } }).status, 'support')
  assert.doesNotMatch(check().detail, /assumes/)
  for (const date of ['2026-03-08', '2026-03-12', '2026-03-31', '', '2026-02-29']) {
    const result = check({ spray: { date } })
    assert.equal(result.status, 'timing')
    assert.equal(result.change, -50) // Card rates remain comparable.
  }
})

test('overlapping cards never supply evidence, even if an older pair fits', () => {
  for (const [from, to] of [
    ['2026-03-07', '2026-03-10'], [first.from, first.to],
    ['2026-03-10', '2026-03-12'], ['2026-03-20', '2026-03-22']
  ]) {
    const conflicting = { ...first, id: 'other', from, to }
    const result = review(last, [conflicting, first])
    assert.equal(result.status, 'timing')
    assert.equal(result.change, null)
    assert.equal(result.trend, 'unknown')
    assert.match(result.title, /overlap/i)
  }
})

test('no percentage is reported against a zero baseline', () => {
  const rise = check({ leaf: 'more' }, { count: 0 })
  assert.equal(rise.trend, 'up')
  assert.equal(rise.status, 'concern')
  assert.equal(rise.change, null)
  const zeros = check({ count: 0 }, { count: 0 })
  assert.equal(zeros.trend, 'flat')
  assert.equal(zeros.change, null)
  assert.equal(check({ count: 0 }).change, -100)
})

test('plant observations determine whether catch trends agree', () => {
  for (const [count, trend, fewer, same, more] of [
    [20, 'down', 'support', 'mixed', 'mixed'],
    [40, 'flat', 'mixed', 'concern', 'concern'],
    [80, 'up', 'mixed', 'concern', 'concern']
  ]) {
    for (const [leaf, status] of Object.entries({ fewer, same, more, unsure: 'uncertain', none: 'uncertain' })) {
      const result = check({ count, leaf })
      assert.equal(result.trend, trend)
      assert.equal(result.status, status)
    }
  }
})

test('invalid counts, invalid dates, and unconfirmed estimates fail closed for either card', () => {
  for (const invalid of [
    { count: -1 }, { count: null }, { count: 1.2 }, { count: '5' }, { confirmed: false },
    { from: '2026-02-29' }, { to: 'invalid' }, { from: last.to }
  ]) {
    for (const result of [check(invalid), check({}, invalid)]) {
      assert.equal(result.change, null)
      assert.equal(result.trend, 'unknown')
      assert.ok(['timing', 'uncertain'].includes(result.status))
    }
  }
  assert.equal(check({ confirmed: false }).rate, null)
  assert.equal(check({ from: last.to }).days, 0)
  assert.equal(check({ from: '2024-02-28', to: '2024-03-01' }).days, 2)
})

test('tiny changes and fractional daily rates are compared before rounding', () => {
  const result = check({ count: 1 }, { count: 3 })
  assert.equal(result.change, -2600 / 30)
  const tie = check({ count: 5 }, { count: 2 })
  assert.equal(tie.trend, 'flat')
  assert.equal(tie.change, 0)
  assert.equal(check({ count: 99999 }, { count: 40000 }).trend, 'down')
})
test('a first card that spans a spray cannot be repaired with an earlier card',()=>{
  const current={...last,spray:{date:'2026-03-18'}}
  const withoutHistory=review(current,[])
  assert.equal(withoutHistory.status,'timing')
  assert.match(withoutHistory.detail,/already hanging/)
  assert.equal(check(current).status,'timing')
  assert.equal(review({...last,spray:{date:last.from}},[]).status,'missing')
})
test('two empty cards cannot register a failed decline',()=>{
 const withLeaves=leaf=>check({count:0,leaf},{count:0})
 assert.equal(withLeaves('same').status,'zero')
 assert.equal(withLeaves('fewer').status,'zero')
 assert.equal(withLeaves('more').status,'mixed')
 assert.equal(withLeaves('none').status,'uncertain')
 assert.match(withLeaves('same').title,/zero/)
})

test('indexed journal matches individual reviews even for overlapping and unordered histories', () => {
  const third = { ...last, id:'third', station:'NORTH  1', from:last.to, to:'2026-03-28', spray:null }
  const another = { ...first, id:'another', station:'Other' }
  const lists = [
    [third, first, another, last],
    [third, another, last, { ...first, to:'2026-03-15' }],
    [third, last, { ...first, to:'bad' }, another]
  ]
  for (const rows of lists) {
    const input = Object.freeze(rows.slice())
    const {results,stations} = Evidence.reviews(input)
    assert.equal(stations, 2)
    for (const r of rows) assert.deepEqual(results.get(r), review(r,rows))
  }
})

test('multi-year journal looks back exactly one card, including real zero counts', () => {
  const day = n => new Date(Date.UTC(2010,0,n+1)).toISOString().slice(0,10)
  const rows = Array.from({length:4000},(_,i)=>({...first,id:String(i),count:i%4,from:day(i),to:day(i+1)}))
  const {results} = Evidence.reviews(rows)
  assert.equal(results.size, rows.length)
  assert.equal(results.get(rows[0]).status,'baseline')
  assert.equal(results.get(rows[3401]).change,null)
  assert.equal(results.get(rows[3400]).change,-100)
  assert.equal(results.get(rows[3999]).previous,rows[3998])
})

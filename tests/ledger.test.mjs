import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/ledger.js'

const { csv, parse, sprays } = globalThis.Ledger
const minimal = 'station,from,to,count'
const valid = 'North,2024-02-28,2024-02-29,0'
const card = {
  station: 'North', from: '2024-02-28', to: '2024-02-29', count: 0,
  leaf: 'none', note: '', spray: null
}

test('CSV retains observations and omits app state and photo data', () => {
  const record = {
    ...card, station: 'A, 綠', leaf: 'unsure', note: 'A "quote"\r\nand a second line',
    spray: { date: '2024-02-27', name: 'Test "A", B', cost: 0 }
  }
  const text = csv([{ ...record, id: 'PRIVATE', marks: [[1, 2]], confirmed: true, photo: 'PRIVATE' }, card])
  assert.equal(text.split('\r\n')[0], minimal + ',leaf,note,spray_date,spray_name,spray_cost')
  assert.doesNotMatch(text, /PRIVATE/)
  assert.deepEqual(parse(text), { records: [record, card], errors: [] })
})

test('formula-like text is escaped on export and recovers on import', () => {
  for (const value of ['=1+1', ' +1', '-1', '@example', '\t=3', '\r=1', '＝4', "'=literal"]) {
    const record = { ...card, note: value }
    const output = csv([record])
    assert.ok(output.includes("'" + value), value)
    assert.equal(parse(output).records[0].note, value)
  }
  const record = { ...card, station: '=4', spray: { date: card.from, name: '+2', cost: 3.5 } }
  const text = csv([record])
  assert.match(text, /'=4/)
  assert.match(text, /'\+2/)
  assert.deepEqual(parse(text).records, [record])
})

test('handles BOM, blank lines, reordered columns, missing optional fields and CR line endings', () => {
  assert.deepEqual(parse('\uFEFF\r count, TO ,Station,from\r0,2024-02-29, North ,2024-02-28\r\r'),
    { records: [card], errors: [] })
  assert.deepEqual(parse(minimal + '\n' + valid), { records: [card], errors: [] })
})

test('reports source lines for invalid observations and preserves good rows', () => {
  const input = [
    minimal + ',leaf,note', valid + ',same,"line 1\nline 2"', valid + ',more,ok',
    'A,2023-02-29,2023-03-03,1,,', 'B,2024-02-08,2024-02-08,1,,',
    'C,2024-02-09,2024-02-08,1,,', valid + ',lots,', valid + ',none',
    ',2024-02-28,2024-02-29,0,,', 'D,2024-02-28,2024-02-29,,,'
  ].join('\n')
  const { records, errors } = parse(input)
  assert.deepEqual(records.map(r => r.leaf), ['same', 'more'])
  assert.equal(errors.length, 7)
  errors.forEach((message, i) => assert.ok(message.includes(String(i + 5)), message))
  for (const count of ['-1', '3.5', '1e2', '0x1', '9007199254740992']) {
    assert.equal(parse(minimal + '\n' + valid.slice(0, -1) + count).errors.length, 1)
  }
})

test('rejects incomplete headers, duplicate columns, empty files and malformed quotes', () => {
  for (const input of ['', minimal, 'count,station\n1,A', minimal + ',COUNT\n' + valid + ',2',
    minimal + '\n"open,2024-02-28,2024-02-29,0',
    minimal + '\n"A"oops,2024-02-28,2024-02-29,0',
    minimal + '\nNo"rth,2024-02-28,2024-02-29,0']) {
    const result = parse(input)
    assert.deepEqual(result.records, [])
    assert.ok(result.errors.length > 0, input)
  }
})

test('a spray needs only a date on an observation and a station and date in a separate log', () => {
  const spray = { date: '2024-02-26', name: '', cost: null }
  assert.deepEqual(parse(minimal + ',spray_date\n' + valid + ',' + spray.date),
    { records: [{ ...card, spray }], errors: [] })
  assert.deepEqual(sprays('station,date\nNorth,2024-02-26'),
    { sprays: [{ station: 'North', ...spray }], errors: [] })
  assert.equal(parse(minimal + ',spray_name\n' + valid + ',Example').errors.length, 1)
  assert.equal(parse(minimal + ',spray_cost\n' + valid + ',0').errors.length, 1)
})

test('separate spray log distinguishes free from missing cost and validates dates and costs', () => {
  const { sprays: result, errors } = sprays([
    'station,date,name,cost', 'North,2024-02-26,"A, B",0', 'East,2024-02-28,,3.50',
    'West,2024-03-01,,', 'West,2024-02-30,,', 'East,2024-02-28,,NaN',
    'West,2024-03-01,,-1', ',2024-02-28,Test,0'
  ].join('\n'))
  assert.deepEqual(result.map(s => [s.name, s.cost]), [['A, B', 0], ['', 3.5], ['', null]])
  assert.equal(errors.length, 4)
})

test('quotes embedded spreadsheet separators and accepts small positive costs after export', () => {
  const record = { ...card, note: 'West;=3', spray: { date: card.from, name: '', cost: 0.0000001 } }
  const text = csv([record])
  assert.ok(text.includes('"West;=3"'))
  assert.deepEqual(parse(text), { records: [record], errors: [] })
})

test('unknown columns fail the whole import and identify the unsupported names', () => {
  const records = parse(minimal + ',spraydate,confirmed\n' + valid + ',2024-02-28,false')
  assert.deepEqual(records.records, [])
  assert.match(records.errors.join(' '), /spraydate.*confirmed/)
  assert.match(records.errors.join(' '), /spray_date/)
  const log = sprays('station,date,price\nA,2024-02-28,18')
  assert.deepEqual(log.sprays, [])
  assert.match(log.errors[0], /price/)
  assert.match(log.errors[0], /cost/)
})

test('rejects invisible labels and controls in station and spray name without restricting notes', () => {
  for (const value of ['\u200b', '\u3164', 'A\u0000B', 'A\tB', 'A\nB', '\rNorth', 'A\u202eB', 'A\u2028B']) {
    assert.equal(parse(minimal + '\n"' + value + '",2024-01-01,2024-01-02,1').errors.length, 1)
    assert.equal(sprays('station,date,name\nN,2024-01-01,"' + value + '"').errors.length, 1)
  }
  const sample = { ...card, station: '3번 밭', note: 'A\nB', spray: { date: card.from, name: '測試', cost: 5 } }
  assert.deepEqual(parse(csv([sample])), { records: [sample], errors: [] })
})

test('rejects numeric underflow and unsafe cost amounts', () => {
  for (const amount of ['1e-999', '0.0001e-999', '9007199254740993', '1e100', '1e999']) {
    const { errors, sprays: rows } = sprays('station,date,cost\nN,2024-01-01,' + amount)
    assert.equal(errors.length, 1, amount)
    assert.equal(rows.length, 0)
  }
  assert.equal(sprays('station,date,cost\nN,2024-01-01,0e-999').sprays[0].cost, 0)
})

test('optional cents mode requires a simple amount with up to two decimal places', () => {
  const options = { cents: true }
  const cardText = minimal + ',spray_date,spray_cost\n' + valid + ',2024-02-28,'
  const logText = 'station,date,cost\nN,2024-01-01,'
  for (const amount of ['1e2', '1E-2', '3.001', '.567', '1.', '90071992547409.92', '90071992547409.90']) {
    assert.equal(parse(cardText + amount, options).errors.length, 1, amount)
    assert.equal(sprays(logText + amount, options).errors.length, 1, amount)
  }
  for (const amount of ['', '0', '0.00', '.29', '1.2', '04.50', '100']) {
    const expected = amount ? Number(amount) : null
    assert.equal(parse(cardText + amount, options).records[0].spray.cost, expected)
    assert.equal(sprays(logText + amount, options).sprays[0].cost, expected)
  }
})

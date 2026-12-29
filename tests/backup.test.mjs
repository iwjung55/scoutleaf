import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/journal-store.js'
import '../src/backup.js'

const { serialize, snapshot, preview, apply } = JournalBackup
const key = 'scoutleaf.stations.v1'
const first = {
  id: 'a', station: 'House 1', from: '2024-02-01', to: '2024-02-08',
  count: 0, leaf: 'none', confirmed: true, source: 'camera', note: '[[[[[{A, B}]\\ \n"Sample"', spray: null
}
const last = {
  ...first, id: 'b', from: first.to, to: '2024-02-15', count: 9, source: 'manual',
  leaf: 'more', spray: { date: first.to, name: 'Test', cost: 0 }
}
const stations = ['House 1', 'No cards yet']
const backup = serialize([first, last], stations)

function device(rows, list) {
  const data = new Map()
  if (rows) data.set(JournalStore.key, JSON.stringify(rows))
  if (list) data.set(key, JSON.stringify(list))
  const storage = {
    data, writes: 0,
    getItem(k) { return data.get(k) ?? null },
    setItem(k, value) {
      if (k === this.blocked) throw Error('Quota')
      this.writes++
      data.set(k, value)
    },
    removeItem(k) { data.delete(k) }
  }
  const store = JournalStore.open(storage)
  const state = () => snapshot(store, storage, key)
  const plan = (text = backup) => preview(text, state(), last.to)
  const commit = p => apply(p, store, storage)
  return { storage, store, state, plan, commit }
}

test('round trip preserves spray, source, multiline notes, zero, expected stations and no photo metadata', () => {
  const extra = { marks: [1, 2], photo: 'data:image/jpeg;base64,PRIVATE' }
  const input = serialize([{ ...first, ...extra }, { ...last, spray: { ...last.spray, ...extra } }], stations)
  assert.equal(input, backup)
  const { state, plan, commit, storage } = device()
  const p = plan(input)
  assert.equal(storage.writes, 0)
  assert.deepEqual(p.rows, [first, last])
  assert.deepEqual(p.stations, stations)
  commit(p)
  assert.equal(storage.writes, 2)
  assert.equal(serialize(state().rows, state().stations), backup)
  const again = plan()
  assert.equal(again.skipped, 4)
  commit(again)
  assert.equal(storage.writes, 2)
})

test('restoring a trap list alone preserves local spelling, other entries and station order', () => {
  const { plan, commit, state, storage } = device([first], ['Other', 'HOUSE  1'])
  const p = plan(serialize([], ['Ｈouse 1', 'New']))
  assert.deepEqual(p.stations, ['New'])
  commit(p)
  assert.equal(storage.writes, 1)
  assert.deepEqual(state().stations, ['Other', 'HOUSE  1', 'New'])
  assert.deepEqual(state().rows, [first])
})

test('equivalent CSV imports are skipped while overlapping dates or a changed ID block the whole restore', () => {
  const csv = { ...first, id: 'csv-entry', source: 'import', station: 'House   1' }
  const { plan, commit, state } = device([csv])
  const p = plan()
  assert.deepEqual(p.rows, [last])
  commit(p)
  for (const change of [
    { count: 1 }, { from: '2024-02-04' }, { leaf: 'fewer' }, { note: 'Edited' },
    { spray: last.spray }, { id: last.id, station: 'Other' }
  ]) {
    assert.throws(() => plan(serialize([{ ...first, ...change }], ['Extra'])), /overlaps|conflicts/)
  }
  assert.deepEqual(state().rows, [csv, last])
  assert.deepEqual(state().stations, stations)
})

test('malformed, unsupported, oversized and inconsistent backups never write either key', () => {
  const { plan, storage } = device()
  const doc = JSON.parse(backup)
  for (const text of ['[]', '{}', 'null', 'broken', '['.repeat(400000), ' '.repeat(16000001), 'あ'.repeat(5400000)]) {
    assert.throws(() => plan(text))
  }
  for (const change of [
    { version: 2 }, { format: 'other' }, { photo: 'x' }, { cards: {} }, { cards: [first, first] },
    { cards: Array(30001).fill(null) }, { cards: [first, { ...first, id: 'different' }] },
    { stations: {} }, { stations: [false] }, { stations: ['Invisible\u200d'] }, { stations: ['\u3164'] },
    { stations: ['x'.repeat(81)] }, { stations: ['House 1', 'HOUSE   1'] }
  ]) assert.throws(() => plan(JSON.stringify({ ...doc, ...change })))
  for (const change of [
    { id: '' }, { id: 'x'.repeat(129) }, { confirmed: false }, { confirmed: undefined }, { photo: 'private' },
    { from: '2024-02-31' }, { count: -1 }, { count: '0' }, { to: '2024-02-16' }, { note: null },
    { leaf: 'ok' }, { station: ' ' }, { source: 'demo' }, { spray: { ...last.spray, cost: 3.333 } },
    { spray: { ...last.spray, date: '2024-02-16' } }, { spray: { ...last.spray, marks: [] } }
  ]) assert.throws(() => plan(JSON.stringify({ ...doc, cards: [first, { ...last, ...change }] })))
  assert.equal(storage.writes, 0)
})

test('station cap, unreadable lists, guest mode and stale tabs never replace stored data', () => {
  const full = device([], Array.from({ length: 1000 }, (_, i) => 'Other ' + i))
  assert.throws(() => full.plan(), /1,000/)
  assert.throws(() => snapshot(JournalStore.open(null), null, key), /browser/)
  for (const k of [JournalStore.key, key]) {
    const { plan, commit, storage } = device()
    const p = plan()
    storage.data.set(k, 'bad')
    assert.throws(() => plan(), /Reload|locations/)
    storage.data.set(k, k === key ? '["Updated"]' : JSON.stringify([first]))
    assert.throws(() => commit(p), /changed/)
    assert.equal(storage.writes, 0)
  }
})

test('storage failures restore the original bytes or absent key and allow a retry', () => {
  for (const blocked of [JournalStore.key, key]) {
    for (const list of [undefined, ['Another station']]) {
      const { storage, store, plan, commit } = device([first], list)
      const old = new Map(storage.data)
      const p = plan()
      storage.blocked = blocked
      assert.throws(() => commit(p), /save/)
      assert.deepEqual(storage.data, old)
      assert.deepEqual(store.rows, [first])
      storage.blocked = null
      commit(p)
      assert.deepEqual(store.rows, [first, last])
    }
  }
})

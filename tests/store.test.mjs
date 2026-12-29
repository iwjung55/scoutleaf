import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import '../src/journal-store.js'
import '../src/ledger.js'
import '../src/reconcile.js'

const { open, key, invalid, station } = globalThis.JournalStore
const source = readFileSync(new URL('../src/journal-store.js', import.meta.url), 'utf8')
const first = Object.freeze({
  id: 'a', station: 'House 3', from: '2021-02-01', to: '2021-02-08',
  count: 0, confirmed: true, leaf: 'none', note: '', spray: null, source: 'manual'
})
const last = Object.freeze({
  ...first, id: 'b', from: first.to, to: '2021-02-15', count: 7, leaf: 'more',
  spray: Object.freeze({ date: first.to, name: 'Sample', cost: 1.13 })
})

function storage(initial = null) {
  return {
    data: initial, writes: 0, full: false,
    getItem(name) { assert.equal(name, key); return this.data },
    setItem(name, data) {
      assert.equal(name, key)
      if (this.full) throw new Error('Quota exceeded')
      this.writes++
      this.data = String(data)
    }
  }
}

test('normalizes camera entries, dropping marks, photos and additional metadata everywhere', () => {
  const db = storage()
  const journal = open(db)
  const input = {
    ...last, station: ' House 3 ', spray: { date: first.to, name: ' Sample ', cost: 0, internal: 'PRIVATE' },
    source: 'camera', photo: 'data:image/png;base64,PRIVATE', marks: [[12, 45]], exif: 'PRIVATE'
  }
  const expected = { ...last, source: 'camera', spray: { ...last.spray, cost: 0 } }
  assert.equal(journal.session, false)
  assert.equal(journal.commit([input]), true)
  assert.deepEqual(journal.rows, [expected])
  assert.deepEqual(open(db).rows, [expected])
  assert.doesNotMatch(db.data + Ledger.csv(journal.rows), /photo|marks|PRIVATE|exif|data:image/)
  assert.equal(station('  ＨＯＵＳＥ    3  '), station(first.station))
  assert.equal(input.station, ' House 3 ')
})

test('a saved journal survives strict CSV export and import without losing observations', () => {
  const db = storage()
  const journal = open(db)
  journal.commit([first, {
    ...last, source: 'import', note: '=1+2, "quoted"\r\nSecond line',
    spray: { ...last.spray, name: '+Sample' }
  }])
  const saved = open(db).rows
  const csv = Ledger.csv(saved)
  assert.match(csv, /'=1\+2/)
  assert.match(csv, /'\+Sample/)
  const result = Reconcile.preview(csv, 'cards', [], last.to)
  assert.deepEqual(result.errors, [])
  const restored = open(storage())
  restored.commit(result.changes.map(({ record }, i) => ({ ...record, id: 'new-' + i, source: 'import' })))
  assert.equal(Ledger.csv(restored.rows), csv)
  const duplicates = Reconcile.preview(csv, 'cards', restored.rows, last.to)
  assert.equal(duplicates.skipped.length, 2)
  assert.deepEqual(duplicates.changes, [])
  const conflict = Reconcile.preview(Ledger.csv([{ ...first, count: 1 }]), 'cards', saved, last.to)
  assert.ok(conflict.errors.length)
  assert.deepEqual(conflict.changes, [])
  assert.equal(db.writes, 1)
})

test('independent tabs detect stale edits and removals without clobbering the newer journal', () => {
  const db = storage()
  const original = open(db)
  const stale = open(db)
  original.commit([first])
  assert.throws(() => stale.commit([last]), /reload|changed/i)
  assert.deepEqual(stale.rows, [])
  const reader = open(db)
  original.commit([{ ...first, count: 8 }, last])
  assert.throws(() => reader.commit([], [first.id]), /reload|changed/i)
  assert.deepEqual(reader.rows, [first])
  assert.deepEqual(open(db).rows, [{ ...first, count: 8 }, last])
  assert.equal(db.writes, 2)
})

test('a busy lock, an interrupted request and a change during acquisition cannot overwrite a journal', async () => {
  const db = storage()
  let busy = true, blocked = false, pending
  const context = {
    navigator: { locks: {
      request(name, options, action) {
        assert.equal(name, key)
        assert.equal(options.ifAvailable, true)
        if (blocked) throw Error('Lock unavailable')
        return action(busy ? null : { name })
      }
    } },
    setTimeout(resume) { pending = resume }
  }
  runInNewContext(source, context)
  const journal = context.JournalStore.open(db)
  const save = () => journal.write(() => journal.commit([last]))
  await assert.rejects(save(), /another tab is saving/i)
  busy = false
  blocked = true
  await assert.rejects(save(), /unavailable/)
  assert.equal(db.writes, 0)
  blocked = false
  const saving = save()
  open(db).commit([first])
  pending()
  await assert.rejects(saving, /reload/i)
  assert.equal(journal.rows.length, 0)
  assert.deepEqual(open(db).rows, [first])
  assert.equal(db.writes, 1)
})

test('without Web Locks, writes and exports still reject stale snapshots and storage read failures', async () => {
  const context = { navigator: {} }
  runInNewContext(source, context)
  const db = storage()
  const editor = context.JournalStore.open(db)
  const other = context.JournalStore.open(db)
  assert.equal(await editor.write(() => editor.commit([first])), true)
  editor.assertCurrent()
  assert.throws(() => other.assertCurrent(), /reload/i)
  await assert.rejects(other.write(() => other.commit([last])), /reload/i)
  const read = db.getItem
  db.getItem = () => { throw Error('Blocked') }
  assert.throws(() => editor.assertCurrent(), /storage/i)
  await assert.rejects(editor.write(() => editor.commit([last])), /storage/i)
  db.getItem = read
  assert.equal(db.writes, 1)
  assert.deepEqual(open(db).rows, [first])
  assert.equal(await editor.write(() => editor.commit([last])), true)
  assert.deepEqual(open(db).rows, [first, last])
})

test('full storage leaves old state intact and permits a retry after space is available', () => {
  const db = storage()
  const journal = open(db)
  journal.commit([first])
  db.full = true
  assert.throws(() => journal.commit([last], [first.id]), /storage|save/i)
  assert.deepEqual(journal.rows, [first])
  assert.deepEqual(open(db).rows, [first])
  db.full = false
  journal.commit([last], [first.id])
  assert.deepEqual(open(db).rows, [last])
  journal.commit([], [last.id])
  assert.deepEqual(open(db).rows, [])
})

test('duplicate IDs and invalid changes cannot partially save a batch or delete valid cards', () => {
  const db = storage()
  const journal = open(db)
  journal.commit([first])
  for (const changes of [[last, last], [first], [last, { ...last, id: 'other', count: -1 }]]) {
    assert.throws(() => journal.commit(changes, [first.id]))
    assert.deepEqual(journal.rows, [first])
    assert.equal(db.writes, 1)
  }
})

test('bad dates, counts, labels and costs are rejected before reaching storage', () => {
  const journal = open(storage())
  for (const change of [
    { from: '2021-02-29' }, { to: last.from }, { count: 0.5 }, { count: 1000001 },
    { confirmed: false }, { leaf: 'unknown' }, { station: ' ' }, { station: 'House\n3' },
    { note: 'n'.repeat(2001) }, { spray: { ...last.spray, date: '2021-02-16' } },
    { spray: { ...last.spray, cost: 1.005 } }, { spray: { ...last.spray, cost: Infinity } }
  ]) {
    const row = { ...last, ...change }
    assert.ok(invalid(row))
    assert.throws(() => journal.commit([row]))
  }
  assert.deepEqual(journal.rows, [])
})

test('unavailable or unreadable storage falls back to a guest journal without overwriting data', () => {
  const blocked = storage()
  blocked.getItem = () => { throw new Error('Blocked') }
  for (const db of [null, blocked, storage('{broken'), storage('{}'), storage('[{"count":-1}]')]) {
    const raw = db?.data
    const journal = open(db)
    assert.equal(journal.session, true)
    assert.deepEqual(journal.rows, [])
    assert.equal(journal.commit([first]), false)
    assert.deepEqual(journal.rows, [first])
    assert.equal(db?.data, raw)
    assert.equal(db?.writes ?? 0, 0)
    assert.deepEqual(open(db).rows, [])
  }
})

test('editing an entry or its spray outside commit cannot silently change the journal', () => {
  const db = storage()
  const journal = open(db)
  const input = { ...last, spray: { ...last.spray } }
  journal.commit([input])
  input.count = -1
  input.spray.name = 'Changed after saving'
  const read = journal.rows
  read[0].count = -2
  read[0].spray.cost = -1
  read.push(first)
  assert.deepEqual(journal.rows, [last])
  journal.commit([first])
  assert.deepEqual(open(db).rows, [last, first])
})

test('missing, malformed or duplicate stored IDs cannot hide or delete unrelated records', () => {
  for (const id of [undefined, null, 2, {}, '', ' ', '\u3164']) {
    const row = { ...last, id }
    const journal = open(storage())
    assert.throws(() => journal.commit([row]), /ID/)
    assert.deepEqual(journal.rows, [])
    assert.equal(open(storage(JSON.stringify([row]))).session, true)
  }
  const data = JSON.stringify([first, { ...last, id: first.id }])
  const db = storage(data)
  const guest = open(db)
  assert.equal(guest.session, true)
  assert.equal(guest.commit([], [first.id]), false)
  assert.equal(db.data, data)
})

test('only visible labels, exact cent amounts and confirmed flags can reach CSV export', () => {
  const journal = open(storage())
  for (const change of [
    { station: '\u0301' }, { station: '\u3164' }, { spray: { ...last.spray, name: '\u3164' } },
    { spray: { ...last.spray, cost: 0.00000001 } }, { spray: { ...last.spray, cost: 1.00000001 } },
    { confirmed: null }, { confirmed: 'false' }, { confirmed: 1 }
  ]) {
    assert.throws(() => journal.commit([{ ...last, ...change }]))
  }
  for (const cost of [null, 0, 0.29, 1.13, 99999999.99, 100000000]) {
    journal.commit([{ ...last, spray: { ...last.spray, cost } }])
    const imported = Reconcile.preview(Ledger.csv(journal.rows), 'cards', [], last.to)
    assert.deepEqual(imported.errors, [])
    assert.equal(imported.changes[0].record.spray.cost, cost)
  }
})

test('local date checks apply on save while demo previews and saved history remain readable', async () => {
  // The same UTC instant is Jan 1 in California and Jan 2 in Queensland.
  for (const [offset, localDay, tomorrow] of [
    [480, '2026-01-01', '2026-01-02'], [-600, '2026-01-02', '2026-01-03']
  ]) {
    class Clock extends Date {
      constructor(...args) { super(...(args.length ? args : ['2026-01-02T03:00:00Z'])) }
      getTimezoneOffset() { return offset }
    }
    const context = { Date: Clock }
    runInNewContext(source, context)
    const store = context.JournalStore
    const journal = store.open(storage())
    const card = { ...first, from: '2025-12-28', to: localDay }
    assert.equal(journal.commit([card]), true)
    assert.throws(() => journal.commit([{ ...card, to: tomorrow }]), /future/)
    const demo = { ...first, from: '2026-09-01', to: '2026-09-08' }
    assert.equal(store.invalid(demo), '')
    assert.equal(store.open(storage(JSON.stringify([demo]))).rows[0].to, demo.to)
  }
})

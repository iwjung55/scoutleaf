;(() => {
  'use strict'
  const { station, invalid } = JournalStore
  const maxBytes = 16_000_000
  const limit = 'Choose a Scoutleaf backup up to 16 MB with at most 30,000 cards.'
  const stale = 'The journal or locations changed. Reload this page and check the backup again.'
  const format = 'scoutleaf.journal'
  const cardFields = ['id','station','from','to','count','leaf','note','confirmed','spray','source']
  const sprayFields = ['date','name','cost']
  const exact = (v, fields) => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v, k))
  const pick = (v, fields) => Object.fromEntries(fields.map(k => [k, v[k]]))

  function checkStations(values) {
    if (!Array.isArray(values) || values.length > 1000 || values.some(s =>
      typeof s !== 'string' || !s || s.trim() !== s || s.length > 80 ||
      /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s) || /^[\s\p{M}\p{Default_Ignorable_Code_Point}]+$/u.test(s)) ||
      new Set(values.map(station)).size !== values.length) {
      throw Error('Check the trap list. Use up to 1,000 distinct locations with short, visible names.')
    }
    return values
  }

  function checkCard(r, index, day) {
    if (!exact(r, cardFields) || typeof r.id !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(r.id) ||
        r.confirmed !== true || !['camera','import','manual'].includes(r.source) ||
        typeof r.note !== 'string' || (r.spray !== null &&
        (!exact(r.spray, sprayFields) || typeof r.spray.name !== 'string')) || invalid(r) ||
        r.station.trim() !== r.station || (r.spray && r.spray.name.trim() !== r.spray.name)) {
      throw Error('Check card ' + (index + 1) + '. It has missing or invalid details.')
    }
    if (day && r.to > day) throw Error('Card ' + (index + 1) + ' ends in the future. Check the device date.')
  }

  function serialize(rows, stations) {
    if (rows.length > 30000) throw Error(limit)
    const cards = rows.map((row, i) => {
      // Allow only saved fields, even if a photo review object is passed in.
      const card = pick(row, cardFields)
      if (row.spray) card.spray = pick(row.spray, sprayFields)
      checkCard(card, i)
      return card
    })
    const json = JSON.stringify({ format, version: 1, cards, stations: checkStations(stations) })
    if (new TextEncoder().encode(json).length > maxBytes) throw Error(limit)
    return json
  }

  // Refuse to take an incomplete backup (or overwrite unreadable storage).
  function snapshot(store, storage, key) {
    if (store.session) throw Error('Open Scoutleaf in a browser that can save your journal.')
    const saved = storage.getItem(JournalStore.key), roster = storage.getItem(key)
    const persisted = JournalStore.open({ getItem: () => saved })
    const rows = store.rows
    if (persisted.session || JSON.stringify(persisted.rows) !== JSON.stringify(rows)) throw Error(stale)
    let stations
    try { stations = JSON.parse(roster ?? '[]') }
    catch { throw Error('Check your saved trap locations before using a backup.') }
    return { rows, stations: checkStations(stations), saved, roster, key }
  }

  // An existing CSV import may have a different ID and source for the same observation.
  const same = (a, b) => a.from === b.from && a.to === b.to && a.count === b.count &&
    a.leaf === b.leaf && a.note === b.note && a.spray?.name === b.spray?.name &&
    a.spray?.date === b.spray?.date && a.spray?.cost === b.spray?.cost

  // A small file of deeply nested arrays or millions of tiny values can
  // exhaust a mobile browser during JSON.parse. A v1 backup has four levels.
  function checkSize(text) {
    if (typeof text !== 'string' || text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) throw Error(limit)
    let quoted = false, depth = 0, tokens = 0
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (quoted && ch === '\\') { i++; continue }
      if (ch === '"') quoted = !quoted
      if (quoted) continue
      if (ch === '[' || ch === '{') { depth++; tokens++ }
      if (ch === ']' || ch === '}') depth--
      if (ch === ',') tokens++
      if (depth > 4 || tokens > 500000) throw Error('Choose a valid Scoutleaf backup.')
    }
  }

  function preview(text, current, day) {
    checkSize(text)
    let data
    try { data = JSON.parse(text) }
    catch { throw Error('Couldn’t read the file. Choose a Scoutleaf JSON backup.') }
    if (!exact(data, ['format','version','cards','stations']) || data.format !== format ||
        data.version !== 1 || !Array.isArray(data.cards)) throw Error('Choose a Scoutleaf journal backup in the supported JSON format.')
    if (data.cards.length > 30000) throw Error(limit)
    const known = new Set(current.stations.map(station))
    const stations = checkStations(data.stations).filter(s => !known.has(station(s)))
    if (stations.length + known.size > 1000) throw Error('Together these lists exceed 1,000 locations.')
    const ids = new Map(current.rows.map(r => [r.id, r]))
    const incoming = new Set()
    const groups = new Map()
    function group(r) {
      const id = station(r.station)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(r)
    }
    for (const r of current.rows) group(r)
    data.cards.forEach((r, i) => {
      checkCard(r, i, day)
      if (incoming.has(r.id)) throw Error('The backup repeats a card ID.')
      const old = ids.get(r.id)
      if (old && (station(old.station) !== station(r.station) || !same(old, r))) {
        throw Error(r.station + ' · ' + r.to + ' conflicts with a saved card. No changes made.')
      }
      incoming.add(r.id)
      group(r)
    })
    const duplicates = new Set()
    const localRows = new Set(current.rows)
    for (const cards of groups.values()) {
      cards.sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0)
      for (let i = 1; i < cards.length; i++) {
        const a = cards[i - 1], b = cards[i]
        if (a.to <= b.from) continue
        if (localRows.has(a) && !localRows.has(b) && same(a, b)) duplicates.add(b)
        else throw Error(b.station + ' · ' + b.from + ' overlaps another card. Check the dates before restoring.')
      }
    }
    const rows = data.cards.filter(r => !duplicates.has(r))
    if (rows.length + current.rows.length > 30000) throw Error('Together these journals exceed 30,000 cards.')
    return { current, rows, stations, skipped: duplicates.size + data.stations.length - stations.length }
  }

  function apply(plan, store, storage) {
    const { current, rows, stations } = plan
    const { key, roster, saved } = current
    if (store.session || storage.getItem(key) !== roster || storage.getItem(JournalStore.key) !== saved) throw Error(stale)
    // Both keys use synchronous localStorage. Stage the roster first so the
    // in-memory journal only changes after the last fallible write succeeds.
    const next = JSON.stringify(current.stations.concat(stations))
    if (stations.length) {
      try { storage.setItem(key, next) }
      catch { throw Error('Couldn’t save the trap list. Check browser storage and try again.') }
    }
    try {
      if (rows.length) store.commit(rows)
    } catch (error) {
      if (stations.length) {
        try {
          if (storage.getItem(key) !== next) throw Error()
          if (roster === null) storage.removeItem(key)
          else storage.setItem(key, roster)
        } catch { throw Error('Cards weren’t saved. Reload and check the trap list before trying again.') }
      }
      throw error
    }
  }

  const amount = (n, name) => n + ' ' + name + (n === 1 ? '' : 's')
  const summary = (rows, stations) => [amount(rows.length, 'card'),
    amount(rows.filter(r => r.spray).length, 'spray'), amount(stations.length, 'planned location')].join(' · ')

  function open() {
    if (demo) return
    let data
    try {
      data = local.session ? { rows: local.rows, stations: expected() } : snapshot(local, localStorage, rosterKey)
    } catch (error) {
      popup('Backup unavailable', '<p>' + esc(error.message) + '</p>' + button('close','Close'))
      return
    }
    const hasData = data.rows.length || data.stations.length
    popup('Journal backup', `<div class="backup">
      ${hasData ? `<strong>${summary(data.rows, data.stations)}</strong>
      <p>Save counts, notes, plant checks, sprays and trap locations in one JSON file. It contains no photos. Keep it private.</p>
      <button class="btn primary" id="downloadBackup">${ico('down')}Download backup</button>` : ''}
      ${local.session ? '<p class="warning">Only this session can be backed up. To restore a file, open Scoutleaf with browser storage enabled.</p>' :
        `<div class="restoreFile">
        <p>Moving devices? Choose a backup to review what it will add. Existing entries stay intact.</p>
        <input type="file" hidden id="backupFile" accept=".json,application/json">
        <button class="btn ${hasData ? '' : 'primary'}" id="chooseBackup">${ico('upload')}Choose backup</button></div>`}
      <p class="fieldError" role="alert"></p></div>`, () => {
      const error = $('.fieldError', sheet)
      if (hasData) $('#downloadBackup').onclick = () => {
        if (demo) return
        try {
          const fresh = local.session ? data : snapshot(local, localStorage, rosterKey)
          if (fresh.roster !== data.roster) throw Error(stale)
          download('Scoutleaf-backup-' + today() + '.json', serialize(fresh.rows, fresh.stations), 'application/json')
        } catch (e) { error.textContent = e.message }
      }
      if (local.session) return
      const field = $('#backupFile'), choose = $('#chooseBackup')
      choose.onclick = () => field.click()
      field.onchange = async () => {
        const file = field.files[0]
        if (!file || demo) return
        field.value = ''
        error.textContent = ''
        choose.disabled = true
        try {
          if (file.size > maxBytes) throw Error(limit)
          const bytes = await file.arrayBuffer()
          if (!sheet.open || !field.isConnected || demo) return
          const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
          review(preview(text, snapshot(local, localStorage, rosterKey), today()))
        } catch (e) {
          error.textContent = e instanceof TypeError ? 'Choose a valid Scoutleaf JSON backup.' : e.message
        } finally { choose.disabled = false }
      }
    })
  }

  function review(plan) {
    const { rows, stations, skipped } = plan
    const any = rows.length || stations.length
    popup(any ? 'Review backup' : 'Nothing to add', `<div class="backup">
      ${any ? `<strong>${summary(rows, stations)}</strong><p>Only new entries will be added.${skipped ? ' Skipping ' + amount(skipped, 'duplicate') + '.' : ''}</p>
      <ul id="backupList" tabindex="0" aria-label="New entries"></ul>` : '<p>This backup has no new cards or locations.</p>'}
      <p class="fieldError" role="alert"></p>
      <div class="actions">${any ? primary('restore','Add to journal','check') : button('retry','Choose another file')}${button('close','Cancel')}</div>
      </div>`, () => {
      if (!any) { $('[data-go=retry]', sheet).onclick = open; return }
      const list = $('#backupList')
      let start = 0
      function more() {
        const end = Math.min(start + 30, rows.length + stations.length)
        let html = ''
        for (let i = start; i < end; i++) {
          const r = rows[i], s = r?.spray
          html += r ? `<li><strong>${esc(r.station)}</strong> · ${period(r)}
            <span>${r.count} counted · Leaves — ${leafName[r.leaf]}</span>
            ${s ? `<span>${esc(s.name || 'Spray')} · ${date(s.date,true)}${s.cost == null ? '' : ' · ' + price(s.cost)}</span>` : ''}
            ${r.note ? `<span>${esc(r.note)}</span>` : ''}</li>` :
            `<li><strong>${esc(stations[i - rows.length])}</strong> · Planned location</li>`
        }
        start = end
        const previous = list.querySelector('button')
        previous?.parentElement.remove()
        list.insertAdjacentHTML('beforeend', html)
        if (start < rows.length + stations.length) {
          list.insertAdjacentHTML('beforeend', '<li><button class="subtle">Show more entries</button></li>')
          list.querySelector('button').onclick = more
        }
        if (previous) list.focus({ preventScroll: true })
      }
      more()
      $('[data-go=restore]',sheet).onclick = async () => {
        if (demo || !sheet.open) return
        try { if (!await writeJournal(() => apply(plan, local, localStorage))) return }
        catch (e) { $('.fieldError',sheet).textContent = e.message; return }
        query = ''
        showNeeds = false
        book(true)
        toast('Added ' + amount(rows.length, 'card') + ' and ' + amount(stations.length, 'location') + '.')
      }
    })
  }
  globalThis.JournalBackup = Object.freeze({ open, serialize, snapshot, preview, apply })
})()

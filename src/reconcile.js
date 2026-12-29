;(() => {
  'use strict'

  const key = station => station.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  const overlaps = (a, b) => a.from < b.to && b.from < a.to
  const sameSpray = (a, b) => a?.date === b?.date && a?.name === b?.name && a?.cost === b?.cost
  const sameCard = (a, b) => a.from === b.from && a.to === b.to && a.count === b.count &&
    a.leaf === b.leaf && a.note === b.note && b.confirmed !== false && sameSpray(a.spray, b.spray)
  const label = row => row.station.slice(0, 80) + ' · ' + (row.date || row.from + ' to ' + row.to)

  function validate(row, isCard, today) {
    const spray = isCard ? row.spray : row
    if (row.station.length > 80) return 'Keep the station name to 80 characters.'
    if (isCard) {
      if (row.to > today) return 'The card ends in the future.'
      if (row.note.length > 2000) return 'Keep the note to 2,000 characters.'
      if (row.count > 1000000) return 'The count exceeds 1,000,000.'
      if (spray && spray.date > row.to) return 'The spray comes after the card ended.'
    }
    if (spray) {
      if (spray.date > today) return 'The spray date is in the future.'
      if (spray.name.length > 100) return 'Keep the spray name to 100 characters.'
      if (spray.cost > 100000000) return 'The cost exceeds 100,000,000.'
    }
  }

  function cards(rows, stations, result) {
    for (const row of rows) {
      const station = key(row.station)
      const group = stations.get(station) || []
      const conflicts = group.filter(card => overlaps(card, row))
      if (conflicts.length === 1 && sameCard(row, conflicts[0])) {
        result.skipped.push(label(row) + ' — Duplicate card.')
      } else if (conflicts.length) {
        result.errors.push(label(row) + ' — Conflicts with another card at this station from ' +
          conflicts[0].from + ' to ' + conflicts[0].to + '.')
      } else {
        const record = { ...row, confirmed: true }
        group.push(record)
        stations.set(station, group)
        result.changes.push({ record, reason: 'New card at ' + label(row) })
      }
    }
  }

  // Only the gap after one card and before its immediate successor can match.
  // A second card covering either period makes that pair ambiguous.
  function match(group, date) {
    const index = group.findIndex(card => card.from >= date)
    if (index < 1) return null
    const previous = group[index - 1]
    const current = group[index]
    if (previous.to > date || previous.confirmed === false || current.confirmed === false) return null
    const conflict = group.some((card, i) => i !== index && i !== index - 1 &&
      (overlaps(card, previous) || overlaps(card, current)))
    return conflict ? null : current
  }

  function sprays(rows, stations, result) {
    for (const group of stations.values()) group.sort((a, b) => a.from.localeCompare(b.from))
    const matches = new Map()
    for (const row of rows) {
      const current = match(stations.get(key(row.station)) || [], row.date)
      if (!current) {
        result.skipped.push(label(row) + ' — No clear pair of cards around this spray.')
        continue
      }
      const existing = matches.get(current) || []
      existing.push(row)
      matches.set(current, existing)
    }

    // Decide once per gap so that file order can never select a winning spray.
    for (const [current, group] of matches) {
      const first = group[0]
      if (group.some(row => !sameSpray(row, first))) {
        for (const row of group) {
          result.skipped.push(label(row) + ' — Multiple sprays between these cards. None added.')
        }
        continue
      }
      if (current.spray) {
        const reason = sameSpray(current.spray, first) ? 'Spray already recorded.' : 'This card already has a different spray.'
        for (const row of group) result.skipped.push(label(row) + ' — ' + reason)
        continue
      }
      const { date, name, cost } = first
      result.changes.push({
        record: { ...current, spray: { date, name, cost } },
        reason: 'Link the ' + date + ' spray to ' + label(current)
      })
      for (const row of group.slice(1)) result.skipped.push(label(row) + ' — Duplicate spray row.')
    }
  }

  function preview(text, kind, history, todayISO) {
    const result = { changes: [], errors: [], skipped: [] }
    if (kind !== 'cards' && kind !== 'sprays') {
      result.errors.push('Choose a card file or a spray log.')
      return result
    }
    const isCard = kind === 'cards'
    const read = isCard ? globalThis.Ledger.parse : globalThis.Ledger.sprays
    const parsed = read(text, { cents: true })
    const rows = isCard ? parsed.records : parsed.sprays
    if (rows.length > 1000) {
      result.errors.push('Import up to 1,000 rows at a time.')
      return result
    }
    result.errors = parsed.errors
    for (const row of rows) {
      const error = validate(row, isCard, todayISO)
      if (error) result.errors.push(label(row) + ' — ' + error)
    }
    if (result.errors.length) return result

    const stations = new Map()
    for (const card of history) {
      const id = key(card.station)
      if (!stations.has(id)) stations.set(id, [])
      stations.get(id).push(card)
    }
    if (isCard) cards(rows, stations, result)
    else sprays(rows, stations, result)
    if (result.errors.length) result.changes = []
    return result
  }

  globalThis.Reconcile = Object.freeze({ preview })
})()

;(() => {
  'use strict'

  const stationKey = value => typeof value === 'string'
    ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
    : ''

  // Use elapsed calendar days, independent of the device's time zone or DST.
  function day(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return NaN
    const date = new Date(value + 'T00:00:00Z')
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
      ? +date / 86400000 : NaN
  }

  function checked(card) {
    return Number.isSafeInteger(card.count) && card.count >= 0 && card.confirmed !== false
  }

  function review(record, history = []) {
    const station = stationKey(record.station)
    const start = day(record.from)
    const end = day(record.to)
    const days = end > start ? end - start : 0
    const result = {
      previous: null, days, previousDays: null,
      rate: days && checked(record) ? record.count / days : null,
      previousRate: null, change: null, trend: 'unknown'
    }
    const report = (status, title, detail, next) => ({ ...result, status, title, detail, next })
    const badDates = () => report('timing', 'Check the card dates',
      'Each card needs a start date and a later end date.',
      'Correct the dates for this station to compare cards.')
    const badCount = () => report('uncertain', 'Check the count',
      'Only confirmed counts can be compared.',
      'Check the whitefly count on each card and save it.')
    const overlap = () => report('timing', 'Card dates overlap',
      'Two cards at this station cover some of the same days.',
      'Check the dates or give separate traps different station names.')

    if (!station) return report('missing', 'Station needed',
      'A station links cards from the same spot.', 'Give this trap a station name.')
    if (!days) return badDates()
    if (!checked(record)) return badCount()

    // Look back from this card, even when reviewing an older visit in history.
    // Never skip a conflicting recent record to find a nicer comparison.
    let previous = null
    const earlier = []
    for (const card of history) {
      if (!card || card === record || (record.id && card.id === record.id)) continue
      if (stationKey(card.station) !== station) continue
      if (!(day(card.to) > day(card.from))) return badDates()
      if (card.from >= record.to) continue
      if (card.to > record.from) return overlap()
      earlier.push(card)
      if (!previous || card.to > previous.to) previous = card
    }

    if (!previous) {
      if (record.spray && !(day(record.spray.date) <= start)) {
        return report('timing', 'No clear before and after',
          'This card was already hanging when you sprayed. It mixes catches from before and after.',
          'Check the dates. A comparison needs one card removed before spraying and a fresh card hung afterward.')
      }
      if (record.spray) return report('missing', 'Add a pre-spray card',
        'There’s no earlier card from this station to compare with this one.',
        'Add a card from this spot that ended before spraying.')
      return report('baseline', 'First card at this station',
        'This count gives you a starting point.',
        'Record the next fresh card at the same spot to see the change.')
    }
    if (earlier.some(card => card !== previous && card.to > previous.from)) return overlap()
    if (!checked(previous)) return badCount()

    const previousDays = day(previous.to) - day(previous.from)
    // Compare fractions before rounding. A zero baseline has a direction but no percent change.
    const before = BigInt(previous.count) * BigInt(days)
    const after = BigInt(record.count) * BigInt(previousDays)
    const trend = after < before ? 'down' : after > before ? 'up' : 'flat'
    Object.assign(result, {
      previous, previousDays, previousRate: previous.count / previousDays, trend,
      change: before === 0n ? null : Number((after - before) * 100n) / Number(before)
    })

    const direction = { down: 'fell', up: 'rose', flat: 'held steady' }[trend]
    const catches = 'Catches per day ' + direction
    if (!record.spray) return report('trend', catches,
      'This compares daily catches with the previous card at this spot.',
      'Compare the same plants again when you collect the next card.')

    const spray = day(record.spray.date)
    if (!(day(previous.to) <= spray && spray <= start)) {
      return report('timing', 'No clear before and after',
        'The spray date needs to fall between the two cards.',
        'Check the date of each card change and the spray date.')
    }
    const sameDay = spray === day(previous.to) || spray === start
    const note = sameDay ? ' This assumes you sprayed after taking one card down and before hanging the next.' : ''
    const leaf = record.leaf
    if (!['fewer', 'same', 'more'].includes(leaf)) {
      return report('uncertain', 'Plant check needed',
        catches + (leaf === 'unsure' ? ', but the change on leaves was unclear.' : ', but there’s no leaf check.') + note,
        'Compare the same plants with your previous visit and record what you see.')
    }
    const observation = {
      fewer: 'you saw fewer whiteflies on leaves',
      same: 'you saw about the same number on leaves',
      more: 'you saw more whiteflies on leaves'
    }[leaf]
    if (previous.count === 0 && record.count === 0) {
      return report(leaf === 'more' ? 'mixed' : 'zero', 'Both cards caught zero',
        'There was no catch to reduce, and ' + observation + '. A blank card can’t establish whether a spray worked.' + note,
        'Keep checking the same plants and trap location.')
    }
    if (trend === 'down' && leaf === 'fewer') {
      return report('support', 'Both checks improved',
        catches + ' and ' + observation + '. This can’t prove the spray caused the drop.' + note,
        'Check the next card and the same plants to see if the drop lasts.')
    }
    if (trend !== 'down' && leaf !== 'fewer') {
      return report('concern', 'No drop in either check',
        catches + ' and ' + observation + '. That alone can’t tell you whether the spray worked.' + note,
        'Check the same plants again when you collect the next card.')
    }
    return report('mixed', 'Only one check improved',
      catches + ', but ' + observation + '.' + note,
      'Compare another fresh card and the same plants before drawing a conclusion.')
  }

  // In a valid timeline only the previous card can affect a review. Keep the
  // full check for ambiguous histories so overlaps never turn into a trend.
  function reviews(records) {
    const groups = new Map(), result = new Map()
    for (const record of records) {
      const key = stationKey(record.station)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(record)
    }
    for (const group of groups.values()) {
      group.sort((a,b) => a.to.localeCompare(b.to))
      const clean = group.every((r,i) => day(r.to) > day(r.from) &&
        (i === 0 || group[i-1].to <= r.from))
      for (const [i,r] of group.entries()) {
        result.set(r,review(r,clean ? (i ? [group[i-1]] : []) : group))
      }
    }
    return {results: result, stations: groups.size}
  }
  globalThis.Evidence = Object.freeze({ review, reviews })
})()

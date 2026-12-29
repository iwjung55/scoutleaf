;(() => {
  'use strict'
  const key = s => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  const start = (day, span) =>
    new Date(Date.parse(day) - (span - 1) * 86400000).toISOString().slice(0, 10)
  const byDate = (a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from)
  const names = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

  function rows(records, roster, asOf, spanDays = 7) {
    const since = start(asOf, spanDays)
    const groups = new Map()
    function add(station, expected) {
      const id = key(station)
      if (!groups.has(id)) groups.set(id, { station: station.trim(), expected, cards: [] })
      return groups.get(id)
    }
    for (const station of roster) if (station.trim()) add(station, true)
    for (const card of records) {
      if (card.to <= asOf && card.station.trim()) add(card.station, false).cards.push(card)
    }

    // Preserve the grower's walking order, then include any stations found only in the journal.
    return [...groups.values()].sort((a, b) =>
      a.expected && b.expected ? 0 : b.expected - a.expected || names.compare(a.station, b.station)
    ).map(({ station, expected, cards }) => {
      const latest = cards.sort(byDate)[0] || null
      const recent = !!latest && latest.to >= since
      const current = recent ? globalThis.Evidence.review(latest, cards) : null
      const rate = current?.rate ?? null
      const count = rate === null ? null : latest.count
      // Spray dates can be out of order. Keep the leaf check from the same record as the spray.
      let sprayRecord = null
      for (const card of cards) {
        if (card.spray && card.spray.date <= asOf &&
            (!sprayRecord || card.spray.date > sprayRecord.spray.date)) sprayRecord = card
      }
      const missingLeaf = !!sprayRecord && (!sprayRecord.leaf || sprayRecord.leaf === 'none')
      const sprayReview = sprayRecord && (sprayRecord === latest && current
        ? current : globalThis.Evidence.review(sprayRecord, cards))
      let next = 'Compare the next card and the same plants.'
      if (!recent) next = 'Add a recent card if available.'
      else if (count === null) next = 'Confirm the card count.'
      else if (current.status === 'timing' || sprayReview?.status === 'timing') next = 'Check the card and spray dates.'
      else if (missingLeaf) next = 'Add a leaf check if one was made.'
      else if (sprayRecord?.leaf === 'unsure') next = 'Check the same leaves again.'
      else if (sprayReview?.status === 'missing') next = 'Look for a card removed before the spray.'
      else if (current.status === 'baseline') next = 'Record the next card at this spot.'
      return { station, expected, latest, recent, count, rate, days: current?.days ?? null,
        sprayRecord, missingLeaf, next }
    })
  }

  const escape = value => String(value).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const icon = name => globalThis.ico?.(name) || ''
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  })
  const date = iso => dateFormat.format(new Date(iso))
  const number = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 })
  const cents = new Intl.NumberFormat('en-CA', { minimumFractionDigits: 2 })
  const leafText = { fewer: 'Fewer', same: 'About the same', more: 'More', unsure: 'Unsure' }

  function tableRow(row, addCard) {
    const { station, latest, recent, rate, count, days, sprayRecord, missingLeaf, next } = row
    const spray = sprayRecord?.spray
    const link = (record, title, action) => record
      ? `<button type="button" class="roundLink" data-entry="${escape(record.id)}"
         aria-label="${escape(action + ' for ' + station)}">${escape(title)}${icon('right')}</button>`
      : `<strong>${escape(title)}</strong>`
    const when = latest ? (recent ? '' : 'Last card · ') + date(latest.to) : 'No card saved'
    const rateText = rate > 0 && rate < 0.01 ? '&lt;0.01' : number.format(rate)
    const catches = count === null
      ? `<span class="roundFlag">${recent ? 'Count unconfirmed' : 'No recent card'}</span>`
      : `<strong>${rateText} per day</strong><small>${number.format(count)} in ${days} ${days === 1 ? 'day' : 'days'}</small>`
    const cost = spray?.cost == null ? 'Cost unknown' : 'C$' + cents.format(spray.cost)
    const sprayText = !spray ? 'None recorded' :
      link(sprayRecord, spray.name || 'Spray on file', 'Open spray record') +
      `<small>${date(spray.date)} · ${cost}</small>`
    const leaf = !spray ? '—' : missingLeaf
      ? '<span class="roundFlag">No leaf check recorded</span>' : leafText[sprayRecord.leaf] || 'Unsure'
    return `<tr${!latest&&addCard?' class="roundBlank"':''}>
      <th scope="row">${link(latest, station, 'Open latest card')}<small>${when}</small></th>
      <td data-label="Whiteflies">${catches}</td>
      <td data-label="Latest spray">${sprayText}</td>
      <td data-label="Leaf check">${leaf}</td>
      <td data-label="Next step"><span>${next}</span>${addCard?`<button type="button" class="roundAdd subtle" data-station="${escape(station)}" aria-label="Add card for ${escape(station)}">${icon('plus')}Add card</button>`:''}</td>
    </tr>`
  }

  function mount(root, { records, roster, asOf, demo, onBack, onSelect, onRoster, onAdd, onRange, initialSpan=7 }) {
    root.innerHTML = `<section class="roundRoot enter">
      <div class="roundNav">
        <button type="button" class="subtle" data-round="back">${icon('back')}Journal</button>
        <button type="button" class="btn minor" data-round="print">${icon('print')}Print sheet</button>
      </div>
      <div class="roundHeading">
        <div>
          <div class="roundPrintBrand">Scoutleaf${demo ? ' · Demo greenhouse' : ''}</div>
          <h1>Station review</h1>
          <p class="roundRange"></p>
        </div>
        <span aria-hidden="true" class="roundArt">${globalThis.SKETCHES?.leaf || ''}</span>
      </div>
      <div class="roundOptions">
        <div class="roundFilter" role="group" aria-label="Card collection period">
          ${[7, 14, 30].map(n => `<button type="button" data-span="${n}">${n} days</button>`).join('')}
        </div>
        <button class="subtle" type="button" data-round="roster">${icon('pin')}${roster.length ? 'Edit station list' : 'Add stations'}</button>
      </div>
      <p class="roundSummary" role="status"></p>
      <div class="roundReport"></div>
    </section>`
    const section = root.querySelector('.roundRoot')
    const ranges = section.querySelectorAll('[data-span]')
    function render(span) {
      onRange?.(span)
      const list = rows(records, roster, asOf, span)
      for (const button of ranges) button.setAttribute('aria-pressed', String(Number(button.dataset.span) === span))
      section.querySelector('.roundRange').textContent = date(start(asOf, span)) + ' – ' + date(asOf)
      const covered = list.filter(row => row.recent).length
      const gaps = list.filter(row => row.missingLeaf).length
      const coverage = list.length === 1
        ? (covered ? '1 station with a recent card' : 'No recent card recorded')
        : `${covered} of ${list.length} stations with a recent card`
      section.querySelector('.roundSummary').textContent = list.length
        ? coverage +
          (gaps ? ` · ${gaps} spray ${gaps === 1 ? 'record without a leaf check' : 'records without leaf checks'}` : '')
        : 'Add the stations you want to review, including those without cards yet.'
      section.querySelector('.roundReport').innerHTML = list.length ? `
        <table aria-label="Station records">
          <thead><tr><th scope="col">Station</th><th scope="col">Whiteflies</th><th scope="col">Latest spray</th>
          <th scope="col">Leaf check</th><th scope="col">Next step</th></tr></thead>
          <tbody>${list.map(row=>tableRow(row,!demo && onAdd && (!row.latest || row.latest.to < asOf))).join('')}</tbody>
        </table>
        <p class="roundNote">The date range applies to cards. Each leaf check comes from the latest spray entry, which may be older. A missing record doesn’t tell us whether someone visited.</p>` : ''
    }
    section.onclick = event => {
      const button = event.target.closest('button')
      if (!button) return
      if (button.dataset.span) render(Number(button.dataset.span))
      else if (button.dataset.station) onAdd?.(button.dataset.station)
      else if (button.dataset.entry) onSelect(button.dataset.entry)
      else if (button.dataset.round === 'print') globalThis.print()
      else if (button.dataset.round === 'roster') onRoster()
      else if (button.dataset.round === 'back') onBack()
    }
    render(initialSpan)
    return () => { section.onclick = null }
  }

  globalThis.Round = Object.freeze({ rows, mount })
})()

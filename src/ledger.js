;(() => {
  'use strict'

  const columns = ['station', 'from', 'to', 'count', 'leaf', 'note', 'spray_date', 'spray_name', 'spray_cost']
  const sprayColumns = ['station', 'date', 'name', 'cost']
  const checks = ['none', 'fewer', 'same', 'more', 'unsure']

  // Escape leading formula markers and double an existing text prefix so our
  // own exports can round trip even if the note starts with an apostrophe.
  const unsafeStart = /^(?:['\t\r\n]|[\s\u0000-\u001f]*[=+\-@＝＋－＠])/
  function cell(value) {
    let text = String(value ?? '')
    if (unsafeStart.test(text)) text = "'" + text
    return /[",;\t\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }

  function decode(text) {
    return text.startsWith("'") && unsafeStart.test(text.slice(1)) ? text.slice(1) : text
  }

  function csv(records) {
    const rows = [columns.join(',')]
    for (const r of records) {
      rows.push([r.station, r.from, r.to, r.count, r.leaf || 'none', r.note,
        r.spray?.date, r.spray?.name, r.spray?.cost].map(cell).join(','))
    }
    return rows.join('\r\n') + '\r\n'
  }

  // Keep the physical starting line for each record, including multiline notes.
  function* rows(text) {
    let line = 1, start = 1, fields = [], field = '', state = 'plain', error = ''
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i]
      const newline = ch === '\r' || ch === '\n'
      const crlf = ch === '\r' && text[i + 1] === '\n'
      if (state === 'quoted' && ch !== undefined) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++ }
          else state = 'closed'
        } else {
          field += ch
          if (newline && !crlf) line++
        }
      } else if (ch === ',' || newline || ch === undefined) {
        if (state === 'quoted') error = 'Close the quoted field.'
        fields.push(field)
        field = ''
        state = 'plain'
        if (ch === ',') continue
        if (error || fields.length > 1 || fields[0].trim()) {
          yield { line: start, fields, error }
        }
        if (crlf) i++
        start = ++line
        fields = []
        error = ''
      } else if (state === 'closed') {
        if (!/[ \t]/.test(ch)) error = 'Check the text after the closing quote.'
      } else if (ch === '"') {
        if (field) error = 'Double any quote inside a quoted field.'
        else state = 'quoted'
      } else {
        field += ch
      }
    }
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
    const date = new Date(value + 'T00:00:00Z')
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  }

  function invalidLabel(text) {
    return /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text) ||
      (text.trim() !== '' && /^[\s\p{M}\p{Default_Ignorable_Code_Point}]+$/u.test(text))
  }

  function validAmount(amount, cents) {
    const value = Number(amount)
    if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return false
    if (cents) {
      if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(amount)) return false
      // Large decimals can round to a different cent even below the integer limit.
      const [whole, fraction = ''] = amount.split('.')
      const exact = (whole.replace(/^0+/, '') || '0') + '.' + fraction.padEnd(2, '0')
      return value * 100 <= Number.MAX_SAFE_INTEGER && value.toFixed(2) === exact
    }
    if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(amount)) return false
    return value !== 0 || !/[1-9]/.test(amount.split(/[eE]/)[0])
  }

  function read(text, log, { cents = false } = {}) {
    const output = [], errors = []
    const expected = log ? sprayColumns : columns
    const result = log ? { sprays: output, errors } : { records: output, errors }
    let header
    for (const row of rows(String(text ?? '').replace(/^\uFEFF/, ''))) {
      const fail = message => errors.push('Line ' + row.line + ' — ' + message)
      if (row.error) {
        fail(row.error)
        if (!header) break
        continue
      }
      if (!header) {
        header = row.fields.map(key => key.trim().toLowerCase())
        const missing = expected.slice(0, log ? 2 : 4).filter(key => !header.includes(key))
        if (missing.length) fail('Include these columns in the header — ' + missing.join(', ') + '.')
        if (header.includes('') || new Set(header).size !== header.length) fail('Give each column a unique name.')
        const unknown = header.filter(key => key && !expected.includes(key))
        if (unknown.length) {
          const names = unknown.join(', ').slice(0, 160).replace(/[\p{Cc}\p{Cf}<>&]/gu, '�')
          fail('Rename or remove ' + names + '. Supported columns are ' + expected.join(', ') + '.')
        }
        if (errors.length) break
        continue
      }
      if (row.fields.length !== header.length) {
        fail('Expected ' + header.length + ' fields but found ' + row.fields.length + '.')
        continue
      }
      const raw = key => row.fields[header.indexOf(key)] ?? ''
      const get = key => raw(key).trim()
      if (invalidLabel(raw('station'))) {
        fail('Enter a visible station name on one line without control characters.')
        continue
      }
      const station = decode(get('station'))
      if (!station) { fail('Enter a station.'); continue }

      const prefix = log ? '' : 'spray_'
      const date = get(prefix + 'date')
      if (invalidLabel(raw(prefix + 'name'))) {
        fail('Enter a visible spray name on one line or leave it blank.')
        continue
      }
      const name = decode(get(prefix + 'name'))
      const amount = get(prefix + 'cost')
      let spray = null
      if (log || date || name || amount) {
        if (!validDate(date)) { fail('Enter a valid spray date in YYYY-MM-DD format.'); continue }
        if (amount && !validAmount(amount, cents)) {
          fail(cents ? 'Enter a nonnegative cost with up to two decimal places or leave it blank.'
            : 'Enter a cost of zero or more within the supported number range, or leave it blank.')
          continue
        }
        spray = { date, name, cost: amount ? Number(amount) : null }
      }
      if (log) {
        output.push({ station, ...spray })
        continue
      }

      const from = get('from'), to = get('to'), count = get('count')
      const leaf = get('leaf').toLowerCase() || 'none'
      if (!validDate(from) || !validDate(to)) fail('Enter valid card dates in YYYY-MM-DD format.')
      else if (from >= to) fail('The end date must be after the start date.')
      else if (!/^\d+$/.test(count) || !Number.isSafeInteger(Number(count))) fail('Enter a whole count of zero or more.')
      else if (!checks.includes(leaf)) fail('Use fewer, same, more, unsure or none for the leaf check.')
      else {
        const note = decode(raw('note'))
        output.push({ station, from, to, count: Number(count), leaf, note, spray })
      }
    }
    if (!output.length && !errors.length) errors.push('Include a header and at least one data row.')
    return result
  }

  globalThis.Ledger = Object.freeze({
    csv,
    parse: (text, options) => read(text, false, options),
    sprays: (text, options) => read(text, true, options)
  })
})()

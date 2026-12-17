// Note: .agents/notes/distribution/module.md
import { randomBytes } from 'node:crypto'
import { Tiktoken } from 'js-tiktoken/lite'
import encoding from 'js-tiktoken/ranks/o200k_base'

let tokenizer
export function tokens(value) {
  tokenizer ??= new Tiktoken(encoding)
  return tokenizer.encode(JSON.stringify(value), [], []).length
}

export function pages() {
  const cursors = new Map()
  function offset(id, binding) {
    if (!id) return 0
    const prior = cursors.get(id)
    if (prior?.binding !== binding) throw new Error('Invalid cursor or source changed. Start again.')
    return prior.offset
  }
  function save(id, binding, offset) {
    if (cursors.size >= 128) cursors.delete(cursors.keys().next().value)
    cursors.set(id, { binding, offset })
  }
  return {
    text(binding, cursor, meta, text, budget = 200) {
      const start = offset(cursor, binding)
      const remaining = text.slice(start, start + 2048)
      if (start + remaining.length === text.length && tokens({ ...meta, text: remaining }) <= budget)
        return { ...meta, text: remaining }
      const next = randomBytes(9).toString('base64url')
      let size = remaining.length
      while (size) {
        if (/[\uD800-\uDBFF]/.test(remaining[size - 1])) size--
        if (!size) break
        const response = { ...meta, text: remaining.slice(0, size), next }
        if (tokens(response) <= budget) {
          save(next, binding, start + size)
          return response
        }
        size = Math.floor(size * 0.75)
      }
      throw new Error('Metadata exceeds page budget. Shorten the path or identifier.')
    },
    list(binding, cursor, rows, describe, issues) {
      const start = offset(cursor, binding), items = []
      const next = randomBytes(9).toString('base64url')
      const response = { items, issues: issues || undefined }
      for (const row of rows.slice(start, start + 3)) {
        const item = describe(row, !items.length)
        if (tokens({ ...response, items: [...items, item], next }) > 300) {
          if (items.length) break
          delete item.untested
          delete item.input
          delete item.quote
          delete item.at
          if (tokens({ ...response, items: [item], next }) > 300) throw new Error('Result exceeds page budget.')
        }
        items.push(item)
      }
      if (start + items.length < rows.length) {
        save(next, binding, start + items.length)
        response.next = next
      }
      return response
    },
  }
}

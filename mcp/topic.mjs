// Note: .agents/notes/distribution/module.md
import { isDeepStrictEqual } from 'node:util'
import Ajv from 'ajv'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { parseDocument } from 'yaml'
import { posix } from 'node:path'
import schema from './topic.schema.json' with { type: 'json' }
import { parts, sha } from './files.mjs'

const validate = new Ajv({ strictTypes: false, ownProperties: true }).compile(schema)
const marker = /^<!-- weave: (architecture|decision) id=([a-z][a-z0-9]*(?:-[a-z0-9]+)*) -->$/

// Only root-level Markdown headings and HTML nodes participate. Keep raw UTF-16 offsets for lossless reads.
function sections(body, firstLine) {
  const { children } = fromMarkdown(body)
  const marked = new Map(), issues = []
  let end = body.length
  for (let i = children.length - 1; i >= 0; i--) {
    const node = children[i]
    if (node.type === 'heading' && node.depth <= 2) end = node.position.start.offset
    if (node.type !== 'html' || !/^<!--\s*weave\b/.test(node.value)) continue
    const head = children[i - 1], match = marker.exec(node.value)
    const line = firstLine + node.position.start.line - 1
    if (!match || head?.type !== 'heading' || head.depth !== 2 ||
        node.position.start.line !== head.position.end.line + 1) {
      issues.push('Invalid Section at line ' + line)
      continue
    }
    const [, kind, key] = match
    if (marked.has(key)) {
      issues.push('Duplicate Section ' + key + ' at line ' + line)
      marked.set(key, null)
      continue
    }
    const start = head.position.start.offset
    const title = body.slice(start, head.position.end.offset).replace(/^##\s+/, '').trim()
    marked.set(key, { key, kind, title, start, end, line: line - 1 })
  }
  return { sections: [...marked.values()].filter(Boolean).reverse(), issues }
}

export function terms(text) {
  const tokens = new Set()
  for (const word of text.toLowerCase().replace(/[和与及或的了]/gu, " ").match(/[\p{Script=Han}]+|[\p{L}\p{N}_-]+/gu) ?? []) {
    if (!/^\p{Script=Han}/u.test(word)) tokens.add(word)
    else for (let i = 1; i < word.length; i++) tokens.add(word.slice(i - 1, i + 1))
  }
  return [...tokens]
}

function frontMatter(raw) {
  const header = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n(?:[ \t]*\r?\n)*# ([^\r\n]+)(?:\r?\n|$)/.exec(raw)
  if (!header || !header[2].trim()) throw new Error('Expected YAML front matter and a # title.')
  const doc = parseDocument(header[1], { uniqueKeys: true, schema: 'core', prettyErrors: false })
  if (doc.errors.length || doc.warnings.length) throw new Error('Invalid YAML or unsupported tag.')
  return { header, doc }
}

// Replace one mapping entry, preserving sibling YAML, comments and Markdown verbatim.
export function withProof(raw, key, proof) {
  return splice(raw, ['checks', key], 'proof', proof)
}

export function withProgress(raw, progress) {
  return splice(raw, [], 'progress', progress)
}

function splice(raw, path, field, data) {
  const { header, doc } = frontMatter(raw)
  const target = doc.getIn(path, true)
  const expected = doc.toJS({ maxAliasCount: 0 })
  const owner = path.reduce((obj, k) => obj[k], expected)
  if (isDeepStrictEqual(owner[field], data)) return raw
  owner[field] = data
  const pair = target.items.find(p => p.key.value === field)
  const start = (pair ?? target.items[0]).key.range[0]
  const end = pair ? pair.value.range[1] : start
  const yaml = header[1]
  const eol = raw[raw.indexOf('\n') - 1] === '\r' ? '\r\n' : '\n'
  const indent = yaml.slice(yaml.lastIndexOf('\n', start) + 1, start)
  if (!target.flow && !/^ *$/.test(indent)) throw new Error('Use a full Topic edit for a complex YAML key.')
  const child = eol + indent + '  '
  const value = target.flow ? field + ': ' + JSON.stringify(data)
    : field === 'progress' ? 'progress:' + child + 'stage: ' + data.stage + child + 'summary: ' + JSON.stringify(data.summary)
    : 'proof:' + child + 'basis: ' + data.basis + child + 'method: ' + JSON.stringify(data.method) + child + 'result: ' + data.result
  const separator = pair ? (yaml[end - 1] === '\n' ? eol : '') : target.flow ? ', ' : eol + indent
  const offset = raw.indexOf('\n') + 1
  const next = raw.slice(0, offset + start) + value + separator + raw.slice(offset + end)
  if (!isDeepStrictEqual(frontMatter(next).doc.toJS({ maxAliasCount: 0 }), expected))
    throw new Error('Unable to preserve unrelated fields. Review the full Topic.')
  return next
}

export function topic(path, raw) {
  const { header, doc } = frontMatter(raw)
  const meta = doc.toJS({ maxAliasCount: 0 })
  if (!validate(meta)) {
    const issue = validate.errors[0]
    throw new Error('Topic ' + (issue.instancePath || 'header') + ' ' + issue.message)
  }
  if ((meta.role === 'module') !== (posix.basename(path) === 'module.md')) throw new Error('Only module.md declares a module.')
  for (const item of [meta, ...Object.values(meta.checks ?? {})]) {
    for (const input of item.inputs ?? []) parts(input)
    if (item.proof?.report) parts(item.proof.report.path)
  }
  for (const source of meta.sources ?? []) parts(source.path)
  const title = header[2].trim(), bodyStart = header[0].length, body = raw.slice(bodyStart)
  const parsed = sections(body, header[0].split('\n').length)
  const labels = [meta.id, title, ...parsed.sections.map(s => s.title)].join(' ')
  const conditions = Object.values(meta.checks ?? {}).map(c => c.expect)
  return { ...meta, state: meta.state ?? 'draft', title, path, bodyStart, ...parsed,
    bodyHash: body.trim() ? sha(body.replace(/\r\n?/g, '\n').trim()) : null,
    labels: terms(labels), words: terms([body, ...conditions].join('\n')) }
}

export function references(t) {
  return [...(t.sources ?? []), ...Object.values(t.checks ?? {}).map(c => c.proof?.report).filter(Boolean)]
}

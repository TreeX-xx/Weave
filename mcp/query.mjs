// Note: .agents/notes/distribution/module.md
import { isAsset, original, sha } from './files.mjs'
import { observation } from './checks.mjs'
import { terms } from './topic.mjs'

const cut = (s, n) => s.length > n ? Array.from(s).slice(0, n - 1).join('') + '…' : s
const byRef = (a, b) => a.ref < b.ref ? -1 : a.ref === b.ref ? 0 : 1

function area(project, t) {
  let module = t?.role === 'module' ? t : project.topics.get(t?.module)
  while (module?.module) module = project.topics.get(module.module)
  return module?.id
}

function candidates(project, view) {
  const rows = []
  if (view === 'issues') return project.issues.map(i => ({ ref: i.path, title: i.error }))
  if (view === 'assets') return [...project.assets.values()].map(a => ({ ref: a.path, title: a.path, module: a.module, asset: a }))
  for (const t of project.topics.values()) {
    if (t.state === 'retired' && view !== 'retired') continue
    const append = (ref, title, role, section) => rows.push({ ref, title, role, module: t.module, t, section })
    if (view === 'topics' || (view === 'retired' && t.state === 'retired') ||
        (view === 'modules' && t.role === 'module' && t.state === 'confirmed') ||
        (view === 'requirements' && t.role === 'requirement') ||
        (view === 'decisions' && t.role === 'decision') ||
        (view === 'ideas' && t.role === 'idea')) append(t.id, t.title, t.role)
    for (const s of t.sections) {
      if ((view === 'architecture' && s.kind === 'architecture') || (view === 'decisions' && s.kind === 'decision'))
        append(t.id + '#section/' + s.key, s.title, s.kind, s)
    }
  }
  return rows
}

// Resolve declared inputs only. Searching must never execute or trust a file from the project.
function impacted(project, requirement, file) {
  const seen = new Set()
  function touches(item) {
    if (!item || seen.has(item)) return false
    seen.add(item)
    return item.inputs?.includes(file) || item.rules?.some(id => touches(project.topics.get(id)))
  }
  if (touches(requirement)) return Object.keys(requirement.checks ?? {})
  const keys = Object.entries(requirement.checks ?? {}).filter(([, check]) => {
    seen.clear()
    return touches(check)
  }).map(([key]) => key)
  return keys.length ? keys : undefined
}

// Retain the strongest global hit. A module hint can only promote two neighbours in the same area.
export function search(project, { view = 'topics', query = '', module, file }) {
  const rows = candidates(project, file ? 'requirements' : view).sort(byRef)
  if (file) {
    if (query || !['topics', 'requirements'].includes(view))
      throw new Error('Search one changed project path at a time without query.')
    return rows.filter(row => !module || row.module === module).flatMap(row => {
      const keys = impacted(project, row.t, file)
      return keys ? [{ ...row, keys }] : []
    })
  }
  const scope = project.topics.get(module)
  if (module && (scope?.role !== 'module' || scope.state !== 'confirmed')) throw new Error('Unknown active module.')
  const near = row => row.module === module || (row.t && row.t.id === module) ||
    row.asset?.users.some(id => project.topics.get(id)?.module === module)
  if (!query.trim()) return module ? rows.filter(near) : rows
  const keys = terms(query).slice(0, 48)
  if (!keys.length) return rows.filter(r => r.title.includes(query.trim()))
  // Common prose grows with file length. Weight direct titles separately from normalized body matches.
  const mean = rows.reduce((s, r) => s + (r.t?.words.length ?? 0), 0) / rows.length || 1
  const counts = new Map()
  for (const row of rows) {
    const labels = new Set(row.t?.labels ?? terms(row.title))
    const body = new Set(row.t?.words)
    const owner = project.topics.get(row.module)
    const parent = new Set(terms([owner?.title, project.topics.get(owner?.module)?.title].join(' ')))
    row.matches = []
    for (const key of keys) {
      const weight = 4 * Number(labels.has(key)) + Number(body.has(key)) / (0.65 + 0.35 * body.size / mean)
        + 1.4 * Number(parent.has(key))
      if (weight) {
        counts.set(key, (counts.get(key) ?? 0) + 1)
        row.matches.push([key, weight])
      }
    }
  }
  for (const row of rows) {
    row.score = row.ref === query ? Infinity : 0
    for (const [k, weight] of row.matches) row.score += weight * Math.log((rows.length + 1) / (counts.get(k) + 0.5))
    if (view === 'topics' && row.t?.state === 'draft') row.score *= 0.7
  }
  const hits = rows.filter(r => r.score).sort((a, b) => b.score - a.score || byRef(a, b))
  if (!scope || !hits.length || area(project, hits[0].t) !== area(project, scope)) return hits
  return [...new Set([hits[0], ...hits.filter(near).slice(0, 2), ...hits])]
}

function excerpt(project, row) {
  const { t, section, matches } = row
  if (!matches) return {}
  const body = original(project, t).slice(t.bodyStart)
  const text = section ? body.slice(section.start, section.end) : body
  const evidence = Object.entries(t.checks ?? {}).map(([k, c]) => ({ ref: t.id + '#' + k, quote: c.expect }))
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() && !/^#|^<!--/.test(line)) evidence.push({ quote: line.trim() })
  }
  let best = {}, score = 0
  for (const item of evidence) {
    const line = item.quote.toLowerCase()
    const hits = matches.filter(([k]) => line.includes(k)).length * (item.ref ? 1.6 : 1)
    if (hits > score) { best = item; score = hits }
  }
  return { at: best.ref, quote: best.quote && cut(best.quote, 96), input: t.inputs?.[0] }
}

export function summary(project, row, detailed) {
  const { ref, role, title, module, t, asset } = row
  if (asset) return { ref, module, sha256: asset.hash, users: asset.users.length }
  const item = { ref, title: cut(title, 48), role, module: detailed || !row.matches ? module : undefined, state: t?.state }
  if (t?.progress) item.stage = t.progress.stage
  if (row.keys && t.state === 'confirmed' && !['paused', 'cancelled'].includes(item.stage)) {
    const priority = ['fail', 'stale', 'unknown', 'untested']
    for (const key of row.keys) {
      const { status } = observation(project, t, key)
      if (priority.includes(status) && (!item.check || priority.indexOf(status) < priority.indexOf(item.check.status)))
        item.check = { ref: ref + '#' + key, status }
      if (status === 'fail') break
    }
  }
  if (t && detailed) {
    Object.assign(item, excerpt(project, row))
    if (row.matches && !row.section && t.state === 'confirmed' && t.checks) {
      const pending = Object.keys(t.checks).find(key => !t.checks[key].proof)
      if (pending) item.untested = ref + '#' + pending
    }
  }
  return item
}

export function context(project, ref) {
  const t = project.topics.get(ref)
  const asset = project.assets.get(ref)
  if (asset) return { module: asset.module, sha256: asset.hash, users: asset.users }
  if (!t) throw new Error('Unknown or conflicting Topic. Check the issues view.')
  const users = [], blocked = []
  for (const row of project.topics.values()) {
    if (row.state === 'retired') continue
    if ([row, ...Object.values(row.checks ?? {})].some(v => v.rules?.includes(ref))) users.push(row.id)
    if (row.needs?.includes(ref)) blocked.push(row.id)
  }
  return { path: t.path, title: t.title, module: t.module, role: t.role, state: t.state, progress: t.progress,
    dependsOn: t.dependsOn, needs: t.needs, rules: t.rules, inputs: t.inputs,
    sections: t.sections.map(s => ({ ref: ref + '#section/' + s.key, title: s.title, kind: s.kind })),
    checks: Object.keys(t.checks ?? {}).map(k => ({ ref: ref + '#' + k, status: observation(project, t, k).status })),
    sources: t.sources?.map(s => ({ ...s, current: project.assets.get(s.path)?.hash === s.sha256 })),
    usedAsRuleBy: users, neededBy: blocked, issues: project.issues.filter(i => i.path === t.path).map(i => i.error) }
}

export function read(project, ref) {
  if (isAsset(ref)) {
    const asset = project.assets.get(ref)
    if (!asset || !/\.(md|txt|json)$/i.test(ref)) throw new Error('Unknown asset or unsupported text format.')
    return { text: original(project, asset), hash: asset.hash }
  }
  const [id, sub, ...extra] = ref.split('#')
  const t = project.topics.get(id)
  if (!t || extra.length) throw new Error('Unknown or conflicting reference.')
  const text = original(project, t)
  if (sub === undefined) return { path: t.path, hash: t.hash, text }
  if (sub === 'work/progress' && t.role === 'requirement')
    return { hash: t.hash, text: JSON.stringify({ title: t.title, state: t.state, progress: t.progress }) }
  if (sub.startsWith('section/')) {
    const section = t.sections.find(s => s.key === sub.slice(8))
    if (section) return { hash: t.hash, line: section.line, text: text.slice(t.bodyStart + section.start, t.bodyStart + section.end) }
  } else if (Object.hasOwn(t.checks ?? {}, sub)) {
    const check = t.checks[sub]
    return { hash: t.hash, ...observation(project, t, sub), text: JSON.stringify(check) }
  }
  throw new Error('Unknown check or Section. Read the parent Topic for the original text.')
}

export function versionOf(result) {
  return sha(JSON.stringify(result))
}

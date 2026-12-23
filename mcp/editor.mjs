// Note: .agents/notes/distribution/module.md
import { randomUUID } from 'node:crypto'
import { closeSync, fsyncSync, linkSync, openSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { bytes, directory, fileInfo, isAsset, knowledge, markdownLimit, original, parts, sha } from './files.mjs'
import { references, topic, withProgress, withProof } from './topic.mjs'
import { observation } from './checks.mjs'

function precondition(project, path, expectedHash) {
  const stat = fileInfo(project.root, path)
  const current = stat && sha(bytes(project.root, path))
  if (current !== (expectedHash ?? null)) throw new Error('Source changed or path exists. Read current files before retrying.')
  return stat
}

function checkProposal(project, change, access, module) {
  const { path, text, expectedHash } = change
  const stat = precondition(project, path, expectedHash)
  if (isAsset(path)) {
    if (access === 'capture' || stat) throw new Error('Original assets are append-only. Choose a new version path.')
    return
  }
  const proposed = topic(path, text)
  if (proposed.issues.length) throw new Error(proposed.issues[0])
  const current = project.topics.get(proposed.id)
  if (stat && current?.path !== path) throw new Error('Updates must keep the original Topic ID and path.')
  if (!stat && project.paths.has(proposed.id))
    throw new Error('Topic ID already exists.')
  if (current?.role === 'idea' && proposed.role === 'requirement') {
    const lostSection = current.sections.some(a => !proposed.sections.some(b => a.key === b.key && a.kind === b.kind))
    const lostSource = current.sources?.some(a => !proposed.sources?.some(b => a.path === b.path && a.sha256 === b.sha256))
    if (lostSection || lostSource) throw new Error('Keep existing sources and Section keys when promoting an idea.')
  }
  if (access === 'capture') {
    const owner = project.topics.get(module)
    if (stat || owner?.role !== 'module' || owner.state !== 'confirmed' || posix.dirname(path) !== posix.dirname(owner.path) ||
      !(proposed.role === 'idea' && proposed.state === 'draft' || proposed.role === 'decision' && proposed.state === 'confirmed'))
      throw new Error('Capture allows a new draft idea or confirmed decision directly inside the selected module.')
  }
  for (const ref of references(proposed).filter(r => isAsset(r.path))) {
    if (project.assets.get(ref.path)?.hash !== ref.sha256) throw new Error('Missing or changed asset: ' + ref.path)
  }
  for (const id of proposed.dependsOn ?? []) {
    const target = project.topics.get(id)
    if (id === proposed.id || target?.role !== 'module' || target.state !== 'confirmed') throw new Error('Invalid dependency: ' + id)
  }
  for (const [key, check] of Object.entries(proposed.checks ?? {})) {
    if (!check.proof || JSON.stringify(check.proof) === JSON.stringify(current?.checks?.[key]?.proof)) continue
    const result = observation(project, proposed, key)
    if (!['pass', 'fail'].includes(result.status)) throw new Error('Unverified or stale evidence: ' + key)
  }
}

// Serialize independent MCP writers. The temporary file is on the same filesystem as the destination.
function commit(index, plan, access, module) {
  const { root, path, text, expectedHash } = plan
  const home = directory(root, knowledge, true)
  const lock = join(home, '.weave.lock')
  const held = openSync(lock, 'wx', 0o600)
  let temp
  try {
    const project = index.scan()
    if (project.version !== plan.version) throw new Error('Preview expired. Check project changes and preview again.')
    checkProposal(project, plan, access, module)
    const dir = directory(root, posix.dirname(path), true)
    const prior = precondition(project, path, expectedHash)
    const name = join(dir, '.weave-' + randomUUID())
    const fd = openSync(name, 'wx', prior ? Number(prior.mode & 0o777n) : 0o600)
    temp = name
    try { writeFileSync(fd, text); fsyncSync(fd) } finally { closeSync(fd) }
    precondition(project, path, expectedHash)
    if (prior) { renameSync(temp, join(root, path)); temp = undefined }
    else linkSync(temp, join(root, path)) // atomic create with no replacement
  } finally {
    try { if (temp) unlinkSync(temp) } finally { closeSync(held); unlinkSync(lock) }
  }
}

export function editor(index, access, module) {
  const reads = new Map(), checks = new Map(), plans = new Map()
  let queried
  return {
    queried(version) { queried = version },
    read(path, hash) { reads.set(path, hash) },
    checked(ref, path, { hash, basis }) { checks.set(ref, { path, hash, basis }) },
    prepare(project, input, tool) {
      let { path, text, expectedHash } = input
      const { ref, method, result, progress } = input
      if (progress) {
        const t = project.topics.get(ref)
        if (access !== 'read-write' || t?.role !== 'requirement' || t.state === 'retired' ||
            Object.keys(input).some(key => !['ref', 'progress'].includes(key)))
          throw new Error('Use only ref and progress on a writable requirement.')
        if (reads.get(t.path + '#work/progress') !== t.hash)
          throw new Error('Read current id#work/progress before updating progress.')
        path = t.path
        expectedHash = t.hash
        text = withProgress(original(project, t), progress)
      } else if (ref || method || result || access === 'evidence') {
        if (access !== 'read-write' && access !== 'evidence') throw new Error('Updating a check requires read-write access.')
        if (!ref || !method?.trim() || !result || path || text !== undefined || expectedHash)
          throw new Error('Use only ref, method and result for check evidence.')
        const receipt = checks.get(ref)
        const [id, key] = ref.split('#')
        const t = project.topics.get(id)
        if (!receipt || !t || receipt.path !== t.path || receipt.hash !== t.hash)
          throw new Error('Read the current id#check on this connection before testing.')
        const { basis } = observation(project, t, key)
        if (!basis || basis !== receipt.basis) throw new Error('Inputs changed. Read the check and verify again.')
        path = t.path
        expectedHash = t.hash
        text = withProof(original(project, t), key, { basis, method, result })
      } else if (expectedHash && reads.get(path) !== expectedHash) {
        throw new Error('Read the complete current Topic on this connection first.')
      }
      parts(path)
      if (!path.startsWith(knowledge + '/') || !(isAsset(path) ? /\.(md|txt|json)$/.test(path) : path.endsWith('.md')))
        throw new Error('Use a Topic .md or an assets/ text file below ' + knowledge + '/.')
      if (!text || text.includes('\0') || !text.isWellFormed() || Buffer.byteLength(text) > markdownLimit) throw new Error('Invalid or oversized text.')
      if (access === 'capture' && queried !== project.version) throw new Error('Search the selected module before capture.')
      const hash = sha(text)
      if (isAsset(path)) {
        if (access === 'capture') throw new Error('Capture does not archive assets.')
        const previous = [...project.assets.values()].find(a => a.hash === hash)
        if (previous) return { status: 'reused', path: previous.path, sha256: hash }
      }
      const field = progress ? path + '#work/progress' : ref
      const plan = { path, text, hash, expectedHash, field, version: project.version, root: project.root, tool }
      checkProposal(project, plan, access, module)
      if (expectedHash === hash) return { status: 'unchanged', path, hash }
      const previewId = randomUUID()
      if (plans.size >= 8) plans.delete(plans.keys().next().value)
      plans.set(previewId, plan)
      const old = expectedHash ? bytes(project.root, path).toString('utf8') : ''
      const before = old.split('\n'), after = text.split('\n')
      let first = 0, last = 0
      while (first < Math.min(before.length, after.length) && before[first] === after[first]) first++
      while (last < Math.min(before.length, after.length) - first && before.at(-1 - last) === after.at(-1 - last)) last++
      const excerpt = lines => lines.slice(first, lines.length - last).join('\n')
      plan.diff = { firstLine: first + 1, before: excerpt(before), after: excerpt(after) }
      return { status: 'preview', previewId, path, hash, ...plan.diff }
    },
    diff(project, id) {
      const plan = plans.get(id)
      if (!plan || plan.version !== project.version) throw new Error('Unknown or stale preview.')
      return plan.diff
    },
    apply(id, tool, path) {
      const plan = plans.get(id)
      if (!plan || plan.tool !== tool || plan.path !== path) throw new Error('Unknown preview on this connection for this path.')
      plans.delete(id)
      commit(index, plan, access, module)
      reads.delete(path)
      // withProof and withProgress preserve every other field. Carry forward only
      // this connection's reads of those fields from the exact previous revision.
      // Each proof still needs a fresh preview and a matching live input basis.
      const untouched = (key, hash) => plan.field && key !== plan.field && hash === plan.expectedHash
      const progress = path + '#work/progress'
      if (untouched(progress, reads.get(progress))) reads.set(progress, plan.hash)
      else reads.delete(progress)
      for (const [ref, receipt] of checks) {
        if (receipt.path !== path) continue
        if (untouched(ref, receipt.hash)) receipt.hash = plan.hash
        else checks.delete(ref)
      }
      queried = undefined
      return { status: 'applied', path, hash: plan.hash }
    },
  }
}

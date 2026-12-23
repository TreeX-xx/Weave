// Note: .agents/notes/distribution/module.md
import { bytes, decode, sha } from './files.mjs'

function basis(project, topic, key) {
  const check = topic.checks[key]
  const rules = new Map(), visiting = new Set([topic.id])
  const inputs = new Set([...(topic.inputs ?? []), ...(check.inputs ?? [])])
  function add(id) {
    const rule = project.topics.get(id)
    if (visiting.has(id) || rule?.state !== 'confirmed' || !rule.bodyHash) throw new Error('Check rule ' + id)
    if (rules.has(id)) return
    visiting.add(id)
    for (const next of rule.rules ?? []) add(next)
    visiting.delete(id)
    for (const file of rule.inputs ?? []) inputs.add(file)
    rules.set(id, rule.bodyHash)
  }
  for (const id of [...(topic.rules ?? []), ...(check.rules ?? [])]) add(id)
  const constraints = [...rules.keys()].sort().map(id => [id, rules.get(id)])
  const versions = [...inputs].sort().map(path => [path, sha(bytes(project.root, path))])
  return sha(JSON.stringify([1, topic.id, key, check.expect, constraints, versions]))
}

export function observation(project, topic, key) {
  if (topic.state !== 'confirmed') return { status: topic.state }
  const { proof } = topic.checks[key]
  try {
    const digest = basis(project, topic, key)
    if (!proof) return { status: 'untested', basis: digest }
    if (digest !== proof.basis) return { status: 'stale', basis: digest }
    let result = proof.result
    if (proof.report) {
      const { path, sha256, at } = proof.report
      const report = bytes(project.root, path)
      if (sha(report) !== sha256) throw new Error('Report changed.')
      result = JSON.parse(decode(report)).cases?.[at]?.result
    }
    return { status: ['pass', 'fail'].includes(result) ? result : 'unknown', basis: digest }
  } catch { return { status: 'unknown' } }
}

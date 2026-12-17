// Note: .agents/notes/distribution/module.md
import { sha } from './files.mjs'
import { observation } from './checks.mjs'
import { read } from './query.mjs'

export const blueprintIndex = 'weave://blueprint/index'
const sourcePrefix = 'weave://blueprint/source/'

// Only the workbench requests this projection. No Markdown bodies or search tokens enter the index response.
export function blueprintResource({ index, edits }, uri, access) {
  const project = index.scan()
  if (uri.startsWith(sourcePrefix)) {
    const ref = decodeURIComponent(uri.slice(sourcePrefix.length))
    const result = read(project, ref)
    if (result.path) edits.read(result.path, result.hash)
    return { ref, ...result }
  }
  if (uri !== blueprintIndex) throw new Error('Unknown Blueprint resource.')
  const topics = []
  for (const t of project.topics.values()) {
    const { id, title, path, hash, role, state, progress, module, dependsOn, needs, rules, inputs, sources } = t
    const checks = Object.entries(t.checks ?? {}).map(([key, check]) => ({
      key, expect: check.expect, rules: check.rules, inputs: check.inputs,
      status: observation(project, t, key).status, proof: check.proof,
    }))
    topics.push({ id, title, path, hash, role, state, progress, module, dependsOn, needs, rules, inputs, sources,
      sections: t.sections.map(({ key, title, kind, line }) => ({ key, title, kind, line })), checks })
  }
  const assets = [...project.assets.values()].map(({ path, hash, module, users }) => ({ path, hash, module, users }))
  const snapshot = { schema: 'weave/blueprint/1', writable: access === 'read-write', topics, assets, issues: project.issues }
  return { ...snapshot, revision: sha(JSON.stringify(snapshot)) }
}

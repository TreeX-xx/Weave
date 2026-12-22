// Note: .agents/notes/distribution/module.md
import { z } from 'zod'
import { blueprintResource } from './blueprint.mjs'
import { RootsListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js'
import { createIndex } from './index.mjs'
import { editor } from './editor.mjs'
import { context, read, search, summary, versionOf } from './query.mjs'
import { workspace, knowledge } from './files.mjs'
import { pages, tokens } from './pages.mjs'

const field = z.string().refine(value => value.length > 0 && value.length <= 512, 'Expected 1–512 characters.')
const base = { workspacePath: z.string().min(1).optional() }
const cursor = field.optional()
const tools = [
  ['list', '合并关键词查摘要。file 按路径查需求。', {
    query: field.optional(), module: field.optional(), file: field.optional(),
    view: z.enum(['topics', 'requirements', 'ideas', 'modules', 'architecture', 'decisions', 'assets', 'retired', 'issues']).optional(), cursor,
  }],
  ['read', '按需读 id、id#section/键、id#条件、id#work/progress 或资料。cursor=next 续读。', { ref: field, cursor }],
  ['context', '查主题归属、引用、章节和各项验证，或原件使用者。', { ref: field, cursor }],
  ['init', '用 name 预览项目入口。获准后只传 previewId 提交。', { name: field.optional(), previewId: field.optional() }],
  ['write', '进度先读 id#work/progress，用 ref=id、progress 更新。验收先读 id#条件并实测，传 ref、method、result。全文用 path、text，修改先读完传 expectedHash。核对获准后只用 path 和 previewId 提交。', {
    path: field.optional(), text: z.string().optional(), expectedHash: field.optional(), previewId: field.optional(),
    progress: z.object({ stage: z.enum(['active', 'done', 'paused', 'cancelled']), summary: z.string().min(1).max(160) }).strict().optional(),
    ref: field.optional(), method: field.optional(), result: z.enum(['pass', 'fail']).optional(),
  }],
]

export function noteTools(server) {
  const access = process.env.WEAVE_NOTE_ROLE === 'worker' ? 'read-only' : process.env.WEAVE_NOTE_ACCESS ?? 'read-write'
  if (!['read-only', 'read-write', 'capture', 'evidence'].includes(access)) throw new Error('Unknown WEAVE_NOTE_ACCESS.')
  const evidenceOnly = access === 'evidence'
  if (evidenceOnly && !process.env.WEAVE_WORKSPACE_ROOT) throw new Error('Evidence requires a fixed WEAVE_WORKSPACE_ROOT.')
  const scope = process.env.WEAVE_MODULE
  if (access === 'capture' && !scope) throw new Error('Capture requires WEAVE_MODULE.')
  // A switch or revocation invalidates every old read receipt, cursor and pending preview.
  let current
  function revoke() {
    current?.index.close()
    current = undefined
  }
  server.setNotificationHandler(RootsListChangedNotificationSchema, revoke)
  function session(root) {
    if (current?.root !== root) {
      revoke()
      const index = createIndex(root)
      current = { root, index, edits: editor(index, access, scope), page: pages() }
    }
    return current
  }
  function run(op, root, input) {
    const { index, edits, page } = session(root)
    if (op === 'init' || op === 'write') {
      const path = op === 'init' ? knowledge + '/module.md' : input.path
      if (input.previewId) {
        if (Object.keys(input).some(k => k !== 'previewId' && k !== 'path'))
          throw new Error('Do not change an approved preview.')
        return edits.apply(input.previewId, op, path)
      }
      if (op === 'init' && (!input.name?.trim() || /[\r\n]/.test(input.name))) throw new Error('Provide a project name.')
      const change = op === 'init'
        ? { path, text: '---\nid: project\nrole: module\nstate: confirmed\n---\n# ' + input.name.trim() + '\n' }
        : input
      const preview = edits.prepare(index.scan(), change, op)
      if (preview.status !== 'preview') return preview
      const { before, after, ...meta } = preview
      if (input.ref && before.length + after.length <= 512 && tokens({ ...preview, truncated: false }) <= 200)
        return { ...preview, truncated: false }
      const clip = s => Array.from(s.slice(0, 161)).slice(0, 80).join('')
      const truncated = before !== clip(before) || after !== clip(after)
      return { ...meta, before: clip(before), after: clip(after), truncated, fullDiff: truncated ? 'preview/' + meta.previewId : undefined }
    }
    const project = index.scan()
    const { ref, cursor, ...params } = input
    if (op === 'list') {
      if (scope && !params.module && (params.query || params.file) && project.topics.has(scope)) params.module = scope
      const rows = search(project, params)
      const binding = JSON.stringify([op, project.version, params])
      const response = page.list(binding, cursor, rows, (row, detailed) => summary(project, row, detailed), project.issues.length)
      if (params.query?.trim() && (!scope || params.module === scope)) edits.queried(project.version)
      return response
    }
    if (op === 'context') {
      const info = context(project, ref)
      return page.text(JSON.stringify([op, ref, versionOf(info)]), cursor, {}, JSON.stringify(info))
    }
    if (ref.startsWith('preview/')) {
      const diff = edits.diff(project, ref.slice(8))
      return page.text(JSON.stringify([op, ref, project.version]), cursor, {}, JSON.stringify(diff))
    }
    const result = read(project, ref)
    const { text, ...meta } = result
    const response = page.text(JSON.stringify([op, ref, versionOf(result)]), cursor, meta, text)
    if (result.path && !response.next) edits.read(result.path, result.hash)
    if (ref.endsWith('#work/progress') && !response.next) {
      const owner = project.topics.get(ref.split('#')[0])
      edits.read(owner.path + '#work/progress', result.hash)
    }
    if (result.basis && !response.next) edits.checked(ref, project.topics.get(ref.split('#')[0]).path, result)
    return response
  }
  const definitions = tools.flatMap(([op, description, fields]) => {
    const mutation = op === 'init' || op === 'write'
    if (mutation && (access === 'read-only' || op === 'init' && access !== 'read-write')) return []
    if (op === 'write' && access === 'capture') {
      const { progress, ...writable } = fields
      fields = writable
      description = '只在指定模块新增想法草稿或已确认决策，先查重。'
    }
    if (op === 'write' && evidenceOnly) {
      description = '本项目已授权自动记录开发任务的实测结果。先读 id#条件再实测，用 ref、method、result 预览。核对后直接用 path 和 previewId 提交并读回。只讨论或拒绝保存时不写。'
      const { path, previewId, ref, method, result } = fields
      fields = { path, previewId, ref, method, result }
    }
    const parameters = z.object({ ...base, ...fields }).strict()
    return [{
      name: op === 'read' ? 'weave_get' : 'weave_' + op, description, parameters, mutation,
      async call({ workspacePath, ...input }, signal) {
        let root
        try { root = await workspace(server, workspacePath, signal) }
        catch (e) { revoke(); throw e }
        signal.throwIfAborted()
        return run(op, root, input)
      },
    }]
  })
  const workbench = process.env.WEAVE_BLUEPRINT === '1' && process.env.WEAVE_WORKSPACE_ROOT
    ? async (uri, signal) => {
      const root = await workspace(server, undefined, signal)
      signal.throwIfAborted()
      return blueprintResource(session(root), uri, access)
    } : undefined
  return { definitions, workbench }
}

// Note: .agents/notes/distribution/module.md
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { realpath, mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile, rename, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { createIndex } from './index.mjs'
import { sha } from './files.mjs'
import { pages, tokens } from './pages.mjs'
import { topic } from './topic.mjs'
import { search } from './query.mjs'

const tree = '.weave/'
const entry = join(import.meta.dirname, 'dist/weave-mcp.cjs')
const markdown = (fields, body) => '---\n' + fields + '\n---\n# ' + body + '\n'
const mod = id => markdown('id: ' + id + '\nrole: module\nstate: confirmed', id)
const idea = markdown('id: center\nrole: idea', '窄窗口自动居中\n\n等有 17 份有效录屏后再评估。')
const file = tree + 'nav/center.md'

async function setup(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'weave-')))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'project')
  await mkdir(root)
  async function put(path, data) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), data)
  }
  async function connect(env = {}, roots) {
    const client = new Client({ name: 'check', version: '1' }, { capabilities: roots ? { roots: {} } : {} })
    if (roots) client.setRequestHandler(ListRootsRequestSchema, () => ({ roots: roots.map(r => ({ uri: pathToFileURL(r).href })) }))
    const transport = new StdioClientTransport({ command: process.execPath, args: [entry], cwd: root, env, stderr: 'pipe' })
    await client.connect(transport)
    t.after(() => client.close())
    async function call(op, args = {}) {
      const name = op === 'rule' ? 'weave_read' : op === 'read' ? 'weave_get' : 'weave_' + op
      const res = await client.callTool({ name, arguments: args })
      const text = res.content[0].text
      if (res.isError) throw new Error(text)
      const result = JSON.parse(text)
      if (['read', 'rule', 'context', 'list'].includes(op)) assert(tokens(result) <= (op === 'list' ? 512 : 2048))
      return result
    }
    async function all(ref, op = 'read') {
      let page = await call(op, { ref }), text = page.text
      while (page.next) {
        page = await call(op, { ref, cursor: page.next })
        text += page.text
      }
      return { ...page, text }
    }
    async function save(path, text, expectedHash) {
      const p = await call('write', { path, text, expectedHash })
      if (p.status !== 'preview') return p
      return call('write', { path, previewId: p.previewId })
    }
    return { client, call, all, save }
  }
  return { dir, root, put, connect }
}

test('legacy launch restrictions never silently fall back to read-write', async t => {
  const { root, connect } = await setup(t)
  for (const env of [{ WORKFLOWX_NOTE_ACCESS: 'read-only' }, { WORKFLOWX_NOTE_ROLE: 'worker' }, { WORKFLOWX_WORKSPACE_ROOT: root }]) {
    await assert.rejects(connect(env), /connection closed/i)
  }
})

test('standalone MCP discovers concise methods without mode commands or project setup', async t => {
  const { root, connect } = await setup(t)
  const { client, call } = await connect()
  const instructions = client.getInstructions()
  assert.match(instructions, /主动发散/)
  assert.match(instructions, /最小完整改动/)
  assert.doesNotMatch(instructions, /\bx(do|del|flow|arch|status)\b|Task/)
  const definitions = (await client.listTools()).tools
  assert.equal(client.getServerVersion().name, 'weave')
  assert.deepEqual(definitions.map(t => t.name).sort(), ['weave_context', 'weave_get', 'weave_init', 'weave_list', 'weave_read', 'weave_write'])
  assert((await client.listResources()).resources.every(r => r.uri.startsWith('weave://rules/')))
  const core = definitions.filter(t => ['weave_read', 'weave_list', 'weave_get'].includes(t.name))
    .map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))
  assert.equal(core.length, 3)
  assert.doesNotMatch(JSON.stringify(core), /"[$]ref"/)
  assert(tokens(instructions) + tokens(core) <= 400)
  const { resources } = await client.listResources()
  assert.deepEqual((await call('rule', { resource: 'list' })).resources, resources.map(r => r.name))
  const methods = ['socratesX', 'engineeringX']
  for (const name of methods) {
    assert(instructions.includes(name), 'Initialization must identify ' + name)
    assert(core.find(t => t.name === 'weave_read').description.includes(name), 'Tool-only discovery of ' + name)
    assert(resources.some(r => r.name === name))
    assert(!instructions.includes('# ' + name), 'No full method at initialization')
  }
  for (const { uri, name } of resources) {
    const original = (await client.readResource({ uri })).contents[0].text
    let cursor, text = ''
    do {
      const r = await call('rule', { resource: name, cursor })
      if (methods.includes(name)) {
        assert.equal(r.next, undefined, name + ' must include its final checks on the first page')
        assert(tokens(r) <= 200)
      }
      text += r.text
      cursor = r.next
    } while (cursor)
    assert.equal(text, original)
  }
  await assert.rejects(call('rule', { resource: 'xstatus' }), /Unknown/)
  await assert.rejects(client.readResource({ uri: 'weave://rules/../../outside' }))
  assert.deepEqual((await call('list')).items, [])
  assert.deepEqual(await readdir(root), [])
  const preview = await call('init', { name: 'Example' })
  assert.deepEqual(await readdir(root), [])
  assert.equal((await call('init', { previewId: preview.previewId })).status, 'applied')
  assert.equal((await call('list', { view: 'modules' })).items[0].ref, 'project')
  assert.deepEqual(await readdir(root), ['.weave'])
  assert.deepEqual(await readdir(join(root, '.weave')), ['module.md'])
})

test('only .weave owns project knowledge, including in projects with other agent files', async t => {
  const { root, put, connect } = await setup(t)
  const other = ['.agents', 'knowledge', 'module.md'].join('/')
  await put(other, mod('project'))
  const { call, save } = await connect()
  assert.deepEqual((await call('list')).items, [])
  await assert.rejects(call('read', { ref: 'project' }), /Unknown/)
  await assert.rejects(save(other, mod('other')), /Invalid project path/)
  const { previewId } = await call('init', { name: 'Real project' })
  assert.equal((await call('init', { previewId })).path, tree + 'module.md')
  assert.equal((await call('list')).items[0].title, 'Real project')
  assert.equal(await readFile(join(root, other), 'utf8'), mod('project'))
  assert.deepEqual(await readdir(join(root, '.agents')), ['knowledge'])
  await rename(join(root, '.weave'), join(root, 'unrelated'))
  await symlink(join(root, 'unrelated'), join(root, '.weave'))
  await assert.rejects(call('list'), /Unsafe directory/)
  await assert.rejects(save(file, idea), /Unsafe directory/)
})

test('read a mixed Topic, preserve Markdown and address only real root-level Sections', async t => {
  const { put, connect } = await setup(t)
  const body = ['返回', '## 设计', '<!-- weave: architecture id=where -->', '', '返回时恢复视口。',
    '### 子标题', '~~~', '## 伪标题', '<!-- weave: decision id=bad -->', '~~~',
    '> ## 引用', '> <!-- weave: architecture id=quoted -->', '## 取舍', '<!-- weave: decision id=why -->', '', '保持原位置。']
  const text = markdown('id: back\nrole: requirement\nstate: confirmed', body.join('\n')).replaceAll('\n', '\r\n')
  await put(tree + 'module.md', mod('project'))
  await put(tree + 'nav/module.md', mod('nav'))
  await put(tree + 'nav/group/back.md', text)
  const { call, all } = await connect()
  for (const [view, ref] of [['architecture', 'back#section/where'], ['decisions', 'back#section/why'], ['requirements', 'back']]) {
    const items = (await call('list', { view })).items
    assert.deepEqual(items.map(i => i.ref), [ref])
    assert.equal(items[0].module, 'nav')
  }
  assert.equal(JSON.parse((await all('nav', 'context')).text).module, 'project')
  assert.equal((await all('back')).text, text)
  const design = await all('back#section/where')
  assert.equal(design.text, text.slice(text.indexOf('## 设计'), text.indexOf('## 取舍')))
  assert.equal(design.line, 7)
  await assert.rejects(call('read', { ref: 'back#section/bad' }), /Unknown/)
  await put(tree + 'nav/group/back.md', text.replace('id=why', 'id=where'))
  assert.match((await call('list', { view: 'issues' })).items[0].title, /Duplicate/)
  await assert.rejects(call('read', { ref: 'back#section/where' }))
  assert.match((await all('back')).text, /保持原位置/)
})

test('assets are never topics, reuse identical bytes across modules and preserve old versions', async t => {
  const { put, root, connect } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  await put(tree + 'other/module.md', mod('other'))
  const path = tree + 'nav/assets/docs/module.md'
  const { call, all, save } = await connect()
  const raw = mod('pretend')
  const asset = await save(path, raw)
  assert.equal(asset.hash, sha(raw))
  assert.deepEqual(await save(tree + 'other/assets/same.md', raw), { status: 'reused', path, sha256: sha(raw) })
  await assert.rejects(save(path, 'replacement'), /exists/)
  await assert.rejects(save(tree + 'nav/assets/bad.js', 'bad'))
  assert.equal((await call('list', { view: 'modules' })).items.length, 2)
  assert.equal((await all(path)).text, raw)
  const linked = markdown('id: other-doc\nsources:\n  - path: ' + path + '\n    sha256: ' + asset.hash, '引用')
  await save(tree + 'other/use.md', linked)
  const assets = (await call('list', { view: 'assets', module: 'other' })).items
  assert.equal(assets.length, 1)
  assert.equal(assets[0].module, 'nav')
  assert.deepEqual(JSON.parse((await all(path, 'context')).text).users, ['other-doc'])
  await writeFile(join(root, path), 'other')
  assert.equal(JSON.parse((await all('other-doc', 'context')).text).sources[0].current, false)
  await assert.rejects(call('read', { ref: '../outside' }))
})

test('idea becomes a requirement in place, on the reading connection only, with no-op and conflict protection', async t => {
  const { root, put, connect } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  const a = await connect(), b = await connect()
  const created = await a.save(file, idea)
  assert.equal((await b.call('list', { view: 'ideas', query: '窄窗口' })).items[0].ref, 'center')
  const adopted = idea.replace('role: idea', 'role: requirement\nstate: confirmed')
  await assert.rejects(b.save(file, adopted, created.hash), /Read/)
  const { hash } = await b.all('center')
  const before = await stat(join(root, file), { bigint: true })
  assert.equal((await b.save(file, idea, hash)).status, 'unchanged')
  assert.equal((await stat(join(root, file), { bigint: true })).mtimeNs, before.mtimeNs)
  await assert.rejects(b.save(file, idea.replace('center', 'new-id'), hash), /original Topic ID/)
  await assert.rejects(a.save(tree + 'duplicate.md', idea), /already exists/)
  const p = await b.call('write', { path: file, text: adopted, expectedHash: hash })
  assert.equal(await readFile(join(root, file), 'utf8'), idea)
  await assert.rejects(a.call('write', { path: file, previewId: p.previewId }), /Unknown preview/)
  await put(file, idea + '外部变化\n')
  await assert.rejects(b.call('write', { path: file, previewId: p.previewId }), /expired/)
  assert.match((await a.all('center')).text, /外部变化/)
  const update = await a.call('write', { path: file, text: adopted + '原文'.repeat(250), expectedHash: sha(idea + '外部变化\n') })
  assert.equal(update.truncated, true)
  assert(JSON.parse((await a.all(update.fullDiff)).text).after.includes('原文'.repeat(250)))
  await assert.rejects(b.all(update.fullDiff), /unknown|stale/i)
  const applied = await a.save(file, adopted, sha(idea + '外部变化\n'))
  assert.equal(applied.status, 'applied')
  assert.deepEqual((await b.call('list', { view: 'ideas' })).items, [])
  assert.equal((await b.call('list', { view: 'requirements' })).items[0].ref, 'center')
  await b.client.close()
  const fresh = await connect()
  assert.equal((await fresh.all('center')).text, adopted)
})

test('proof freshness is per check, unrelated prose does not invalidate a result', async t => {
  const { put, connect } = await setup(t)
  const path = tree + 'nav/restore.md'
  await put(tree + 'nav/module.md', mod('nav'))
  const rule = markdown('id: policy\nrole: decision\nstate: confirmed', '规则\n\n检查设备授权。')
  await put(tree + 'nav/policy.md', rule)
  await put('src/control.js', 'v1')
  const before = markdown('id: restore\nrole: requirement\nstate: confirmed\nchecks:\n  valid:\n    expect: 恢复\n    rules: [policy]\n    inputs: [src/control.js]\n  revoked:\n    expect: 重新登录', '重连')
  await put(path, before)
  const { all, save } = await connect()
  const check = () => all('restore#valid')
  const { status, basis } = await check()
  assert.equal(status, 'untested')
  const report = JSON.stringify({ cases: { core: { result: 'pass' } } })
  const asset = tree + 'nav/assets/report.json'
  await put(asset, report)
  const proof = '    proof:\n      basis: ' + basis + '\n      report: { path: ' + asset + ', sha256: ' + sha(report) + ', at: core }'
  const text = before.replace('  revoked:', proof + '\n  revoked:')
  await save(path, text, (await all('restore')).hash)
  assert.equal((await check()).status, 'pass')
  await put(path, text + '无关背景\n')
  assert.equal((await check()).status, 'pass')
  await put(asset, '{}')
  assert.equal((await check()).status, 'unknown')
  await put(asset, report)
  await put('src/control.js', 'v2')
  assert.equal((await check()).status, 'stale')
  assert.equal((await all('restore#revoked')).status, 'untested')
  await put('src/control.js', 'v1')
  await put(tree + 'nav/policy.md', rule + '另有规则\n')
  assert.equal((await check()).status, 'stale')
  await put(tree + 'nav/policy.md', rule.replace('state: confirmed', 'state: confirmed\nrules: [policy]'))
  assert.equal((await check()).status, 'unknown')
})

test('a fresh session discovers and records a missing check without rewriting the Topic', async t => {
  const { root, put, connect } = await setup(t)
  const path = tree + 'network/reconnect.md'
  await put(tree + 'network/module.md', mod('network'))
  await put('src/reconnect.js', 'v1')
  const header = ['id: reconnect', 'role: requirement', 'state: confirmed', 'inputs: [src/reconnect.js]', 'checks:',
    '  resume: {expect: "恢复"} # keep the inline check', '  revoked:', '    expect: 重新配对 # keep this comment']
  const raw = '\uFEFF' + markdown(header.join('\n'), '弱网重连\n\n保留说明。').replaceAll('\n', '\r\n')
  await put(path, raw)
  const a = await connect()
  const resume = { ref: 'reconnect#resume', method: 'run "valid" # 1', result: 'pass' }
  const record = async (client, input) => {
    await client.all(input.ref)
    const plan = await client.call('write', input)
    assert.equal(plan.path, path)
    assert.equal(plan.status, 'preview')
    assert.equal((await client.call('write', { path, previewId: plan.previewId })).status, 'applied')
  }
  await record(a, resume)
  const first = await readFile(join(root, path), 'utf8')
  assert.equal(first.replace(/proof: \{.*?\}, /, ''), raw)
  const b = await connect()
  const ref = 'reconnect#revoked'
  const missing = { ref, method: 'run revoked', result: 'fail' }
  assert.equal((await b.call('list', { query: '弱网重连' })).items[0].untested, ref)
  const statuses = async client => JSON.parse((await client.all('reconnect', 'context')).text).checks.map(c => c.status)
  assert.deepEqual(await statuses(b), ['pass', 'untested'])
  await assert.rejects(b.call('write', missing), /Read the current/)
  await record(b, missing)
  assert.deepEqual(await statuses(b), ['pass', 'fail'])
  const corrected = { ...missing, result: 'pass' }
  await record(b, corrected)
  const c = await connect()
  assert.deepEqual(await statuses(c), ['pass', 'pass'])
  assert.equal((await c.call('list', { query: '弱网重连' })).items[0].untested, undefined)
  const final = await readFile(join(root, path), 'utf8')
  assert.equal(final.replace(/    proof:\r\n      basis: [a-f0-9]{64}\r\n      method: "run revoked"\r\n      result: pass\r\n/, ''), first)
  await c.all(ref)
  assert.equal((await c.call('write', corrected)).status, 'unchanged')
  await assert.rejects(c.save(path, final + 'extra', sha(final)), /complete current/)
  await put('src/reconnect.js', 'v2')
  assert.deepEqual(await statuses(c), ['stale', 'stale'])
})

test('keep sibling reads across our own proof and progress edits, never stale previews', async t => {
  const { put, connect } = await setup(t)
  const path = tree + 'net/back.md'
  await put(tree + 'net/module.md', mod('net'))
  await put('mobile.js', 'one')
  await put(path, markdown(['id: back', 'role: requirement', 'state: confirmed', 'inputs: [mobile.js]', 'checks:',
    '  resume: {expect: "恢复"}', '  revoked: {expect: "重新配对"}', '  retry: {expect: "稍后重试"}'].join('\n'), '断线'))
  const a = await connect(), b = await connect()
  const proof = key => ({ ref: 'back#' + key, method: 'node --test ' + key, result: 'pass' })
  const apply = async plan => a.call('write', { path, previewId: plan.previewId })
  for (const c of [a, b]) for (const key of ['resume', 'revoked', 'retry']) await c.all('back#' + key)
  const progress = { ref: 'back', progress: { stage: 'active', summary: '已实测前两项' } }
  await a.all('back#work/progress')
  await b.all('back#work/progress')
  const old = await a.call('write', proof('revoked'))
  await apply(await a.call('write', proof('resume')))
  await assert.rejects(apply(old), /expired/)
  await assert.rejects(a.call('write', proof('resume')), /Read the current/)
  await assert.rejects(b.call('write', proof('revoked')), /Read the current/)
  await apply(await a.call('write', proof('revoked')))
  await assert.rejects(b.call('write', progress), /Read current/)
  await apply(await a.call('write', progress))
  await assert.rejects(a.call('write', progress), /Read current/)
  const checks = JSON.parse((await a.all('back', 'context')).text).checks
  assert.deepEqual(checks.map(c => c.status), ['pass', 'pass', 'untested'])
  await put('mobile.js', 'two')
  await assert.rejects(a.call('write', proof('retry')), /Inputs changed/)
  // A second writer must not revive its own older reads by committing a fresh proof.
  await b.all('back#resume')
  const fresh = await b.call('write', proof('resume'))
  await b.call('write', { path, previewId: fresh.previewId })
  await assert.rejects(b.call('write', proof('retry')), /Read the current/)
})

test('reject evidence for stale, partially read or unauthorized checks, including changes after preview', async t => {
  const { root, put, connect } = await setup(t)
  const path = tree + 'nav/r.md'
  const file = join(root, path)
  await put(tree + 'nav/module.md', mod('nav'))
  await put('app.js', '1')
  const before = markdown('id: r\nstate: confirmed\ninputs: [app.js]\nchecks:\n  valid:\n    expect: ' + '恢复。'.repeat(1500), '重连')
  await put(path, before)
  const a = await connect()
  const ref = 'r#valid', input = { ref, method: 'test', result: 'pass' }
  assert.ok((await a.call('read', { ref })).next)
  await assert.rejects(a.call('write', input), /Read the current/)
  await a.all(ref)
  await assert.rejects(a.call('write', { ...input, text: before }), /only ref/)
  await assert.rejects(a.call('write', { ...input, result: 'unknown' }), /parameters/)
  await put('app.js', '2')
  await assert.rejects(a.call('write', input), /Inputs changed/)
  await a.all(ref)
  const { previewId, truncated, after } = await a.call('write', input)
  assert.equal(truncated, false)
  assert.match(after, /result: pass/)
  await assert.rejects(a.call('write', { previewId, path, ...input }), /approved preview/)
  await put('app.js', '3')
  await assert.rejects(a.call('write', { previewId, path }), /stale evidence/)
  assert.equal(await readFile(file, 'utf8'), before)
  await a.all(ref)
  await put(path, before + 'changed')
  await assert.rejects(a.call('write', input), /Read the current/)
  for (const access of ['capture', 'read-only']) {
    const client = await connect({ WEAVE_NOTE_ACCESS: access, WEAVE_MODULE: 'nav' })
    await client.all(ref)
    await assert.rejects(client.call('write', input), /access|unavailable/)
  }
  await put(path, before.replace('confirmed', 'draft'))
  await a.all(ref)
  await assert.rejects(a.call('write', input), /Read the current/)
})

test('a fixed project can authorize evidence without granting full writes or initialization', async t => {
  const { root, put, connect } = await setup(t)
  const path = tree + 'nav/r.md'
  const raw = markdown('id: reconnect\nstate: confirmed\nchecks:\n  valid: {expect: 恢复}', '重连')
  await put(tree + 'nav/module.md', mod('nav'))
  await put(path, raw)
  const env = { WEAVE_WORKSPACE_ROOT: root, WEAVE_NOTE_ACCESS: 'evidence' }
  const c = await connect(env)
  const { tools } = await c.client.listTools()
  const write = tools.find(tool => tool.name === 'weave_write')
  assert.match(write.description, /已授权/)
  assert(!Object.hasOwn(write.inputSchema.properties, 'text'))
  await assert.rejects(c.call('init', { name: 'x' }), /unavailable/)
  await assert.rejects(c.save(file, idea), /parameters/)
  await assert.rejects(c.save(tree + 'nav/assets/a.txt', 'a'), /parameters/)
  await assert.rejects(c.save(path, raw + 'change', (await c.all('reconnect')).hash), /parameters/)
  const ref = 'reconnect#valid'
  await c.all(ref)
  const plan = await c.call('write', { ref, method: 'test', result: 'pass' })
  assert.equal(await readFile(join(root, path), 'utf8'), raw)
  const other = await connect(env)
  await assert.rejects(other.call('write', { path, previewId: plan.previewId }), /preview/)
  await c.call('write', { path, previewId: plan.previewId })
  assert.equal((await other.all(ref)).status, 'pass')
  const worker = await connect({ ...env, WEAVE_NOTE_ROLE: 'worker' })
  assert((await worker.client.listTools()).tools.every(t => t.annotations.readOnlyHint))
})

test('authorization is enforced inside the service, including hidden operations and capture scope', async t => {
  const { root, put, connect } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  await put(tree + 'other/module.md', mod('other'))
  const ro = await connect({ WEAVE_NOTE_ACCESS: 'read-only' })
  assert((await ro.client.listTools()).tools.every(t => t.annotations.readOnlyHint))
  await assert.rejects(ro.save(file, idea), /unavailable/)
  await assert.rejects(ro.call('init', { name: 'x' }), /unavailable/)
  const c = await connect({ WEAVE_NOTE_ACCESS: 'capture', WEAVE_MODULE: 'nav' })
  await assert.rejects(c.save(file, idea), /Search/)
  await c.call('list', { query: '窄窗口' })
  await assert.rejects(c.save(tree + 'other/center.md', idea), /Capture/)
  await assert.rejects(c.save(file, idea.replace('idea', 'requirement')), /Capture/)
  await assert.rejects(c.save(tree + 'nav/assets/note.md', idea), /Capture/)
  assert.equal((await c.save(file, idea)).status, 'applied')
  await c.call('list', { query: '居中' })
  await assert.rejects(c.save(file, idea + '改动', (await c.all('center')).hash), /Capture/)
  await assert.rejects(c.call('init', { name: 'x' }), /unavailable/)
  assert.equal(await readFile(join(root, file), 'utf8'), idea)
})

test('worktree, client root revocation, path and symlink protection', async t => {
  const { dir, root, put, connect } = await setup(t)
  const other = join(dir, 'other')
  await mkdir(other)
  await put(tree + 'nav/module.md', mod('nav'))
  const roots = [root, other]
  const a = await connect({}, roots)
  await assert.rejects(a.call('list'), /authorized/)
  const p = await a.call('write', { workspacePath: root, path: file, text: idea })
  roots.shift()
  await assert.rejects(a.call('write', { workspacePath: root, path: file, previewId: p.previewId }), /authorized/)
  await assert.rejects(a.call('write', { path: file, previewId: p.previewId }), /preview/)
  roots.unshift(root)
  await assert.rejects(a.call('write', { workspacePath: root, path: file, previewId: p.previewId }), /preview/)
  const b = await connect()
  for (const path of ['../outside.md', '/tmp/x.md', tree + '../notes/x.md', tree + 'nav/./x.md', tree + 'nav\\outside.md',
    tree + '.git/config.md', tree + 'nav//x.md', tree + 'nav/x.md:foo']) await assert.rejects(b.save(path, idea))
  await symlink(other, join(root, tree, 'link'))
  await assert.rejects(b.call('list'), /Symlink/)
  await assert.rejects(b.save(tree + 'link/file.md', idea))
  assert.deepEqual(await readdir(other), [])
})

test('unbroken text stays bounded and a surrogate crossing the window survives pagination', () => {
  for (const text of ['恢复'.repeat(3000), 'a '.repeat(2047) + 'b🧩end']) {
    const pager = pages()
    let cursor, result = ''
    do {
      const page = pager.text('test', cursor, {}, text)
      assert(page.text.length > 0 && page.text.isWellFormed())
      assert(Buffer.byteLength(JSON.stringify(page)) <= 2048 || tokens(page) <= 2048)
      result += page.text
      cursor = page.next
    } while (cursor)
    assert.equal(result, text)
  }
})

test('ordinary topics and maintenance guidance fit a single page, with quotes for multiple hits', async t => {
  const { put, connect } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  const body = '恢复会话时检查连接。'.repeat(150)
  for (let i = 0; i < 3; i++) await put(tree + 'nav/n-' + i + '.md', markdown('id: n-' + i, '恢复会话\n\n' + body))
  const { call } = await connect()
  const hits = await call('list', { query: '恢复会话' })
  assert.equal(hits.items.length, 3)
  for (const hit of hits.items) assert.match(hit.quote, /恢复会话/)
  const topic = await call('read', { ref: 'n-0' })
  assert.equal(topic.next, undefined)
  assert.equal(topic.text, markdown('id: n-0', '恢复会话\n\n' + body))
  assert.equal((await call('rule', { resource: 'knowledge' })).next, undefined)
})

test('read and search pagination reject stale versions, cross references and partial-read updates', async t => {
  const { put, connect } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  for (let i = 0; i < 5; i++) await put(tree + 'nav/file-' + i + '.md', markdown('id: test-' + i, '窗口 ' + i))
  const long = idea + '🧩窗口'.repeat(1700)
  await put(file, long)
  const a = await connect()
  const page = await a.call('list', { query: '窗口' })
  assert.equal(page.items.length, 5)
  assert(page.next)
  await assert.rejects(a.call('list', { query: '别的', cursor: page.next }), /cursor/)
  const first = await a.call('read', { ref: 'center' })
  assert(first.next)
  await assert.rejects(a.save(file, idea, first.hash), /Read/)
  await assert.rejects(a.call('read', { ref: 'nav', cursor: first.next }), /cursor/)
  assert.equal((await a.all('center')).text, long)
  await put(file, idea)
  await assert.rejects(a.call('list', { query: '窗口', cursor: page.next }), /cursor/)
  await assert.rejects(a.call('read', { ref: 'center', cursor: first.next }), /cursor/)
  await assert.rejects(a.save(file, idea, first.hash), /changed/)
})

test('reject malformed headers and ambiguous identities while exposing readable Section issues', async t => {
  const { put, connect } = await setup(t)
  for (const fields of ['id: Bad', 'id: a\nid: b', 'id: a\nrole: task', 'id: a\nrole: idea\nstate: confirmed',
    'id: a\nrole: idea\nneeds: [b]', 'id: a\ndependsOn: [nav]', 'id: a\ninputs: [../source]',
    'id: a\nchecks: {bad: {expect: example, proof: {result: pass}}}', 'id: a\nrules: &alias [a]\nneeds: *alias']) {
    assert.throws(() => topic(file, markdown(fields, 'invalid')), fields)
  }
  await put(tree + 'nav/module.md', mod('nav'))
  await put(file, idea)
  await put(tree + 'another.md', idea)
  const a = await connect()
  await assert.rejects(a.call('read', { ref: 'center' }), /conflicting/)
  assert.match((await a.call('list', { view: 'issues' })).items[0].title, /Duplicate Topic/)
  await assert.rejects(a.save(tree + 'third.md', idea), /already exists/)
  await assert.rejects(a.save(tree + 'new.md', markdown('id: new', '未定位\n<!-- weave: decision id=bad -->')), /Section/)
})

test('a cold and warm 382-document index, cross-module ranking, file changes, moves, removal and cache rebuild', async t => {
  const { root, dir, put } = await setup(t)
  const cacheDir = join(dir, 'cache')
  await mkdir(cacheDir, { mode: 0o700 })
  const old = process.env.WEAVE_CACHE_DIR
  process.env.WEAVE_CACHE_DIR = cacheDir
  t.after(() => { if (old) process.env.WEAVE_CACHE_DIR = old; else delete process.env.WEAVE_CACHE_DIR })
  await put(tree + 'nav/module.md', mod('nav'))
  await put(tree + 'other/module.md', mod('other'))
  await put(file, idea)
  for (let i = 0; i < 379; i++) await put(tree + 'other/t' + i + '.md', markdown('id: other-' + i, '窗口布局 ' + i))
  let index = createIndex(root)
  const baseline = index.scan()
  assert.equal(baseline.topics.size, 382)
  assert.equal(baseline.stats.parsed, 382)
  assert.equal(search(baseline, { query: '窄窗口自动居中', module: 'other' })[0].ref, 'center')
  index.close()
  index = createIndex(root)
  assert.equal(index.scan().stats.hashed, 0)
  await put(file, idea.replace('17', '29'))
  const updated = index.scan()
  assert.equal(updated.stats.parsed, 1)
  assert.notEqual(updated.version, baseline.version)
  await rename(join(root, file), join(root, tree + 'other/moved.md'))
  const moved = index.scan()
  assert.equal(moved.topics.get('center').module, 'other')
  assert.equal(moved.stats.removed, 1)
  await unlink(join(root, tree + 'other/moved.md'))
  const deleted = index.scan()
  assert.equal(deleted.stats.removed, 1)
  assert.equal(deleted.topics.has('center'), false)
  index.close()
  await rm(cacheDir, { recursive: true })
  await mkdir(cacheDir, { mode: 0o700 })
  const rebuilt = createIndex(root)
  assert.equal(rebuilt.scan().version, deleted.version)
  rebuilt.close()
})

test('prioritize a verified short topic, keep global hits under a wrong scope and diagnose prerequisites separately', async t => {
  const { root, put } = await setup(t)
  await put(tree + 'nav/module.md', mod('nav'))
  await put(tree + 'other/module.md', mod('other'))
  await put(tree + 'nav/back.md', markdown('id: back\nrole: requirement\nstate: confirmed\nneeds: [zoom]', '画布\n\n打开视口，恢复原位置。'))
  await put(tree + 'nav/zoom.md', markdown('id: zoom\nrole: decision\nstate: confirmed\nneeds: [back]', '缩放'))
  const broad = Array.from({ length: 1000 }, (_, i) => 'entry-' + i).join(' ')
  await put(tree + 'other/plan.md', markdown('id: plan\nrole: requirement', '规划\n\n打开视口，恢复原位置。' + broad))
  const index = createIndex(root)
  const project = index.scan()
  assert(project.issues.some(issue => issue.error.includes('Cycle in needs')))
  assert.equal(search(project, { query: '打开视口恢复原位置', module: 'other' })[0].ref, 'back')
  assert.equal(search(project, { query: '缩' })[0].ref, 'zoom')
  assert.equal(search(project, { view: 'modules' }).length, 2)
  index.close()
})

test('Blueprint shares a scoped MCP index and edit receipts without widening the model tools', async t => {
  const { root, put, connect } = await setup(t)
  const path = tree + 'nav/return.md'
  const uri = 'weave://blueprint/index'
  const src = 'weave://blueprint/source/'
  await put(tree + 'nav/module.md', mod('nav'))
  const before = markdown('id: back\nrole: requirement\nstate: confirmed\ninputs: [src.js]\nchecks:\n  resume:\n    expect: 恢复', '返回画布\n\n## 设计\n<!-- weave: architecture id=where -->\n\n正文独有')
  await put(path, before)
  await put('src.js', '1')
  const plain = await connect()
  await assert.rejects(plain.client.readResource({ uri }))
  const config = { WEAVE_WORKSPACE_ROOT: root, WEAVE_BLUEPRINT: '1' }
  const reader = await connect({ ...config, WEAVE_NOTE_ACCESS: 'read-only' })
  const app = await connect(config)
  const fetch = async (connection, uri) => JSON.parse((await connection.client.readResource({ uri })).contents[0].text)
  const a = await fetch(app, uri)
  assert.equal(a.schema, 'weave/blueprint/1')
  assert.equal(a.writable, true)
  assert(!JSON.stringify(a).includes('正文独有'))
  const back = a.topics.find(t => t.id === 'back')
  assert.equal(back.module, 'nav')
  assert.equal(back.sections[0].kind, 'architecture')
  assert.equal(back.checks[0].status, 'untested')
  assert.equal((await fetch(reader, uri)).writable, false)
  const source = await fetch(app, src + 'back')
  assert.equal(source.text, before)
  await assert.rejects(fetch(reader, src + encodeURIComponent('../src.js')))
  await assert.rejects(reader.save(path, before, source.hash), /unavailable/)
  const after = before + '修改原文。\n'
  await app.save(path, after, source.hash)
  assert.equal((await plain.all('back')).text, after)
  const check = { ref: 'back#resume', method: 'test', result: 'pass' }
  await plain.all(check.ref)
  const preview = await plain.call('write', check)
  await plain.call('write', { path, previewId: preview.previewId })
  const b = await fetch(app, uri)
  await put('src.js', '2')
  const c = await fetch(app, uri)
  assert.notEqual(b.revision, c.revision)
  assert.equal(c.topics.find(t => t.id === 'back').checks[0].status, 'stale')
})

test('changed files find scoped checks and delivery never stands in for current evidence', async t => {
  const { root, put, connect } = await setup(t)
  const path = tree + 'launch.md'
  const body = markdown('id: launch\nrole: requirement\nstate: confirmed\n# keep this\nchecks:\n  step:\n    expect: Join\n    rules: [policy]\n  end: {expect: Leave, inputs: [src/close.ts]}', 'Launch')
  await put(path, body)
  await put('src/open.ts', 'first')
  await put('src/close.ts', 'last')
  await put(tree + 'policy.md', markdown('id: policy\nstate: confirmed\nrules: [wire]', 'Policy\n\nUse wire'))
  await put(tree + 'wire.md', markdown('id: wire\nstate: confirmed\ninputs: [src/open.ts]', 'Wire\n\nKeep connection'))
  const { call, all, client } = await connect({ WEAVE_WORKSPACE_ROOT: root, WEAVE_BLUEPRINT: '1' })
  const targets = async file => (await call('list', { file })).items
  assert.deepEqual((await targets('src/open.ts'))[0].check, { ref: 'launch#step', status: 'untested' })
  assert.equal((await targets('src/close.ts'))[0].check.ref, 'launch#end')
  assert.deepEqual(await targets('other.ts'), [])
  const progress = { stage: 'done', summary: 'Delivered: "Open & close".' }
  const update = () => call('write', { ref: 'launch', progress })
  await assert.rejects(update, /progress/)
  await all('launch#work/progress')
  const preview = await update()
  assert.equal(preview.status, 'preview')
  await call('write', { path, previewId: preview.previewId })
  assert.equal((await all('launch')).text.includes('# keep this'), true)
  assert.equal((await all('launch#step')).status, 'untested')
  const proof = await call('write', { ref: 'launch#step', method: 'fixture', result: 'pass' })
  await call('write', { path, previewId: proof.previewId })
  assert.equal((await all('launch#step')).status, 'pass')
  assert.equal((await targets('src/open.ts'))[0].check, undefined)
  await all('launch#work/progress')
  const revision = await call('write', { ref: 'launch', progress: { ...progress, summary: 'Shipped' } })
  await call('write', { path, previewId: revision.previewId })
  assert.equal((await all('launch#step')).status, 'pass')
  await put('src/open.ts', 'second')
  assert.deepEqual((await targets('src/open.ts'))[0].check, { ref: 'launch#step', status: 'stale' })
  assert.equal(JSON.parse((await all('launch', 'context')).text).progress.stage, 'done')
  const snapshot = JSON.parse((await client.readResource({ uri: 'weave://blueprint/index' })).contents[0].text)
  assert.equal(snapshot.topics.find(t => t.id === 'launch').progress.summary, 'Shipped')
  await all('launch#work/progress')
  await put(path, body + '\nNew work\n')
  await assert.rejects(update, /progress/)
  const restricted = await connect({ WEAVE_WORKSPACE_ROOT: root, WEAVE_NOTE_ACCESS: 'evidence' })
  await restricted.all('launch#work/progress')
  await assert.rejects(restricted.call('write', { ref: 'launch', progress }))
  assert.throws(() => topic('decision.md', markdown('id: decision\nrole: decision\nprogress: {stage: done, summary: shipped}', 'Bad')))
})

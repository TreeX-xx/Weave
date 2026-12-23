// Note: .agents/notes/distribution/module.md
// A disposable project, three independent stdio connections, no model or network.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const root = await realpath(await mkdtemp(join(tmpdir(), 'weave-demo-')))
const topic = '.weave/network/reconnect.md'
const source = join(root, 'reconnect.mjs')
const implementation = "export const reconnect = valid => valid ? 'resume' : 'pair'\n"

async function session(access, run) {
  const client = new Client({ name: 'weave-demo', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(import.meta.dirname, 'dist/weave-mcp.cjs')],
    cwd: root,
    env: { WEAVE_WORKSPACE_ROOT: root, WEAVE_NOTE_ACCESS: access },
  })
  try {
    await client.connect(transport)
    await run(async (name, args) => {
      const reply = await client.callTool({ name: 'weave_' + name, arguments: args })
      if (reply.isError) throw new Error(reply.content[0].text)
      return JSON.parse(reply.content[0].text)
    })
  } finally {
    await client.close()
  }
}

async function verify(call, ref, valid, expected) {
  const before = await readFile(join(root, topic), 'utf8')
  const check = await call('get', { ref })
  assert.ok(check.text.includes(expected))
  const { reconnect } = await import(pathToFileURL(source).href)
  assert.equal(reconnect(valid), expected)
  const method = 'reconnect(' + valid + ') === "' + expected + '"'
  const preview = await call('write', { ref, method, result: 'pass' })
  assert.equal(preview.status, 'preview')
  assert.equal(preview.path, topic)
  assert.equal(preview.before, '')
  assert.ok(preview.after.includes(JSON.stringify(method)))
  assert.match(preview.after, /result: pass/)
  assert.equal(await readFile(join(root, topic), 'utf8'), before)
  console.log(ref, method, '→', preview.status)
  const result = await call('write', { path: topic, previewId: preview.previewId })
  assert.equal(result.status, 'applied')
  const after = await readFile(join(root, topic), 'utf8')
  assert.ok(after.includes(preview.after))
}

async function show(call, expected) {
  const context = await call('context', { ref: 'reconnect' })
  const states = JSON.parse(context.text).checks.map(check => check.status)
  assert.deepEqual(states, expected)
  console.log('resume / revoked  →  ' + states.join(' / '))
}

try {
  await mkdir(join(root, '.weave/network'), { recursive: true })
  await writeFile(source, implementation)
  await writeFile(join(root, '.weave/network/module.md'), '---\nid: network\nrole: module\nstate: confirmed\n---\n# Network\n')
  await writeFile(join(root, topic), `---
id: reconnect
role: requirement
state: confirmed
inputs: [reconnect.mjs]
checks:
  resume:
    expect: Valid access returns resume
  revoked:
    expect: Revoked access returns pair
---
# 弱网重连 / Reconnect
`)
  await session('read-write', async call => {
    console.log('01  First session')
    await verify(call, 'reconnect#resume', true, 'resume')
  })
  await session('read-write', async call => {
    console.log('02  New session')
    const { items } = await call('list', { query: '弱网重连' })
    assert.equal(items[0].untested, 'reconnect#revoked')
    await show(call, ['pass', 'untested'])
    await verify(call, items[0].untested, false, 'pair')
    await show(call, ['pass', 'pass'])
  })
  await writeFile(source, implementation + '// Simulate a source change.\n')
  await session('read-only', async call => {
    console.log('03  After editing reconnect.mjs')
    await show(call, ['stale', 'stale'])
  })
} finally {
  await rm(root, { recursive: true, force: true })
}

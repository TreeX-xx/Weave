// Note: .agents/notes/distribution/module.md — the MCP release carries the original rule texts.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'fflate'

const directory = dirname(fileURLToPath(import.meta.url))
const root = resolve(directory, '..')
const output = resolve(process.argv[2] ?? join(directory, 'dist'))
const read = path => readFile(join(root, path), 'utf8')
const { version } = JSON.parse(await read('mcp/package.json'))
async function skill(name) {
  const path = '/skills/' + name + '/SKILL.md'
  const codex = await read('.codex' + path)
  const claude = await read('.claude' + path)
  if (codex !== claude) throw new Error('Managed skill differs: ' + name)
  return codex.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim()
}
const documents = {
  instructions: (await read('mcp/instructions.txt')).trim(),
  engineeringX: (await skill('engineeringX')).split('## When applicable')[0].trim(),
  socratesX: await skill('socratesX'),
  knowledge: (await read('mcp/knowledge.md')).trim(),
  'topic.schema.json': await read('mcp/topic.schema.json'),
}
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
const compiled = await build({ absWorkingDir: directory, entryPoints: ['server.mjs'], platform: 'node', target: 'node22', format: 'cjs',
  bundle: true, minify: true, legalComments: 'eof', banner: { js: '/*\n' + (await read('LICENSE')).trim() + '\n*/' }, write: false, plugins: [{
    name: 'workflowx-rules', setup(build) {
      build.onResolve({ filter: /^workflowx:bundle$/ }, () => ({ path: 'rules', namespace: 'workflowx' }))
      build.onLoad({ filter: /.*/, namespace: 'workflowx' }, () => ({ loader: 'json', contents: JSON.stringify({ version, documents }) }))
    },
  }] })
const artifact = compiled.outputFiles[0].contents
// Pin the compressor as well as the bundler. System zlib embeds the build OS in the gzip header.
const archive = gzipSync(artifact, { level: 9, mtime: 0 })
const sha256 = createHash('sha256').update(archive).digest('hex')
if (archive.byteLength > 4 * 1024 * 1024 || artifact.byteLength > 8 * 1024 * 1024) throw new Error('Artifact exceeds JanusX limits.')
await mkdir(output, { recursive: true })
await writeFile(join(output, 'workflowx-mcp.cjs'), artifact)
await writeFile(join(output, 'workflowx-mcp.cjs.gz'), archive)
await writeFile(join(output, 'workflowx-release.json'), JSON.stringify({ version, revision, sha256 }, null, 2) + '\n')
console.log(`WorkflowX ${version} · ${Object.keys(documents).length} resources · ${sha256}`)

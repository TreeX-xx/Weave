// Note: .agents/notes/distribution/module.md
import { createHash } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

export const knowledge = '.agents/knowledge'
export const sha = data => createHash('sha256').update(data).digest('hex')
export const isAsset = path => path.startsWith(knowledge + '/') && path.includes('/assets/')
export const markdownLimit = 2 * 1024 * 1024

export async function workspace(server, requested, signal) {
  let paths
  if (process.env.WORKFLOWX_WORKSPACE_ROOT) paths = [process.env.WORKFLOWX_WORKSPACE_ROOT]
  else if (server.getClientCapabilities()?.roots) {
    const { roots } = await server.listRoots({}, { signal, timeout: 5000 })
    paths = roots.filter(root => root.uri.startsWith('file:')).map(root => fileURLToPath(root.uri))
  } else paths = [process.cwd()]
  if (paths.some(p => !isAbsolute(p))) throw new Error('Use absolute workspace roots.')
  const allowed = new Set(paths.map(p => realpathSync(p)))
  const root = requested === undefined && allowed.size === 1 ? [...allowed][0]
    : requested && isAbsolute(requested) && realpathSync(requested)
  if (!allowed.has(root)) throw new Error('Select an authorized workspacePath.')
  return root
}

// Paths on disk, in Topic metadata and on the wire all use the same project-relative spelling.
export function parts(path) {
  if (!path || /[\\:\x00-\x1f]/.test(path)) throw new Error('Invalid project path.')
  const segments = path.split('/')
  for (const [i, s] of segments.entries()) {
    if (!s || /[. ]$/.test(s) || (s.startsWith('.') && !(i === 0 && s === '.agents')) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s)) throw new Error('Invalid project path.')
  }
  if (segments[0] === '.agents' && segments[1] !== 'knowledge') throw new Error('Outside the knowledge tree.')
  return segments
}

export function directory(root, path, create = false) {
  let current = root
  for (const s of parts(path)) {
    current = join(current, s)
    if (create) {
      try { mkdirSync(current) } catch (e) { if (e.code !== 'EEXIST') throw e }
    }
    const stat = lstatSync(current, { throwIfNoEntry: false })
    if (!stat) return null
    if (!stat.isDirectory() || realpathSync(current) !== current) throw new Error('Unsafe directory in workspace.')
  }
  return current
}

export function fileInfo(root, path) {
  const names = parts(path)
  if (names.length > 1 && !directory(root, posix.dirname(path))) return null
  const full = join(root, path)
  const stat = lstatSync(full, { bigint: true, throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile() || stat.nlink !== 1n || realpathSync(full) !== full) throw new Error('Unsafe file in workspace.')
  return stat
}

export const stamp = stat => [stat.dev, stat.ino, stat.size, stat.ctimeNs, stat.mtimeNs].join(':')

export function bytes(root, path, max = 32 * 1024 * 1024) {
  const info = fileInfo(root, path)
  if (!info) throw new Error('Missing project file.')
  if (info.size > BigInt(max)) throw new Error('File exceeds size limit.')
  const fd = openSync(join(root, path), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const version = () => stamp(fstatSync(fd, { bigint: true }))
    if (version() !== stamp(info)) throw new Error('Source changed, retry the read.')
    const data = readFileSync(fd)
    if (version() !== stamp(info)) throw new Error('Source changed, retry the read.')
    return data
  } finally { closeSync(fd) }
}
export const decode = buffer => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer)

export function original(project, file) {
  const data = bytes(project.root, file.path, markdownLimit)
  if (sha(data) !== file.hash) throw new Error('Source changed, read again.')
  return decode(data)
}

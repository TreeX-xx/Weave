// Note: .agents/notes/distribution/module.md
import { lstatSync, readdirSync, realpathSync } from 'node:fs'
import { isAbsolute, join, posix, sep } from 'node:path'
import { bytes, decode, directory, isAsset, knowledge, markdownLimit, parts, sha, stamp } from './files.mjs'
import { references, topic } from './topic.mjs'

// Optional, host-owned private cache. An unconfigured service keeps the same index only in memory.
function diskCache(root, key) {
  const dir = process.env.WEAVE_CACHE_DIR
  if (!dir) return
  if (!isAbsolute(dir) || realpathSync(dir) !== dir || dir === root || dir.startsWith(root + sep))
    throw new Error('WEAVE_CACHE_DIR must be a private directory outside the project.')
  const stat = lstatSync(dir)
  if (!stat.isDirectory() || (process.platform !== 'win32' && (stat.uid !== process.getuid() || (stat.mode & 0o077))))
    throw new Error('Use an owner-only cache directory.')
  const location = join(dir, sha('weave-index-3\n' + knowledge + '\n' + key) + '.sqlite')
  const existing = lstatSync(location, { throwIfNoEntry: false })
  if (existing && (!existing.isFile() || existing.nlink !== 1)) throw new Error('Invalid index cache.')
  const sqlite = process.getBuiltinModule('node:sqlite')
  if (!sqlite) throw new Error('SQLite cache requires Node 22.13 or newer.')
  const db = new sqlite.DatabaseSync(location)
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY, stamp TEXT, data TEXT)')
  const get = db.prepare('SELECT data FROM files WHERE path=? AND stamp=?')
  const put = db.prepare('INSERT OR REPLACE INTO files VALUES (?,?,?)')
  const remove = db.prepare('DELETE FROM files WHERE path=?')
  return {
    load(path, version) {
      const row = get.get(path, version)
      if (!row) return
      try { return JSON.parse(row.data) } catch { return undefined }
    },
    save(changed, files) {
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const [path, entry] of changed) put.run(path, entry.version, JSON.stringify(entry.data))
        for (const row of db.prepare('SELECT path FROM files').all()) if (!files.has(row.path)) remove.run(row.path)
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
    },
    close: () => db.close(),
  }
}

function project(root, files, stats) {
  const topics = new Map(), paths = new Map(), assets = new Map(), owners = new Map(), issues = []
  const entries = [...files.values()].map(e => e.data).sort((a, b) => a.path < b.path ? -1 : 1)
  const version = sha(JSON.stringify(entries.map(e => [e.path, e.hash])))
  for (const file of entries) {
    const { path, id } = file
    if (file.error) { issues.push({ path, error: file.error }); continue }
    if (isAsset(path)) { assets.set(path, { ...file, users: [] }); continue }
    if (topics.has(id)) {
      issues.push({ path, error: 'Duplicate Topic ' + id + ' in ' + paths.get(id) })
      topics.set(id, null)
      continue
    }
    paths.set(id, path)
    topics.set(id, { ...file })
    for (const error of file.issues) issues.push({ path, error })
  }
  for (const [id, t] of topics) {
    if (!t) topics.delete(id)
    else if (t.role === 'module' && t.state === 'confirmed') owners.set(posix.dirname(t.path), id)
  }
  for (const a of assets.values()) {
    a.module = owners.get(a.path.slice(0, a.path.indexOf('/assets/')))
    if (!a.module) issues.push({ path: a.path, error: 'Unassigned asset' })
  }
  for (const t of topics.values()) {
    let dir = posix.dirname(t.path)
    if (t.role === 'module') dir = posix.dirname(dir)
    while (dir !== '.' && !owners.has(dir)) dir = posix.dirname(dir)
    t.module = owners.get(dir)
    if (!t.module && t.role !== 'module') issues.push({ path: t.path, error: 'Unassigned Topic' })
    for (const id of t.dependsOn ?? []) {
      const dest = topics.get(id)
      if (t.id === id || dest?.role !== 'module' || dest.state !== 'confirmed')
        issues.push({ path: t.path, error: 'Invalid module dependency ' + id })
    }
    for (const ref of references(t).filter(r => isAsset(r.path))) {
      const asset = assets.get(ref.path)
      if (asset?.hash !== ref.sha256) issues.push({ path: t.path, error: 'Missing or changed source ' + ref.path })
      else if (!asset.users.includes(t.id)) asset.users.push(t.id)
    }
  }
  for (const key of ['needs', 'rules']) {
    const visited = new Set(), pending = new Set()
    function walk(t) {
      if (visited.has(t.id)) return
      pending.add(t.id)
      const refs = new Set(t[key])
      if (key === 'rules') {
        for (const check of Object.values(t.checks ?? {})) for (const id of check.rules ?? []) refs.add(id)
      }
      for (const id of refs) {
        const target = topics.get(id)
        if (pending.has(id)) issues.push({ path: t.path, error: 'Cycle in ' + key + ': ' + id })
        else if (target?.state !== 'confirmed') issues.push({ path: t.path, error: 'Unresolved ' + key + ': ' + id })
        else walk(target)
      }
      pending.delete(t.id)
      visited.add(t.id)
    }
    for (const t of topics.values()) if (t.state !== 'retired') walk(t)
  }
  return { root, topics, assets, version, issues, stats, paths }
}

export function createIndex(root) {
  const dir = lstatSync(root, { bigint: true })
  const key = [root, dir.dev, dir.ino].join(':')
  let prior = new Map(), cache
  return {
    key,
    close: () => cache?.close(),
    scan() {
      const now = lstatSync(root, { bigint: true })
      if (key !== [root, now.dev, now.ino].join(':')) throw new Error('Workspace changed. Reconnect.')
      const files = new Map(), changes = new Map()
      const stats = { hashed: 0, parsed: 0, removed: 0 }
      function visit(path) {
        for (const entry of readdirSync(join(root, path), { withFileTypes: true })) {
          if (entry.name.startsWith('.')) continue
          const rel = path + '/' + entry.name
          parts(rel)
          if (entry.isSymbolicLink()) throw new Error('Symlink inside knowledge: ' + rel)
          if (entry.isDirectory()) { visit(rel); continue }
          if (!entry.isFile() || !(isAsset(rel) || rel.endsWith('.md'))) continue
          const info = lstatSync(join(root, rel), { bigint: true })
          if (!info.isFile() || info.nlink !== 1n) throw new Error('Unsafe entry: ' + rel)
          const version = stamp(info), old = prior.get(rel)
          let data = old?.version === version ? old.data : cache?.load(rel, version)
          if (!data) {
            const asset = isAsset(rel)
            const raw = bytes(root, rel, asset ? undefined : markdownLimit)
            const hash = sha(raw)
            stats.hashed++
            if (hash === old?.data.hash) data = old.data
            else if (asset) data = { path: rel, hash }
            else {
              stats.parsed++
              try { data = { ...topic(rel, decode(raw)), hash } }
              catch (e) { data = { path: rel, hash, error: e.message } }
            }
            changes.set(rel, { version, data })
          }
          files.set(rel, { version, data })
        }
      }
      if (directory(root, knowledge)) {
        cache ??= diskCache(root, key)
        visit(knowledge)
      }
      for (const path of prior.keys()) if (!files.has(path)) stats.removed++
      if (cache && (changes.size || stats.removed || !prior.size)) cache.save(changes, files)
      prior = files
      return project(root, files, stats)
    },
  }
}

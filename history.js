import { lstat, mkdtemp, readFile, readdir, rename, rmdir, unlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  displayDocument, documentInfo, fileIn, monthDates, readEntry, serialize, versionOf, writeDocument,
} from './storage.js'

const DOCUMENT_KINDS = new Set(['journal', 'daily-ai', 'week', 'week-review', 'month', 'goal-review'])
const BACKUP_NAME = /^(.+\.md)\.(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)(?:-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})?\.bak$/
const PAGE_SIZE = 24

function document(name) {
  const info = documentInfo(name)
  if (!info) throw Object.assign(new Error('请选择工作日志中的有效文件'), { status: 400 })
  return info
}

function missing(error) {
  if (error.code === 'ENOENT') return null
  throw error
}

export async function fileNames(folder) {
  const directory = await lstat(folder).catch(missing)
  if (!directory?.isDirectory()) return []
  const entries = await readdir(folder, { withFileTypes: true }).catch(missing)
  return entries?.filter((entry) => entry.isFile()).map((entry) => entry.name) ?? []
}

async function readDocumentFile(folder, name) {
  const stat = await lstat(fileIn(folder, name)).catch(missing)
  return stat?.isFile() ? readEntry(folder, name) : null
}

function backupInfo(id) {
  if (typeof id !== 'string') return null
  const match = BACKUP_NAME.exec(id)
  if (!match || !documentInfo(match[1])) return null
  const stamp = match[2].replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, 'T$1:$2:$3.$4Z')
  if (!Number.isFinite(Date.parse(stamp))) return null
  return { id, name: match[1], stamp }
}

async function backupVersions(folder) {
  const directory = join(folder, '.backup')
  const files = await fileNames(directory)
  const byName = new Map()
  for (const id of files.sort().reverse()) {
    const version = backupInfo(id)
    if (!version) continue
    const versions = byName.get(version.name) ?? []
    versions.push({ id, stamp: version.stamp })
    byName.set(version.name, versions)
  }
  return { directory, byName }
}

function normalize(text) {
  return text.replace(/\s+/gu, ' ').trim()
}

function searchExcerpt(text, phrase) {
  const value = normalize(displayDocument(text))
  const position = value.toLowerCase().indexOf(phrase)
  if (position === -1) return null
  const first = Math.max(0, position - 35)
  const last = Math.min(value.length, position + phrase.length + 55)
  return `${first > 0 ? '…' : ''}${value.slice(first, last)}${last < value.length ? '…' : ''}`
}

async function searchRecord(folder, backups, record, phrase) {
  if (!phrase || record.name.toLowerCase().includes(phrase)) return record
  if (record.current) {
    const text = await readDocumentFile(folder, record.name)
    const excerpt = text === null ? null : searchExcerpt(text, phrase)
    if (excerpt !== null) return { ...record, excerpt }
  }
  for (const { id } of backups.byName.get(record.name) ?? []) {
    const text = await readDocumentFile(backups.directory, id)
    const excerpt = text === null ? null : searchExcerpt(text, phrase)
    if (excerpt !== null) return { ...record, revision: id, excerpt }
  }
  return null
}

export async function historyIndex(folder, { month, kind, query, page }) {
  const dates = month ? monthDates(month) : null
  const phrase = normalize(query ?? '').slice(0, 160).toLowerCase()
  const requested = Number(page)
  const currentPage = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  if (kind && !DOCUMENT_KINDS.has(kind)) throw Object.assign(new Error('未知记录类型'), { status: 400 })
  const [names, backups] = await Promise.all([fileNames(folder), backupVersions(folder)])
  const current = new Set(names)
  const candidates = [...new Set([...names, ...backups.byName.keys()])]
    .map(documentInfo)
    .filter((item) => item && (!kind || item.kind === kind) &&
      (!dates || (item.start <= dates.at(-1) && item.end >= dates[0])))
    .map((item) => {
      const live = current.has(item.name)
      const versions = backups.byName.get(item.name) ?? []
      return { ...item, current: live, backupCount: versions.length, revision: live ? '' : versions[0]?.id }
    })
    .sort((a, b) => b.end.localeCompare(a.end) || b.name.localeCompare(a.name, 'zh-CN'))
  const matches = []
  for (let start = 0; start < candidates.length; start += 8) {
    const batch = await Promise.all(candidates.slice(start, start + 8)
      .map((record) => searchRecord(folder, backups, record, phrase)))
    matches.push(...batch.filter(Boolean))
  }
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const shown = Math.min(currentPage, pages)
  const start = (shown - 1) * PAGE_SIZE
  return { records: matches.slice(start, start + PAGE_SIZE), total: matches.length, page: shown, pages }
}

export async function evidenceDocument(folder, name) {
  const info = document(name)
  const raw = await readDocumentFile(folder, name)
  return { ...info, current: raw !== null, content: displayDocument(raw ?? ''), version: versionOf(raw ?? '') }
}

export async function historyDocument(folder, name) {
  const [record, backups] = await Promise.all([evidenceDocument(folder, name), backupVersions(folder)])
  const versions = backups.byName.get(name) ?? []
  const deletionVersion = versionOf(JSON.stringify([record.current, record.version, versions.map(({ id }) => id)]))
  return { ...record, versions, canDeleteBackups: true, deletionVersion }
}

function backupOf(name, id) {
  const info = document(name)
  const backup = backupInfo(id)
  if (backup?.name !== name) throw Object.assign(new Error('请选择该文件对应的备份'), { status: 400 })
  return { ...info, id: backup.id, stamp: backup.stamp }
}

function noBackup() {
  return Object.assign(new Error('这个备份已不存在，请刷新版本列表'), { status: 404 })
}

async function backupPath(folder, id) {
  const directory = join(folder, '.backup')
  const path = fileIn(directory, id)
  if (!(await lstat(directory).catch(missing))?.isDirectory() ||
      !(await lstat(path).catch(missing))?.isFile()) throw noBackup()
  return path
}

async function readBackup(folder, name, id) {
  const backup = backupOf(name, id)
  const raw = await readFile(await backupPath(folder, id), 'utf8').catch(missing)
  if (raw === null) throw noBackup()
  return { ...backup, raw }
}

export async function historyVersion(folder, name, id) {
  const { raw, ...backup } = await readBackup(folder, name, id)
  return { ...backup, content: displayDocument(raw) }
}

export async function restoreHistoryVersion(folder, { name, id, expected }) {
  if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) {
    throw Object.assign(new Error('请先读取当前版本，再恢复备份'), { status: 400 })
  }
  const { raw, ...backup } = await readBackup(folder, name, id)
  await writeDocument(folder, name, raw, {
    expected, conflict: '当前版本已有新改动。请查看最新版本后再恢复。',
    validate: () => backupPath(folder, backup.id),
  })
  return { ...backup, version: versionOf(raw) }
}

export async function deleteHistoryVersion(folder, { name, id }) {
  const backup = backupOf(name, id)
  return serialize(fileIn(folder, name), async () => {
    if (!(await lstat(folder).catch(missing))?.isDirectory()) throw noBackup()
    const path = await backupPath(folder, backup.id)
    try {
      await unlink(path)
    } catch (error) {
      if (error.code === 'ENOENT') throw noBackup()
      throw error
    }
    return { name, id: backup.id }
  })
}

export async function deleteHistoryDocument(folder, { name, expected }) {
  document(name)
  return serialize(fileIn(folder, name), async () => {
    const journal = await lstat(folder).catch(missing)
    if (!journal?.isDirectory()) throw Object.assign(new Error('记录已不存在，请刷新历史记录'), { status: 404 })
    const directory = await lstat(join(folder, '.backup')).catch(missing)
    if (directory && !directory.isDirectory()) throw new Error('备份目录必须是工作区内的普通文件夹')
    const record = await historyDocument(folder, name)
    if (!record.current && !record.versions.length) {
      throw Object.assign(new Error('记录和备份已不存在，请刷新历史记录'), { status: 404 })
    }
    if (expected !== record.deletionVersion) {
      throw Object.assign(new Error('记录或备份已更新，请核对后再删除'), { status: 409 })
    }

    const paths = await Promise.all(record.versions.map(({ id }) => backupPath(folder, id)))
    if (record.current) paths.push(fileIn(folder, name))
    const staging = await mkdtemp(join(folder, '.wr-delete-'))
    const moved = []
    try {
      for (const path of paths) {
        const destination = fileIn(staging, basename(path))
        await rename(path, destination)
        moved.push({ path, destination })
      }
    } catch (error) {
      const reverted = await Promise.allSettled(moved.map(({ path, destination }) => rename(destination, path)))
      await rmdir(staging).catch(() => {})
      if (reverted.some(({ status }) => status === 'rejected')) {
        throw new Error('删除未完成，部分文件仍在工作区的临时删除目录中。')
      }
      throw error
    }
    const cleaned = await Promise.allSettled(moved.map(({ destination }) => unlink(destination)))
    const cleanupPending = cleaned.some(({ status }) => status === 'rejected') ||
      await rmdir(staging).then(() => false, () => true)
    return { name, backupCount: record.versions.length, cleanupPending }
  })
}

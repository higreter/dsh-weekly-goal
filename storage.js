import { createHash, randomUUID } from 'node:crypto'
import { copyFile, lstat, mkdir, readFile, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'

export const IMAGE_LIMIT = 8 * 1024 * 1024
const DATA_LIMIT = 1024 * 1024
const BACKUP_KEEP = 30
const writes = new Map()
const TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  json: 'application/json',
  txt: 'text/plain',
}
const IMAGE_EXTENSIONS = ['png', 'jpg', 'gif', 'webp']
const ATTACHMENT_PATH = '附件/(\\d{4}-\\d{2}-\\d{2})/([a-f0-9]{64})\\.(png|jpg|gif|webp|csv|tsv|json|txt)'

export function fileIn(folder, name) {
  const target = resolve(folder, name)
  if (!target.startsWith(resolve(folder) + sep)) throw new Error('非法文件路径')
  return target
}

export function versionOf(text) {
  return createHash('sha256').update(text).digest('hex')
}

export function serialize(key, action) {
  const previous = writes.get(key)
  const pending = (previous ? previous.catch(() => {}) : Promise.resolve()).then(action)
  writes.set(key, pending)
  return pending.finally(() => {
    if (writes.get(key) === pending) writes.delete(key)
  })
}

export async function readEntry(folder, name) {
  try {
    return await readFile(fileIn(folder, name), 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return ''
    throw error
  }
}

export function isNonEmpty(text) {
  return text.trim() !== ''
}

async function atomicWrite(target, data) {
  const folder = dirname(target)
  await mkdir(folder, { recursive: true })
  const temporary = join(folder, `.wr-${randomUUID()}.tmp`)
  try {
    await writeFile(temporary, data, { flag: 'wx' })
    await rename(temporary, target)
  } finally {
    await rm(temporary, { force: true }).catch(() => {})
  }
}

async function backup(folder, name, previous) {
  const directory = join(folder, '.backup')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const prefix = `${name}.`
  await atomicWrite(fileIn(directory, `${prefix}${stamp}-${randomUUID()}.bak`), previous)
  try {
    const copies = (await readdir(directory))
      .filter((entry) => entry.startsWith(prefix) && entry.endsWith('.bak')).sort()
    for (const stale of copies.slice(0, -BACKUP_KEEP)) await rm(fileIn(directory, stale), { force: true })
  } catch {
    // A retention failure does not affect the backup that already succeeded.
  }
}

export function writeDocument(folder, name, content, { expected, removeEmpty = false, conflict, validate } = {}) {
  const target = fileIn(folder, name)
  const text = removeEmpty && !isNonEmpty(content) ? '' : content
  return serialize(target, async () => {
    await validate?.()
    const previous = await readEntry(folder, name)
    if (expected !== undefined && expected !== versionOf(previous) && previous !== text) {
      throw Object.assign(new Error(conflict ?? '磁盘上的文件已更新。此处草稿已保留，请核对后再保存。'), { status: 409 })
    }
    if (previous === text && (text !== '' || !removeEmpty)) return target
    if (isNonEmpty(previous)) await backup(folder, name, previous)
    if (text === '' && removeEmpty) await rm(target, { force: true })
    else await atomicWrite(target, text)
    return target
  })
}

export function dayFileName(date, ai = false) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) {
    throw new Error('日期格式必须是 YYYY-MM-DD')
  }
  const parsed = utcDate(date)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('日期不存在')
  }
  return `${date}${ai ? ' AI 整理' : ''}.md`
}

function utcDate(date) {
  return new Date(`${date}T00:00:00.000Z`)
}

export function addDays(date, days) {
  const day = utcDate(date)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

export function weekDates(date) {
  dayFileName(date)
  const weekday = utcDate(date).getUTCDay() || 7
  return Array.from({ length: 7 }, (_unused, index) => addDays(date, index + 1 - weekday))
}

export function weekKey(date) {
  const thursday = utcDate(weekDates(date)[3])
  const year = thursday.getUTCFullYear()
  const yearStart = utcDate(`${String(year).padStart(4, '0')}-01-01`)
  const week = Math.ceil(((thursday - yearStart) / 86_400_000 + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

export function monthDates(month) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith('0000')) {
    throw new Error('月份格式必须是 YYYY-MM')
  }
  const last = utcDate(`${month}-01`)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  return Array.from({ length: last.getUTCDate() }, (_unused, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

/** The file names that the journal, reports, evidence and history share. */
export function documentInfo(name) {
  if (typeof name !== 'string') return null
  const day = /^(\d{4}-\d{2}-\d{2})( AI 整理)?\.md$/.exec(name)
  const week = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3]) (总结|评价)\.md$/.exec(name)
  const month = /^(\d{4}-\d{2}) (月报|目标复盘)\.md$/.exec(name)
  try {
    if (day) {
      dayFileName(day[1])
      return { name, kind: day[2] ? 'daily-ai' : 'journal', start: day[1], end: day[1] }
    }
    if (week) {
      const start = addDays(weekDates(`${week[1]}-01-04`)[0], (Number(week[2]) - 1) * 7)
      if (weekKey(start) !== `${week[1]}-W${week[2]}`) return null
      return { name, kind: week[3] === '总结' ? 'week' : 'week-review', start, end: addDays(start, 6) }
    }
    if (month) {
      const dates = monthDates(month[1])
      return { name, kind: month[2] === '月报' ? 'month' : 'goal-review', start: dates[0], end: dates.at(-1) }
    }
  } catch {
    // A similar-looking file name may contain an invalid date or ISO week.
  }
  return null
}

export async function readDays(folder, dates) {
  return Promise.all(dates.map(async (date) => {
    const name = dayFileName(date)
    const aiName = dayFileName(date, true)
    const [text, aiText] = await Promise.all([readEntry(folder, name), readEntry(folder, aiName)])
    return { name, date, text: journalText(text), aiName, aiText }
  }))
}

export function hasDayRecord(day) {
  return isNonEmpty(day.text)
}

export function dayDocuments(days) {
  return days.map(({ name, text }) => ({ name, text })).filter(({ text }) => isNonEmpty(text))
}

export function dayStats(day) {
  const { date, text } = day
  let tasks = 0
  let completed = 0
  let fence = ''
  for (const line of text.split(/\r?\n/)) {
    const marker = /^\s{0,3}([`~])\1{2,}/.exec(line)?.[1]
    if (marker && (!fence || fence === marker)) {
      fence = fence ? '' : marker
      continue
    }
    if (fence) continue
    const task = /^\s*(?:[-+*]|\d+[.)])\s+\[([ xX])\](?:\s|$)/.exec(line)
    if (task) {
      tasks++
      if (task[1] !== ' ') completed++
    }
  }
  return { date, hasEntry: hasDayRecord(day), tasks, completed }
}

export async function readReport(folder, name) {
  const content = await readEntry(folder, name)
  return isNonEmpty(content) ? { name, content } : null
}

export function titleReport(content, title) {
  const body = content.trim()
  return /^#\s/.test(body) ? `${body}\n` : `# ${title}\n\n${body}\n`
}

const REVIEW_HEADER = /^<!-- basis: ([a-f0-9]{64}) -->\r?\n/

export function journalText(text) {
  return text.replace(/^<!-- (?:wr-merged-organized:[a-f0-9]{64}|\/wr-merged-organized) -->\r?\n?/gm, '')
}

export function displayDocument(text) {
  return journalText(text.replace(REVIEW_HEADER, ''))
}

export function readReview(report, revision) {
  if (!report) return null
  const source = REVIEW_HEADER.exec(report.content)
  return {
    ...report,
    content: displayDocument(report.content),
    stale: source?.[1] !== revision,
  }
}

export function reviewText(content, title, revision) {
  return `<!-- basis: ${revision} -->\n${titleReport(content, title)}`
}

function attachmentInfo(ref) {
  const match = new RegExp(`^${ATTACHMENT_PATH}$`).exec(ref)
  if (!match) throw new Error('附件路径无效')
  const [, date, hash, extension] = match
  dayFileName(date)
  return { ref, date, hash, extension, mime: TYPES[extension], image: IMAGE_EXTENSIONS.includes(extension) }
}

export function attachmentLinks(text) {
  const links = new Map()
  for (const match of text.matchAll(/!?\[([^\]\n]*)\]\(([^)\s]+)\)/g)) {
    try {
      const ref = decodeURIComponent(match[2]).replace(/^\.\//, '')
      if (!links.has(ref)) links.set(ref, { ...attachmentInfo(ref), name: match[1] })
    } catch {
      // Hand-edited links that do not identify an attachment are plain Markdown.
    }
  }
  return [...links.values()]
}

function imageFormat(bytes) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg'
  if (['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'))) return 'gif'
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp'
  return ''
}

export function chatImageType(bytes) {
  if (bytes.length > IMAGE_LIMIT) throw new Error('单张图片上限 8 MB')
  const extension = imageFormat(bytes)
  if (!extension) throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片')
  return TYPES[extension]
}

export async function saveAttachment(folder, payload) {
  dayFileName(payload.date)
  if (typeof payload.data !== 'string' || payload.data === '') throw new Error('附件为空')
  const bytes = Buffer.from(payload.data, 'base64')
  if (bytes.toString('base64') !== payload.data) throw new Error('附件编码无效')
  const original = basename(String(payload.name ?? '附件').replaceAll('\\', '/')).replace(/[\r\n[\]()\\]/g, '_').slice(0, 160).trim()
  const suffix = extname(original).slice(1).toLowerCase()
  const image = imageFormat(bytes)
  const extension = image || suffix
  if (!image && !['csv', 'tsv', 'json', 'txt'].includes(extension)) {
    throw new Error('请选择 PNG、JPG、WebP、GIF 图片，或 CSV、TSV、JSON、TXT 数据文件')
  }
  if (bytes.length > (image ? IMAGE_LIMIT : DATA_LIMIT)) throw new Error(image ? '单张图片上限 8 MB' : '单个数据文件上限 1 MB')
  if (!image) {
    try {
      if (bytes.includes(0)) throw new Error()
      new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw new Error('数据附件需要使用 UTF-8 文本编码')
    }
  }
  const ref = `附件/${payload.date}/${versionOf(bytes)}.${extension}`
  const target = fileIn(folder, ref)
  await serialize(target, async () => {
    for (const directory of [join(folder, '附件'), dirname(target)]) {
      await mkdir(directory, { recursive: true })
      if (!(await lstat(directory)).isDirectory()) throw new Error('附件目录必须是工作区内的普通文件夹')
    }
    await atomicWrite(target, bytes)
  })
  const name = original || `图片.${extension}`
  return { ...attachmentInfo(ref), name }
}

export async function readAttachment(folder, ref) {
  const info = attachmentInfo(ref)
  const target = fileIn(folder, ref)
  for (const directory of [join(folder, '附件'), dirname(target)]) {
    if (!(await lstat(directory)).isDirectory()) throw new Error('附件目录无效')
  }
  const stat = await lstat(target)
  if (!stat.isFile() || stat.size > (info.image ? IMAGE_LIMIT : DATA_LIMIT)) throw new Error('附件无效')
  const bytes = await readFile(target)
  if (info.hash !== versionOf(bytes)) throw new Error('附件内容与记录不一致')
  return { ...info, bytes }
}

export function excerpt(text, limit) {
  return text.length <= limit ? text : `${text.slice(0, limit)}\n[素材过长，后续内容保存在原文件中]`
}

function sourceLink({ ref, name }) {
  const label = (name || ref).replace(/[\[\]\\\r\n]/g, ' ')
  return `[${label}](${encodeURI(ref)})`
}

export function withEvidence(text, sources) {
  if (!sources.length) return text
  const links = sources.map((item) => `- ${sourceLink(item)}`).join('\n')
  return `${text.trimEnd()}\n\n<!-- wr-evidence -->\n## 资料来源\n\n${links}`
}

export async function sourceContext(folder, documents, budget = 36_000) {
  const share = Math.floor(budget / Math.max(documents.length, 1))
  const parts = await Promise.all(documents.map(async ({ name, text, label }) => {
    const sources = documentInfo(name) || goalFileInfo(name) ? [{ ref: name, name }] : []
    const attachments = attachmentLinks(text).filter((item) => !item.image)
    const fileBudget = attachments.length ? Math.floor(share * 0.45) : 0
    const head = [
      `## ${label ?? name}`,
      ...sources.map((source) => `资料链接 ${sourceLink(source)}`),
      excerpt(text.trim(), share - fileBudget),
    ].join('\n')
    let remaining = fileBudget
    const data = []
    for (const item of attachments) {
      if (remaining < 100) {
        data.push('[其余附件请参阅原文件]')
        break
      }
      try {
        const { bytes } = await readAttachment(folder, item.ref)
        const lines = excerpt(bytes.toString('utf8'), Math.max(100, Math.floor(fileBudget / attachments.length)))
        const source = { ref: item.ref, name: `${item.date} · ${item.name || '数据附件'}` }
        sources.push(source)
        data.push(`数据附件 ${sourceLink(source)}\n${lines}`)
        remaining -= lines.length + item.name.length
      } catch {
        data.push(`[数据附件 ${item.name} 未能读取]`)
        remaining -= item.name.length + 20
      }
    }
    return { text: [head, ...data].join('\n\n'), sources }
  }))
  const sources = new Map()
  for (const part of parts) {
    for (const source of part.sources) {
      if (!sources.has(source.ref)) sources.set(source.ref, source)
    }
  }
  return { text: parts.map((part) => part.text).join('\n\n'), sources: [...sources.values()] }
}

export async function readGoals(folder, month) {
  const name = `${month} 目标.json`
  const raw = await readEntry(folder, name)
  return { name, version: versionOf(raw), goals: raw ? normalizeGoals(JSON.parse(raw)) : [] }
}

export function goalFileInfo(name) {
  const match = typeof name === 'string' && /^(\d{4}-(?:0[1-9]|1[0-2])) 目标\.json$/.exec(name)
  if (!match || match[1].startsWith('0000')) return null
  const dates = monthDates(match[1])
  return { name, kind: 'goals', month: match[1], start: dates[0], end: dates.at(-1) }
}

export function goalMarkdown(goals) {
  return goals.map(({ title, criterion }) =>
    `- ${title}${criterion ? `（验收标准：${criterion}）` : ''}`).join('\n')
}

export function normalizeGoals(goals) {
  if (!Array.isArray(goals) || goals.length > 30) throw new Error('每月最多可保存 30 个目标')
  return goals.map((goal, index) => {
    const title = typeof goal?.title === 'string' ? goal.title.trim() : ''
    const criterion = typeof goal?.criterion === 'string' ? goal.criterion.trim() : ''
    if (!title || title.length > 120 || criterion.length > 500) {
      throw new Error(`请检查第 ${index + 1} 个目标的名称和验收标准`)
    }
    return { title, criterion }
  })
}

const CHAT_ID = /[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/.source
const CHAT_ID_PATTERN = new RegExp(`^${CHAT_ID}$`)
const TURN_NAME = new RegExp(`^\\d{13}-(?:(${CHAT_ID})-)?${CHAT_ID}\\.json$`)
const TITLE_NAME = new RegExp(`^(legacy|${CHAT_ID})\\.title\\.json$`)
export const CHAT_TITLE_LIMIT = 60

export function chatId(value) {
  if (value === 'legacy' || (typeof value === 'string' && CHAT_ID_PATTERN.test(value))) return value
  throw Object.assign(new Error('请选择有效的 AI 对话'), { status: 400 })
}

function conversationOf(file) {
  return TURN_NAME.exec(file)?.[1] ?? 'legacy'
}

export function filesInConversation(files, id) {
  return files.filter((file) => conversationOf(file) === id)
}

function namesIn(directory) {
  return readdir(directory).catch((error) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
}

function archivedConversations(directory) {
  return namesIn(join(directory, '.trash')).then((names) => new Set(names))
}

export async function ensureConversationActive(folder, id) {
  const target = fileIn(join(folder, '对话', '.trash'), chatId(id))
  const archived = await lstat(target).catch((error) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (archived) throw Object.assign(new Error('这段对话已删除'), { status: 410 })
}

export async function chatFiles(folder) {
  const directory = join(folder, '对话')
  const [names, removed] = await Promise.all([namesIn(directory), archivedConversations(directory)])
  return names.filter((name) => TURN_NAME.test(name) && !removed.has(conversationOf(name))).sort()
}

export async function readTurns(folder, files) {
  const turns = await Promise.all(files.map(async (name) => {
    const raw = await readEntry(join(folder, '对话'), name)
    return raw ? JSON.parse(raw) : null
  }))
  return turns.filter(Boolean)
}

function defaultConversationTitle(id, opening) {
  if (id === 'legacy') return '以往对话'
  if (opening?.reviewThread && opening.task && !opening.reviewScope) {
    const { query, range } = opening.task
    const characters = Array.from(query)
    const subject = characters.length ? `「${characters.slice(0, 24).join('')}${characters.length > 24 ? '…' : ''}」` : ''
    return `${range?.label ?? ''}${subject}复盘`
  }
  const sentence = (opening?.prompt ?? '').split(/[\n。！？]/u, 1)[0].replace(/\s+/g, ' ').trim()
  const characters = Array.from(sentence)
  return `${characters.slice(0, 32).join('')}${characters.length > 32 ? '…' : ''}` || '对话'
}

export function renameConversation(folder, { id: param, title, date }) {
  const id = chatId(param)
  const value = typeof title === 'string' ? title.replace(/\s+/gu, ' ').trim() : ''
  if (!value || value.length > CHAT_TITLE_LIMIT) {
    throw Object.assign(new Error(`对话名称应为 1 至 ${CHAT_TITLE_LIMIT} 个字符`), { status: 400 })
  }
  dayFileName(date)
  const directory = join(folder, '对话')
  return serialize(directory, async () => {
    await ensureConversationActive(folder, id)
    const metadata = { title: value, date, updatedAt: new Date().toISOString() }
    await atomicWrite(fileIn(directory, `${id}.title.json`), `${JSON.stringify(metadata, null, 2)}\n`)
    return { id, title: value }
  })
}

export async function listConversations(folder, withPreview = false) {
  const directory = join(folder, '对话')
  const [names, removed] = await Promise.all([namesIn(directory), archivedConversations(directory)])
  const groups = new Map()
  for (const file of names.sort()) {
    const titleMatch = TITLE_NAME.exec(file)
    if (!titleMatch && !TURN_NAME.test(file)) continue
    const id = titleMatch?.[1] ?? conversationOf(file)
    if (removed.has(id)) continue
    const group = groups.get(id) ?? { id, turns: [] }
    if (titleMatch) group.titleFile = file
    else group.turns.push(file)
    groups.set(id, group)
  }
  const entries = [...groups.values()]
  const conversations = []
  for (let start = 0; start < entries.length; start += 16) {
    const batch = await Promise.all(entries.slice(start, start + 16).map(async ({ id, turns, titleFile }) => {
      const samples = turns.length > 1 ? [turns[0], turns.at(-1)] : turns
      const [raw, history] = await Promise.all([
        titleFile ? readEntry(directory, titleFile) : '',
        readTurns(folder, samples),
      ])
      const metadata = raw ? JSON.parse(raw) : null
      if (!metadata && history.length === 0) return null
      return {
        id,
        title: metadata?.title ?? defaultConversationTitle(id, history[0]),
        ...(withPreview ? {
          count: turns.length,
          preview: Array.from(history.at(-1)?.prompt ?? '').slice(0, 72).join('').replace(/\s+/g, ' '),
        } : {}),
        lastDate: history.at(-1)?.date ?? metadata?.date,
        updatedAt: history.at(-1)?.createdAt ?? metadata?.updatedAt ?? '',
        ...(history[0]?.reviewThread ? { reviewThread: true } : {}),
      }
    }))
    conversations.push(...batch.filter(Boolean))
  }
  return conversations.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function recycleConversation(folder, param) {
  const id = chatId(param)
  const directory = join(folder, '对话')
  const trash = join(directory, '.trash')
  const target = fileIn(trash, id)
  return serialize(directory, async () => {
    const titleFile = `${id}.title.json`
    const files = (await namesIn(directory)).filter((name) =>
      name === titleFile || (TURN_NAME.test(name) && conversationOf(name) === id))
    if (!(await archivedConversations(directory)).has(id)) {
      const staging = fileIn(trash, `.pending-${randomUUID()}`)
      await mkdir(staging, { recursive: true })
      try {
        for (const name of files) await copyFile(fileIn(directory, name), fileIn(staging, name))
        // Publish the entire recycle copy before hiding or removing any live turn.
        await rename(staging, target)
      } catch (error) {
        for (const name of files) await rm(fileIn(staging, name), { force: true }).catch(() => {})
        await rmdir(staging).catch(() => {})
        throw error
      }
    }
    // The recycle directory is the deletion marker. Locked originals stay hidden,
    // and a retry can finish removing them after the lock clears.
    for (const name of files) await rm(fileIn(directory, name), { force: true }).catch(() => {})
    return { id }
  })
}

export function saveTurn(folder, turn, previousFile) {
  // Page cursors follow file order. A clock change must not hide a new reply
  // behind an older page. Keep the actual wall-clock time in createdAt.
  const after = previousFile ? Number(previousFile.slice(0, 13)) + 1 : 0
  const stamp = String(Math.max(Date.parse(turn.createdAt), after)).padStart(13, '0')
  if (stamp.length !== 13) throw new Error('对话文件时间异常，无法追加消息')
  const conversation = chatId(turn.conversation ?? 'legacy')
  const prefix = conversation === 'legacy' ? stamp : `${stamp}-${conversation}`
  return atomicWrite(fileIn(join(folder, '对话'), `${prefix}-${turn.id}.json`), `${JSON.stringify(turn, null, 2)}\n`)
}

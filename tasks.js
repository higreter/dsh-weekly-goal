import { fileNames } from './history.js'
import {
  addDays, dayFileName, dayStats, displayDocument, documentInfo, excerpt,
  goalFileInfo, goalMarkdown, monthDates, readEntry, readGoals, sourceContext, weekDates,
} from './storage.js'

const relativeScopes = [
  ['rolling', /(?:近|过去|最近)[一1]年|[一1]年(?:内|的)/],
  ['last-week', /上周|上个?星期|上个?礼拜/],
  ['last-month', /上个月|上月/],
  ['last-year', /去年|上一年/],
  ['week', /这周|本周|这个星期|这个礼拜|本星期/],
  ['month', /这个月度|这个月|本月/],
  ['year', /这一年|本年度|今年|本年/],
]
const SCOPES = new Set(['all', ...relativeScopes.map(([scope]) => scope)])
const PAGE_SIZE = 12
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
const stopWords = new Set([
  '我', '的', '了', '过', '是', '和', '或', '在', '这', '那', '到', '把', '为', '又', '也',
  '一下', '一查', '哪些', '有些', '什么', '事情', '多少', '几个', '是否', '怎么', '如何', '没有',
  '找', '查', '搜', '找找', '帮', '请', '可以', '帮我', '有没有', '做过', '做', '看看', '看一下',
  '历史', '以前', '之前', '过去', '已经', '已', '任务', '工作', '事项', '记录', '相关', '有关',
  '完成', '达成', '进展', '做到', '做成', '现在', '目前', '复盘', '回顾', '盘点', '检索', '查询', '查找', '搜索', '搜寻',
  '任务量', '一共', '总共', '还差', '还', '这个', '本期', '吗', '呢', '一下子',
  '目标', '完成度', '情况', '实际', '怎么样', '怎样', '想', '我想', '还有', '与', '能', '能否',
  '过的', '干', '迄今', '说说', '哪些个', '帮忙', '可不可以', '能不能', '都',
  '关于', '其中', '这些', '接着', '继续', '剩下', '没', '顺便',
])

function fold(text) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
}

function words(text) {
  const tokens = [...segmenter.segment(fold(text))]
    .filter((item) => item.isWordLike && !stopWords.has(item.segment))
    .map((item) => item.segment)
  return [...new Set(tokens)].slice(0, 12)
}

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 })
}

function rangeFor(scope, anchor, period) {
  dayFileName(anchor)
  if (period) {
    if (/^\d{4}$/.test(period) && period !== '0000') {
      return { start: `${period}-01-01`, end: `${period}-12-31`, label: `${period} 年` }
    }
    const dates = monthDates(period)
    return { start: dates[0], end: dates.at(-1), label: `${period.slice(0, 4)} 年 ${Number(period.slice(5))} 月` }
  }
  if (scope === 'week' || scope === 'last-week') {
    const previous = scope === 'last-week'
    const dates = weekDates(previous ? addDays(anchor, -7) : anchor)
    return { start: dates[0], end: dates[6], label: previous ? '上周' : '本周' }
  }
  if (scope === 'month' || scope === 'last-month') {
    const previous = scope === 'last-month'
    const month = anchor.slice(0, 7)
    const dates = monthDates(previous ? addDays(month + '-01', -1).slice(0, 7) : month)
    return { start: dates[0], end: dates.at(-1), label: previous ? '上月' : '本月' }
  }
  if (scope === 'year') {
    return { start: `${anchor.slice(0, 4)}-01-01`, end: anchor, label: '今年' }
  }
  if (scope === 'last-year') {
    const year = String(Number(anchor.slice(0, 4)) - 1).padStart(4, '0')
    return { start: year + '-01-01', end: year + '-12-31', label: '去年' }
  }
  if (scope === 'rolling') {
    const currentYear = Number(anchor.slice(0, 4))
    if (currentYear === 1) return { start: '0001-01-01', end: anchor, label: '近一年' }
    const year = String(currentYear - 1).padStart(4, '0')
    const days = monthDates(year + anchor.slice(4, 7))
    const anniversary = days[Math.min(Number(anchor.slice(-2)), days.length) - 1]
    return { start: addDays(anniversary, 1), end: anchor, label: '近一年' }
  }
  return { start: '', end: '', label: '不限时间' }
}

function taskRequest(input, today) {
  const scope = input.scope || 'all'
  if (!SCOPES.has(scope)) throw badRequest('请选择有效的任务查询时间范围')
  const type = input.type || 'search'
  if (type !== 'search' && type !== 'review') throw badRequest('请选择任务查找或复盘')
  const anchor = input.anchor || today
  const period = typeof input.period === 'string' ? input.period : ''
  const query = typeof input.query === 'string' ? input.query.trim().slice(0, 160) : ''
  return { type, scope, anchor, period, query, range: rangeFor(scope, anchor, period) }
}

const TIME_WORDS = new RegExp(relativeScopes.map(([, pattern]) => pattern.source).join('|'), 'g')
const REVIEW = /复盘|盘点|回顾|(?:完成|做到|做完|达成)了?(?:多少|几项|几个|哪些|吗|没有|没)|还差|还剩|(?:没有?|未)(?:做完|完成|达成)|进展(?:如何|怎么样)|完成度/
const FIND = /搜索|检索|搜寻|搜(?:一下|下|出来)|查找|查询|查(?:一下|下|一查)|找(?:一下|下|找|出)|帮我[搜查找]/
const PAST_TASK = /(?:做过|做了|干了).{0,24}(?:哪些|什么|吗|没)|(?:哪些|什么).{0,16}做过|有没有做过|(?:之前|以前).{0,12}(?:做了|做过)|有哪些.{0,12}(?:任务|事项)/
const FOLLOWUP = /^(?:那(?:么)?|其中|这些|接着|再看看|还有|剩下|继续)/
const CONVERSATION_MATERIAL = /今天|当天|今日|(?:这|此)张图|图片[里中上]|这(?:段|轮|次|些)对话|这[条段](?:消息|回复|内容)|刚才.{0,12}(?:聊|说|提)|上面.{0,6}(?:消息|回答|对话|内容|发的)/

/** Recognize a task question while leaving ordinary journal conversations on their usual path. */
export function taskQuestion(prompt, input, today, previous) {
  if (input && typeof input === 'object' && !Array.isArray(input)) return taskRequest(input, today)
  const quoted = /[“"「『]([^”"」』]{1,120})[”"」』]/u.exec(prompt)
  const wording = quoted ? prompt.replace(quoted[0], ' ') : prompt
  const month = /(\d{4})(?:年|[-/])\s*(1[0-2]|0?[1-9])(?:月|(?=\D|$))/u.exec(wording)
  const year = /(\d{4})\s*年/u.exec(wording)
  const period = month ? month[1] + '-' + month[2].padStart(2, '0') : year?.[1] ?? ''
  const scope = period ? '' : relativeScopes.find(([, pattern]) => pattern.test(wording))?.[0] ?? ''
  const review = REVIEW.test(wording)
  const search = FIND.test(wording) || PAST_TASK.test(wording)
  if (!period && !scope && CONVERSATION_MATERIAL.test(wording)) return null
  if (!review && !search && !(previous && (period || scope))) return null

  let subject = wording.replace(TIME_WORDS, ' ').replace(FIND, ' ')
    .replace(new RegExp(REVIEW.source, 'g'), ' ').replace(/有没有做过|做过的?|做了|干了/g, ' ')
  if (month) subject = subject.replace(month[0], ' ')
  else if (year) subject = subject.replace(year[0], ' ')
  const continues = previous && FOLLOWUP.test(wording.trim())
  if (continues) subject = subject.trim().replace(FOLLOWUP, '')
  const query = quoted?.[1] ?? words(subject).join(' ')
  const followup = previous && (continues || (!query && (period || scope || review)))
  if (followup) return taskRequest({
    ...previous, type: review ? 'review' : previous.type, query: query || previous.query,
    ...(scope || period ? { scope: scope || 'all', period, anchor: today } : {}),
  }, today)
  if (!review && !search) return null
  const defaultScope = review && !period && !query ? 'month' : 'all'
  return taskRequest({ type: review ? 'review' : 'search', scope: scope || defaultScope, period, query }, today)
}

function ranking(query) {
  const phrase = fold(query)
  const keywords = /^[a-z0-9][a-z0-9._@:/+#-]*$/.test(phrase) ? [] : words(query)
  return (text) => {
    if (!phrase) return 1
    const value = fold(text)
    if (value.includes(phrase)) return 12 + keywords.length
    if (!keywords.length) return 0
    const hits = keywords.filter((keyword) => value.includes(keyword)).length
    return hits >= Math.max(Math.min(2, keywords.length), Math.ceil(keywords.length / 2)) ? hits : 0
  }
}

function recordSnippet(text, score, query) {
  if (!query) return excerpt(text.trim(), 700)
  const lines = text.split(/\r?\n/)
  let at = 0
  let best = 0
  for (const [index, line] of lines.entries()) {
    const value = score(line)
    if (value > best) {
      at = index
      best = value
    }
  }
  const context = lines.slice(Math.max(0, at - 1), at + 3).join('\n').trim()
  const match = words(query).map((keyword) => context.toLowerCase().indexOf(keyword))
    .filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? 0
  const start = Math.max(0, match - 150)
  return `${start ? '…' : ''}${excerpt(context.slice(start), 900)}`
}

function withoutEvidenceAppendices(text) {
  return text.replace(/^<!-- wr-evidence -->\r?\n## 资料来源\r?\n\r?\n(?:- \[[^\r\n]+\]\([^\r\n]+\)(?:\r?\n|$))+/gm, '')
}

export function archiveTaskNote(text) {
  return '<!-- wr-task-archive -->\n' + text + '\n<!-- /wr-task-archive -->'
}

function withoutTaskArchives(text) {
  const archives = /^<!-- wr-task-archive -->\r?\n[\s\S]*?^<!-- \/wr-task-archive -->(?:\r?\n|$)/gm
  const savedLookup = /^## 任务查找 · [^\r\n]+\r?\n\r?\n范围：[^\r\n]+(?:(?:\r?\n){1,2}- \[[^\r\n]+\]\([^\r\n]+\)\r?\n\r?\n(?:>[^\r\n]*(?:\r?\n|$))+)+/gm
  return text.replace(archives, '').replace(savedLookup, '').replace(/^\s*## AI 对话\s*$/, '')
}

async function matchingRecords(folder, request) {
  const inside = ({ start, end }) => !request.range.start || (start <= request.range.end && end >= request.range.start)
  const candidates = (await fileNames(folder)).map((name) => documentInfo(name) ?? goalFileInfo(name))
    .filter((item) => item && inside(item))
  const score = ranking(request.query)
  const records = []
  for (let start = 0; start < candidates.length; start += 12) {
    const batch = await Promise.all(candidates.slice(start, start + 12).map(async (item) => {
      let text
      if (item.kind === 'goals') {
        try {
          text = goalMarkdown((await readGoals(folder, item.month)).goals)
        } catch (error) {
          if (error instanceof SyntaxError) return null
          throw error
        }
      } else {
        text = withoutEvidenceAppendices(displayDocument(await readEntry(folder, item.name)))
        if (item.kind === 'daily-ai' || item.kind === 'journal') text = withoutTaskArchives(text)
        text = text.trim()
      }
      if (!text) return null
      const relevance = score(`${item.name}\n${text}`)
      if (!relevance) return null
      const snippet = recordSnippet(text, score, request.query)
      const checklist = !request.query && item.kind === 'journal'
        ? dayStats({ date: item.start, text, aiText: '' }) : null
      return { ...item, snippet, relevance, checklist,
        text: request.query && text.length > 1500 ? snippet : excerpt(text, 2800) }
    }))
    records.push(...batch.filter(Boolean))
  }
  return records.sort((a, b) => b.relevance - a.relevance || b.end.localeCompare(a.end) || a.name.localeCompare(b.name, 'zh-CN'))
}

export async function searchTasks(folder, input, today) {
  const request = taskRequest(input, today)
  const records = await matchingRecords(folder, request)
  const pages = Math.max(1, Math.ceil(records.length / PAGE_SIZE))
  const requested = Number(input.page)
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1
  const start = (page - 1) * PAGE_SIZE
  return {
    query: request.query, scope: request.scope, anchor: request.anchor, range: request.range, total: records.length, page, pages,
    records: records.slice(start, start + PAGE_SIZE).map(({ name, kind, start, end, snippet }) =>
      ({ name, kind, start, end, snippet })),
  }
}

const sourceOrder = ['goals', 'month', 'goal-review', 'week', 'journal', 'daily-ai', 'week-review']

function broadSelection(records, range) {
  const groups = new Map()
  for (const record of records) {
    const month = (range.start && record.start < range.start ? range.start : record.start).slice(0, 7)
    const group = groups.get(month) ?? []
    group.push(record)
    groups.set(month, group)
  }
  const selected = []
  const months = [...groups.keys()].sort().reverse()
  const batches = months.map((month) => {
    const group = groups.get(month).sort((a, b) => sourceOrder.indexOf(a.kind) - sourceOrder.indexOf(b.kind))
    const direct = group.filter(({ kind }) => kind === 'journal' || kind === 'daily-ai')
    if (!direct.length) return group
    const reports = group.filter((item) => !direct.includes(item))
    return [...new Set([
      ...reports.slice(0, 2), direct[0], direct.at(-1), direct[Math.floor(direct.length / 2)],
      ...reports.slice(2), ...direct.slice(1, -1),
    ])]
  })
  for (let index = 0; selected.length < 60 && batches.some((batch) => index < batch.length); index++) {
    for (const batch of batches) {
      if (batch[index]) selected.push(batch[index])
      if (selected.length === 60) break
    }
  }
  return selected
}

export async function taskEvidence(folder, request) {
  const matching = await matchingRecords(folder, request)
  const records = request.type === 'review' ? matching.filter(({ kind }) => kind !== 'daily-ai') : matching
  const chosen = request.query ? records.slice(0, 22) : broadSelection(records, request.range)
  const { start, end, label } = request.range
  const scopeText = start ? `${label}（${start} 至 ${end}）` : label
  const selected = chosen.map((item) => ({
    name: item.name, text: item.text,
    label: item.kind === 'daily-ai' ? `${item.name}（待并入整理记录）`
      : start && (item.start < start || item.end > end)
      ? `${item.name}（跨期，文件覆盖 ${item.start} 至 ${item.end}）` : item.name,
  }))
  const counts = records.reduce(({ tasks, completed }, item) => ({
    tasks: tasks + (item.checklist?.tasks ?? 0), completed: completed + (item.checklist?.completed ?? 0),
  }), { tasks: 0, completed: 0 })
  const material = await sourceContext(folder, selected, 32_000)
  const scopeNote = `范围：${scopeText}。找到 ${records.length} 份记录，提供其中 ${chosen.length} 份作为素材。`
  const countNote = counts.tasks ? `原始日志中的勾选条目为 ${counts.completed} / ${counts.tasks}，这是记录条目数，重复出现的事项需根据上下文核对。` : ''
  return { total: records.length, scopeText, sources: material.sources,
    text: [scopeNote, countNote, material.text].filter(Boolean).join('\n\n') }
}

import { attachmentLinks, documentInfo, goalFileInfo } from './storage.js'

export const PANEL = 'weekly'
export const EDIT_SIZE = 600
export const TASK_SCOPES = {
  all: '不限时间', week: '本周', 'last-week': '上周', month: '本月',
  'last-month': '上月', year: '今年', 'last-year': '去年', rolling: '近一年',
}
export const RECORD_KINDS = {
  journal: '每日日志', 'daily-ai': 'AI 整理', week: '周报', 'week-review': '周报评价',
  month: '月报', 'goal-review': '目标复盘', goals: '月度目标',
}

export function short(value, limit = 180) {
  const points = Array.from(String(value ?? ''))
  return points.length > limit ? points.slice(0, limit - 1).join('') + '…' : points.join('')
}

export function pagesOf(value, limit) {
  const characters = Array.from(value)
  const parts = []
  for (let at = 0; at < characters.length; at += limit) {
    parts.push(characters.slice(at, at + limit).join(''))
  }
  return parts.length ? parts : ['']
}

export function action(id, args) {
  return args ? { id, args } : id
}

export function text(value, tone) {
  return { type: 'text', text: typeof value === 'string' ? short(value, 1900) || '—' : value,
    ...(tone ? { tone } : {}) }
}

export function notice(value, tone = 'info') {
  return { type: 'callout', text: short(value, 1000), tone }
}

export function stack(...nodes) {
  const children = nodes.flat().filter(Boolean)
  if (children.length === 0) return text('暂无记录', 'muted')
  if (children.length <= 16) return { type: 'stack', children }
  const groups = []
  for (let at = 0; at < children.length; at += 16) groups.push({ type: 'stack', children: children.slice(at, at + 16) })
  return { type: 'stack', children: groups }
}

export function button(label, id, args, primary = false) {
  return { label, action: action(id, args), ...(primary ? { style: 'primary' } : {}) }
}

export function buttons(...items) {
  const available = items.flat().filter(Boolean)
  if (!available.length) return null
  if (available.length <= 4) return { type: 'actions', items: available }
  return stack({ type: 'actions', items: available.slice(0, 4) }, buttons(available.slice(4)))
}

export function row(title, subtitle, id, args, trailing) {
  return { title: short(title), ...(subtitle ? { subtitle: short(subtitle, 130) } : {}),
    ...(id ? { action: action(id, args) } : {}), ...(trailing ? { trailing: short(trailing, 24) } : {}) }
}

export function list(items, empty = '暂无记录') {
  return items.length ? { type: 'list', items } : text(empty, 'muted')
}

export function field(data, key, type, label, value, options = {}) {
  data[key] = value
  return { type, label, bind: `data.${key}`, ...options }
}

export function form(label, submit, children, args) {
  return { type: 'form', submit: action(submit, args), submitLabel: label, children }
}

export function choices(id, entries, selected, multi = false) {
  return { type: 'options', id, options: entries.map(([value, label]) => ({ value, label })),
    ...(selected === undefined ? {} : { selected }), ...(multi ? { multi: true } : {}) }
}

export function pager(page, pages, id, args) {
  if (pages <= 1) return null
  return stack(text(`第 ${page} / ${pages} 页`, 'muted'), buttons(
    page > 1 && button('上一页', id, { ...args, page: page - 1 }),
    page < pages && button('下一页', id, { ...args, page: page + 1 }),
  ))
}

export function readableMarkdown(source) {
  return source.replace(/^<!-- [^\r\n]+ -->\r?$\n?/gm, '')
    .replace(/^#{1,6} ([^\r\n]+)$/gm, '**$1**')
    .replace(/^[-+*] \[([ xX])\] /gm, (_line, checked) => checked === ' ' ? '☐ ' : '☑ ')
    .replace(/^[-+*] /gm, '• ')
}

export function sourcesOf(source) {
  const refs = new Map(attachmentLinks(source).map(({ ref, name, image }) => [ref, { ref, name, image }]))
  for (const match of source.matchAll(/(?<!!)\[([^\]\r\n]*)\]\(([^)\r\n]+)\)/g)) {
    let ref
    try { ref = decodeURIComponent(match[2].replace(/^<|>$/g, '')) } catch { continue }
    if (documentInfo(ref) || goalFileInfo(ref)) refs.set(ref, { ref, name: match[1] || ref })
  }
  return [...refs.values()]
}

function previewNodes(source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((value) => value.trim())
  const nodes = []
  let paragraph = []
  let fence = ''
  function flush() {
    const content = readableMarkdown(paragraph.join('\n')).trim()
    if (content) nodes.push(text(content))
    paragraph = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const delimiter = /^\s*([~\x60])\1{2,}/.exec(line)?.[1]
    if (delimiter) fence = fence === delimiter ? '' : fence || delimiter
    const heading = !fence && /^(#{1,6})\s+(.+)/.exec(line)
    if (heading) {
      flush()
      nodes.push({ ...text(heading[2]), style: { weight: 'semibold', size: heading[1].length === 1 ? 'title' : 'subtitle' } })
      continue
    }
    if (!fence && line.includes('|') && lines[i + 1]?.includes('|')) {
      const columns = cells(line)
      const rules = cells(lines[i + 1])
      if (columns.length <= 8 && columns.length === rules.length && rules.every((part) => /^:?-{3,}:?$/.test(part))) {
        const rows = []
        let next = i + 2
        while (next < lines.length && lines[next].includes('|') && rows.length < 50) {
          const values = cells(lines[next])
          if (values.length !== columns.length || values.some((value) => value.length > 160)) break
          rows.push(values)
          next++
        }
        if (rows.length && columns.every((value) => value.length > 0 && value.length <= 160)) {
          flush()
          nodes.push({ type: 'table', columns, rows })
          i = next - 1
          continue
        }
      }
    }
    paragraph.push(line)
  }
  flush()
  return nodes.length && nodes.length <= 40 ? nodes : [text(readableMarkdown(source) || '暂无正文')]
}

export function readText(source, page, heading = '', rich = true) {
  const pages = pagesOf(source, 1550)
  const at = Math.min(Math.max(page, 1), pages.length)
  const entire = Array.from(source).length <= 8000
  return { nodes: [
    heading && text(heading),
    ...(rich ? previewNodes(pages[at - 1]) : [text(readableMarkdown(pages[at - 1]) || '暂无正文')]),
    pager(at, pages.length, 'reading-page'),
  ], copy: entire ? source : pages[at - 1],
  label: entire ? '复制 Markdown' : '复制本页' }
}

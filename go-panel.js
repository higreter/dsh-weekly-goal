import { randomUUID } from 'node:crypto'
import { IMAGE_LIMIT, chatImageType, attachmentLinks, dayFileName, weekDates } from './storage.js'
import { archiveTaskNote } from './tasks.js'
import {
  PANEL, EDIT_SIZE, TASK_SCOPES, RECORD_KINDS, action, button, buttons, choices, field, form,
  list, notice, pager, pagesOf, readableMarkdown, readText, row, short, sourcesOf, stack, text,
} from './go-view.js'

const WORK_PANEL = 'weekly-work'
const AI_MENU = 'weekly-ai'
const CHAT_PANEL = 'weekly-chat'
// Leave space for the action envelope within Go's 4 KiB UTF-8 event limit.
const LONG_TEXT = 900
const nearLimit = (value) => Array.from(value).length >= LONG_TEXT - 100
const MODULES = {
  daily: { title: '每日日志', subtitle: '实际记录与待并入的整理稿', icon: 'note' },
  chat: { title: 'AI 对话', subtitle: '文字和图片、查任务、复盘', icon: 'chat' },
  weekly: { title: '周报', subtitle: '生成与评价周报', icon: 'calendar' },
  monthly: { title: '月报与目标', subtitle: '汇总周报，复盘月度目标', icon: 'goal' },
  manage: { title: '管理', subtitle: '工作区和历史版本', icon: 'folder' },
}
const AI_PAGES = {
  chat: { title: '对话', subtitle: '发文字或图片，整理成当天的日志', icon: 'chat' },
  tasks: { title: '查任务', subtitle: '按关键词和时间查找工作记录', icon: 'search' },
  reflection: { title: '复盘', subtitle: '和 AI 回顾进展，分析问题和下一步', icon: 'goal' },
}
const PAGE_TITLES = {
  history: '历史记录', 'history-document': '历史版本',
  workspaces: '工作区', document: '记录预览', sources: '资料来源', templates: '周报模板',
  template: '模板详情', writing: '模型设置', goal: '月度目标', models: '选择模型', threads: '历史对话',
  'chat-journal': '当天记录', 'chat-settings': '对话设置', 'chat-message': '完整消息', rename: '重命名对话', confirm: '确认操作',
}
const SUBPAGES = Object.keys(PAGE_TITLES)
const REFLECTION_SCOPES = [['', '仅当前对话'], ...Object.entries(TASK_SCOPES).filter(([scope]) => scope !== 'all')]
const promptForImages = '请根据这些图片整理我今天记录的内容，保留原文中的数值、单位和关键细节。'

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

function newState(scope, today) {
  return {
    scope, root: '', date: today, month: today.slice(0, 7), page: { name: 'home' }, back: [],
    editors: new Map(), prompts: new Map(), threads: {}, online: new Map(),
    chatDrafts: new Map(), organizedDrafts: new Map(),
    search: { q: '', scope: 'all', page: 1 }, history: { q: '', month: '', kind: '', page: 1 },
    notice: '', model: {}, template: '', showFree: false, listeners: new Set(), data: {},
  }
}

function formText(event, key, limit, optional = false) {
  const value = event.value?.values?.[`data.${key}`] ?? event.value?.value
  if (optional && value == null) return ''
  if (typeof value !== 'string' || Array.from(value).length > limit) throw new Error('输入内容超出允许的长度')
  return value
}

/** The native host renders JSON. It invokes the same operations as the desktop panel. */
export function mountGoPanel(ctx, api, today) {
  const go = ctx.dshGo
  if (typeof go?.panel !== 'function') return
  const states = new Map()
  let mounted = true
  ctx.effect?.(() => () => {
    mounted = false
    for (const state of states.values()) state.assistant?.sending?.controller.abort()
    states.clear()
  })
  const stateFor = (scope = {}) => {
    const key = scope.sessionId ?? ''
    let state = states.get(key)
    if (!state) {
      state = newState(scope.sessionId ? { sessionId: scope.sessionId } : {}, today())
      states.set(key, state)
    }
    return state
  }
  // Separate native feeds keep navigation and late model events out of the journal.
  function chatState(scope) {
    const work = stateFor(scope)
    if (!work.assistant) {
      work.assistant = {
        ...newState(work.scope, work.date), panel: CHAT_PANEL, page: { name: 'chat' },
        editors: work.editors, organizedDrafts: work.organizedDrafts,
      }
    }
    return work.assistant
  }

  function enterAssistant(work, name, date) {
    if (!Object.hasOwn(AI_PAGES, name)) return
    const s = chatState(work.scope)
    if (work.root && s.root !== work.root) {
      s.sending?.controller.abort()
      switchDate(s, work.date)
      s.root = work.root
      s.workspaces = work.workspaces
      s.webSearchAvailable = work.webSearchAvailable
      s.threads = {}
      s.chat = null
      s.matches = null
      s.model = work.model
    }
    if (date) switchDate(s, date)
    s.directory = null
    s.page = { name }
    s.back = []
    s.notice = ''
    return { refresh: CHAT_PANEL, open: 'panel:' + CHAT_PANEL }
  }

  const call = (s, path, values = {}) => api(path, { root: s.root, ...values })
  const refresh = (s) => { if (mounted) go.refresh?.(s.panel ?? WORK_PANEL, s.scope) }
  const redraw = () => ({ refresh: true })

  function patchData(s, patch) {
    s.data = { ...s.data, ...patch }
    for (const emit of s.listeners) emit(s.data)
    return { patch }
  }

  function publish(s, message) {
    s.notice = message
    return patchData(s, { status: message })
  }

  function open(s, name, args = {}) {
    s.back.push(s.page)
    s.page = { name, ...args }
    s.notice = ''
    return redraw()
  }

  function returnTo(s, name) {
    const index = s.back.findLastIndex((page) => page.name === name)
    s.page = s.back[index] ?? { name }
    s.back = index < 0 ? [] : s.back.slice(0, index)
    return redraw()
  }

  function start(s, label, work, done) {
    if (s.job) return { toast: '正在处理上一项操作' }
    s.job = label
    publish(s, label)
    void Promise.resolve().then(work).then((value) => {
      const message = done?.(value)
      s.notice = typeof message === 'string' ? message : '已完成'
    }).catch((error) => { s.notice = errorText(error) }).finally(() => {
      s.job = ''
      refresh(s)
    })
    return redraw()
  }

  async function ensureRoot(s) {
    if (s.root) return
    const bootstrap = await api('/bootstrap')
    s.workspaces = bootstrap.workspaces
    s.webSearchAvailable = bootstrap.webSearch === true
    const current = (ctx.get?.('sessions')?.list?.() ?? []).find((session) =>
      session.id === s.scope.sessionId || session.header?.id === s.scope.sessionId)
    s.root = s.workspaces.find(({ path }) => path === current?.header?.cwd)?.path ?? s.workspaces[0]?.path ?? ''
  }

  const dayKey = (s, organized = false) => JSON.stringify([s.root, s.date, organized])

  async function dayEditor(s, checkDisk = false, organized = false) {
    const key = dayKey(s, organized)
    let entry = s.editors.get(key)
    if (!entry || (checkDisk && !entry.dirty)) {
      const saved = await call(s, organized ? '/entry/ai' : '/entry', { date: s.date })
      if (!entry || entry.version !== saved.version) {
        entry = { key, token: randomUUID(), pages: pagesOf(saved.content, LONG_TEXT), page: 1, version: saved.version }
        s.editors.set(key, entry)
      }
    }
    return entry
  }

  async function saveDay(s, e, useLatest = false) {
    e.dirty = true
    if (e.saving) {
      await e.saving
      if (!useLatest && (e.conflict || !e.dirty)) return
      return saveDay(s, e, useLatest)
    }
    const [root, date, organized] = JSON.parse(e.key)
    const content = e.pages.join('')
    const report = (message) => {
      if (s.page.name === 'daily' && e.key === dayKey(s, Boolean(s.page.organized))) return publish(s, message)
    }
    const saving = (async () => {
      try {
        const expected = useLatest ? (await api(organized ? '/entry/ai' : '/entry', { root, date })).version : e.version
        const saved = await api(organized ? '/save/ai' : '/save', { root, date, content, expected })
        e.version = saved.version
        e.conflict = false
        e.dirty = e.pages.join('') !== content
        return report(e.dirty ? '正在保存…' : '已保存')
      } catch (error) {
        e.conflict = error?.status === 409
        const result = report(e.conflict ? '文件有新版本，当前草稿已保留' : errorText(error))
        if (!result) return { toast: (organized ? '整理记录' : '实际记录') + '未保存，请回到 ' + date + ' 检查草稿' }
        return e.conflict ? redraw() : result
      }
    })()
    e.saving = saving
    try {
      return await saving
    } finally {
      e.saving = null
    }
  }

  async function appendNote(s, content, date = s.date) {
    const key = JSON.stringify([s.root, date, true])
    if (s.editors.get(key)?.dirty) throw new Error('请先保存当天整理记录的改动')
    await call(s, '/journal/organized/add', { date, content })
    s.editors.delete(key)
    s.notice = `已加入 ${date} 的整理记录`
    return redraw()
  }

  const dateInput = (s, data, label = '日期', value = s.date) =>
    field(data, 'date', 'date', label, value, { onChange: action('date') })
  const openButton = (label, name, extra, primary) => button(label, 'open', { name, ...extra }, primary)
  const titleOf = (name) => AI_PAGES[name]?.title ?? MODULES[name]?.title ?? PAGE_TITLES[name] ?? '工作日志'

  function menu(entries = MODULES, actionId = 'module') {
    return list(Object.entries(entries).map(([name, item]) => ({
      ...row(item.title, item.subtitle, actionId, { name }), icon: item.icon,
    })))
  }

  function pageHeader(s, data) {
    if (s.page.name === 'chat' && s.root) return dateInput(s, data)
    const previous = s.back.at(-1)
    return stack(
      previous && buttons({ ...button(`‹ ${titleOf(previous.name)}`, 'back'), style: 'plain' }),
      { ...text(titleOf(s.page.name)), style: { size: 'title', weight: 'semibold' } })
  }

  function manage(s) {
    const workspace = s.workspaces?.find(({ path }) => path === s.root)
    return list([
      { ...row('工作区', workspace?.title, 'open', { name: 'workspaces' }), icon: 'workspace' },
      { ...row('历史记录', s.root ? '查看记录和备份' : '请先选择工作区',
        s.root ? 'open' : undefined, { name: 'history' }), icon: 'history' },
    ])
  }

  function summaryMetrics(first, second) {
    return { type: 'row', children: [first, second].map(([label, value]) => ({
      type: 'metric', label, value, tone: 'info',
    })) }
  }

  function canPickImages(caps) {
    return caps.features?.includes('files') && typeof go.readPickedFile === 'function'
  }

  function journalTarget(s, target) {
    if (s.page.name !== 'daily' || s.page.organized) return
    const entry = s.editors.get(dayKey(s))
    if (entry && !entry.conflict && entry.token === target?.token && entry.page === target.page) return entry
  }

  async function insertJournalImage(s, event) {
    const target = s.journalPicker
    s.journalPicker = null
    if (event.value?.status === 'error') return { toast: '选图失败，请重试' }
    if (event.value?.status !== 'selected' || !target) return
    const entry = journalTarget(s, target)
    if (!entry) return { toast: '日志已切换，请重新选择图片' }
    const file = event.value.files?.[0]
    if (!file) return { toast: '没有选中图片' }
    const bytes = Buffer.from(go.readPickedFile(file.handle))
    chatImageType(bytes)
    const { attachment } = await call(s, '/attachment/save', {
      date: s.date, name: file.name || '图片', data: bytes.toString('base64'),
    })
    if (journalTarget(s, target) !== entry) return { toast: '日志已变化，未插入图片' }
    const index = target.page - 1
    const body = entry.pages[index]
    const link = '![' + attachment.name + '](' + attachment.ref + ')\n'
    const combined = body + (body && !body.endsWith('\n') ? '\n' : '') + link
    // Keep the Markdown link intact even if this page has only a few characters left.
    if (Array.from(combined).length <= LONG_TEXT) entry.pages[index] = combined
    else {
      entry.pages.splice(index + 1, 0, combined.slice(body.length))
      entry.page++
    }
    entry.token = randomUUID()
    await saveDay(s, entry)
    return { ...redraw(), toast: entry.dirty ? '图片未保存，请检查日志' : '图片已插入实际记录' }
  }

  function journalEditor(data, entry, organized = false) {
    const name = organized ? '整理稿 · 确认并入后用于报告' : '今天做了什么？'
    const args = { token: entry.token, page: entry.page, organized }
    return stack(
      form('保存', 'save-day', [field(data, organized ? 'organizedBody' : 'body', 'textField',
        name, entry.pages[entry.page - 1], {
          multiline: true, maxLines: 8, maxLength: LONG_TEXT, onChange: action('save-day', args),
        })], args),
      entry.page === entry.pages.length && nearLimit(entry.pages.at(-1)) &&
        buttons(button('继续写同一天的日志', 'editor-add', { organized })),
      pager(entry.page, entry.pages.length, 'editor-page', { organized }),
      entry.conflict && buttons(button('载入磁盘版本', 'reload-day', { organized }),
        button('用草稿覆盖', 'overwrite-day', { organized })))
  }

  async function daily(s, data, caps) {
    const editingDraft = s.page.organized === true
    const [actual, organized] = await Promise.all([dayEditor(s, true), dayEditor(s, true, true)])
    const entry = editingDraft ? organized : actual
    const name = dayFileName(s.date, editingDraft)
    const attached = sourcesOf(entry.pages.join(''))
    const hasNotes = Boolean(organized.pages.join('').trim())
    const draft = s.organizedDrafts.get(organized.key)
    const comparison = s.page.comparison
    const tabs = choices('daily-mode', [
      ['actual', actual.dirty ? '实际记录 · 未保存' : '实际记录'],
      ['organized', organized.dirty ? '整理记录 · 未保存' : draft || comparison ? '整理记录 · 待确认' : hasNotes ? '整理记录 · 有内容' : '整理记录'],
    ], editingDraft ? 'organized' : 'actual')
    if (editingDraft && !hasNotes && !draft && !comparison && !entry.dirty && !s.page.manual) {
      return stack(dateInput(s, data), tabs,
        text('当天还没有整理记录。可以先聊聊今天做了什么，也可以自己写。', 'muted'),
        buttons(button('去 AI 对话', 'daily-chat', undefined, true), button('自己写', 'daily-write')))
    }
    if (editingDraft && !organized.conflict && (comparison || draft)) {
      return stack(dateInput(s, data), tabs, text({ $: 'data.status' }, 'muted'),
        comparison ? stack(
          { type: 'accordion', items: [{ label: '对照已有记录', children: journalPreview(comparison.current, dayFileName(s.date), '当天没有实际记录。') }] },
          showRecord(s, '仅追加以下内容', comparison.addition || '这些内容已在实际记录中'),
          buttons(comparison.addition && button('确认追加', 'merge-confirm', undefined, true),
            button('保留原记录', 'merge-cancel')))
          : stack(showRecord(s, '归并后的整理稿', draft.content),
            buttons(button('采用整理结果', 'organized-adopt', undefined, true), button('取消', 'organized-cancel'))))
    }
    return stack(
      dateInput(s, data), tabs,
      journalEditor(data, entry, editingDraft),
      text({ $: 'data.status' }, 'muted'),
      !editingDraft && !entry.conflict && (canPickImages(caps)
        ? buttons({ ...button('插入图片到原文', 'journal-pick', { token: entry.token, page: entry.page }), icon: 'image' })
        : text('当前连接不支持选图，请检查 DSH Go 和原生桥版本。', 'muted')),
      editingDraft && !entry.conflict && buttons(
        button('用 AI 再整理', 'organized-review'), button('并入实际记录', 'organized-merge', undefined, true)),
      { type: 'accordion', items: [{ label: '更多操作', children: [
        buttons(openButton(editingDraft ? '预览整理记录' : '预览实际记录', 'document', { ref: name })),
        attached.length > 0 && list(attached.slice(0, 8).map(({ name: title, ref, image }) =>
          row(title, image ? '图片' : '来源', 'open', { name: 'document', ref }))),
        attached.length > 8 && buttons(openButton('查看所有原文和附件', 'sources', { ref: name })),
      ].filter(Boolean) }] })
  }

  function showRecord(s, title, content, extra) {
    const shown = readText(content, s.page.part ?? 1, title, s.page.name !== 'chat')
    s.copy = shown.copy
    const refs = sourcesOf(content)
    s.sources = refs
    return stack(shown.nodes,
      buttons(content && button(shown.label, 'copy'), refs.length > 0 && openButton('资料来源', 'sources'),
        ...(extra ?? [])))
  }

  async function document(s) {
    const info = await call(s, '/evidence', { ref: s.page.ref })
    if (info.kind !== 'image') return showRecord(s, info.name, info.content ?? '', [
      info.kind !== 'data' && info.kind !== 'goals' &&
        openButton('历史版本', 'history-document', { ref: info.name }),
    ])
    const { attachment } = await call(s, '/attachment', { ref: s.page.ref })
    return stack(text(info.name),
      attachment.bytes.length <= 17000
        ? { type: 'image', src: `data:${attachment.mime};base64,${attachment.bytes.toString('base64')}`, alt: info.name }
        : text('原图已保存。网页界面提供完整预览，原生面板可在对话里用 AI 读图。', 'muted'),
      s.panel === CHAT_PANEL && s.back.at(-1)?.name !== 'chat-message' && !s.back.at(-1)?.organized && buttons(button('用 AI 读这张图', 'read-images', { ref: s.page.ref, date: info.start })))
  }

  function tasks(s, data) {
    const { q, scope } = s.search
    const found = s.matches
    return stack(
      form('查找记录', 'search', [
        field(data, 'query', 'textField', '任务关键词', q, { maxLength: 160, placeholder: '项目名、任务名或关键词' }),
        field(data, 'scope', 'select', '时间范围', scope, { options: Object.entries(TASK_SCOPES).map(([value, label]) => ({ value, label })) }),
      ]),
      found ? text(`${found.range.label} · ${found.total} 份记录`, 'muted') : text('按关键词或时间查工作记录。', 'muted'),
      found && list(found.records.map((item) => row(item.name, item.snippet, 'open', { name: 'document', ref: item.name },
        RECORD_KINDS[item.kind])), '没有匹配的记录'),
      found && pager(found.page, found.pages, 'search-page'),
      found?.records.length > 0 && buttons(button('保存本页摘录', 'save-search')),
    )
  }

  // Keep the list in view and render just one paginated report on small screens.
  const reportPeriod = (s) => s.page.name === 'weekly' ? weekDates(s.date)[0] : s.month

  function reportList(s, data, empty) {
    const weekly = s.page.name === 'weekly'
    const period = reportPeriod(s)
    const labels = weekly ? { summary: '周报', review: '周报评价' } : { summary: '月报', review: '目标达成情况' }
    const selected = s.page.report?.period === period ? s.page.report.kind : null
    const rows = Object.keys(labels).filter((kind) => data[kind]).map((kind) => {
      const report = data[kind]
      const opened = kind === selected
      return row(labels[kind], report.name + (report.stale ? ' · 依据已更新' : ''),
        'report-toggle', { period, kind: opened ? '' : kind }, opened ? '收起' : '展开')
    })
    const current = selected && data[selected]
    return stack(list(rows, empty), current && showRecord(s, labels[selected], current.content, [
      openButton('单独查看', 'document', { ref: current.name }),
      button('收起正文', 'report-toggle', { period, kind: '' }),
    ]))
  }

  function revealReport(s, kind, message) {
    const page = s.page
    const period = reportPeriod(s)
    const root = s.root
    return () => {
      if (s.page === page && s.root === root && reportPeriod(s) === period) {
        page.report = { period, kind }
        page.part = 1
      }
      return message
    }
  }

  function reportSettings(s, data) {
    const draft = s.page.draft
    if (!draft) return text('请从周报或月报打开模型设置。')
    const selected = draft.choices.find((item) => item.id === draft.preset)
    const args = { token: draft.token }
    return stack(
      list([row('选择模型', s.model.model || 'DSH 默认模型', 'open', { name: 'models' })]),
      text(draft.kind === 'month' ? '月报模板与提示词' : '周报评价模板与提示词'),
      draft.warning && notice(draft.warning, 'bad'),
      choices('writing-select', draft.choices.map((item) => [item.id, item.label]), draft.preset),
      text(selected.body),
      text(draft.hint, 'muted'),
      form('保存设置', 'writing-save', [
        field(data, 'writingPrompt', 'textField', draft.preset === 'custom' ? '自定义提示词' : '补充提示词（可选）',
          draft.prompt, { multiline: true, maxLines: 7, maxLength: draft.limit, onChange: action('writing-change', args) }),
      ], args),
      text('模板与提示词保存在当前工作区，下次生成时使用。', 'muted'),
      buttons(button('取消修改', 'back'), button('恢复默认', 'writing-reset', args)))
  }

  async function weekly(s, data) {
    const week = await call(s, '/week', { start: s.date })
    s.page.writing = week.writing
    const total = week.days.reduce((sum, day) => sum + day.tasks, 0)
    const checked = week.days.reduce((sum, day) => sum + day.completed, 0)
    return stack(dateInput(s, data, '选择周内日期'),
      text(week.start + ' 至 ' + week.end, 'muted'),
      summaryMetrics(['记录天数', week.days.filter((day) => day.hasEntry).length + ' / 7'], ['已完成任务', checked + ' / ' + total]),
      buttons(button(week.summary ? '重新生成周报' : '生成周报', 'week-generate', undefined, true),
        week.summary && button(week.review ? '重新评价' : 'AI 评价周报', 'week-evaluate')),
      reportList(s, week, '可先添加每日日志，再生成周报。'),
      list([row('模型设置', '', 'writing-open', { kind: 'week-review' }), row('周报模板', '', 'open', { name: 'templates' })]),
      list(week.days.map((day) => row(day.date, day.hasEntry ? '有日志' : '暂无日志', 'jump-day', { date: day.date }))))
  }

  async function monthly(s, data) {
    const result = await call(s, '/month', { month: s.month })
    s.page.writing = result.writing
    // Leave space for an expanded report even when all 30 goals have long criteria.
    // The goal editor always reads the complete title and criterion from the file.
    const previewSize = Math.min(130, Math.floor(1800 / Math.max(result.goals.length, 1)))
    return stack(dateInput(s, data, '选择月内日期', s.month + '-01'),
      summaryMetrics(['记录天数', result.journalDays + ' 天'], ['本月周报', result.weeks.filter((week) => week.hasReport).length + ' 份']),
      buttons(button(result.summary ? '重新生成月报' : '生成月报', 'month-generate', undefined, true),
        button('模型设置', 'writing-open', { kind: 'month' })),
      reportList(s, result, '暂无月报或目标复盘'),
      text(`本月目标 · ${result.goals.length} 项`),
      list(result.goals.map((goal, index) => row(short(goal.title, previewSize), short(goal.criterion, previewSize),
        'open', { name: 'goal', index })),
        '可以为本月工作写下目标和验收标准。'),
      buttons(result.goals.length < 30 && openButton('添加目标', 'goal', { index: -1 }),
        result.goals.length > 0 && button('复盘本月目标', 'month-evaluate')),
      list(result.weeks.map((week) => row(week.key, week.hasReview ? '已评价' : week.hasReport ? '有周报' : '暂无周报',
        'jump-week', { date: week.start }))))
  }

  async function models(s) {
    const catalog = s.catalog?.root === s.root ? s.catalog : null
    s.modelRows = catalog?.groups.flatMap(({ id: provider, name: group, models }) =>
      models.filter(({ id }) => s.showFree || !(provider.endsWith('-free') || id.startsWith('free:')))
        .map(({ id: model, name, inputModalities }) => ({ provider, model, name, group, image: inputModalities?.includes('image') }))) ?? []
    const pages = Math.max(1, Math.ceil(s.modelRows.length / 10))
    const page = Math.min(s.page.page ?? 1, pages)
    const offset = (page - 1) * 10
    return stack(text(s.model.model ? `已选 ${s.model.model}` : '使用 DSH 默认模型'),
      buttons(button('使用默认模型', 'model-select', { index: -1 }), button('读取模型列表', 'models-load'),
        button(s.showFree ? '隐藏免费通道' : '显示免费通道', 'model-free')),
      list(s.modelRows.slice(offset, offset + 10).map((model, index) =>
        row(model.name, short([model.group, model.model].join(' · '), 130), 'model-select', { index: offset + index },
          model.image ? '支持图片' : undefined)),
      catalog ? '当前没有可选模型。可以使用 DSH 默认模型。' : '从 DSH 读取模型列表后可以切换模型。'),
      pager(page, pages, 'list-page'))
  }

  async function templates(s) {
    const { templates: available } = await call(s, '/templates')
    const all = [{ id: '', name: '默认四段结构' }, ...available]
    const pages = Math.ceil(all.length / 10)
    const page = Math.min(s.page.page ?? 1, pages)
    return stack(buttons(openButton('新建模板', 'template', { edit: true, id: '' })),
      list(all.slice((page - 1) * 10, page * 10).map((item) =>
        row(item.name, item.description, 'open', { name: 'template', id: item.id },
          (item.id || '') === s.template ? '已选' : undefined))),
      pager(page, pages, 'list-page'))
  }

  async function template(s, data) {
    const id = s.page.id || ''
    const custom = id.startsWith('custom:')
    if (!s.page.edit) {
      const report = await call(s, '/template/preview', { id })
      const dates = weekDates(s.date)
      const rendered = report.content.replaceAll('<起止日期>', dates[0] + ' 至 ' + dates[6])
      return stack(buttons(
        openButton('编辑模板', 'template', { id, edit: true, fromTemplate: true }, true),
        button('使用此模板', 'template-select', { id }),
        custom && openButton('删除模板', 'confirm', { target: 'template', title: report.name, value: id.slice(7) })),
      showRecord(s, report.name, rendered))
    }
    if (!s.page.draft) {
      let saved = { name: '', body: '' }
      if (custom) saved = await call(s, '/template/get', { name: id.slice(7) })
      else if (s.page.fromTemplate) {
        const original = await call(s, '/template/preview', { id })
        saved = { name: original.copyName, body: original.content }
      }
      s.page.draft = {
        name: saved.name, original: custom ? saved.name : '', expected: saved.version,
        pages: pagesOf(saved.body, EDIT_SIZE), page: 1, token: randomUUID(),
      }
    }
    const draft = s.page.draft
    return stack(form('保存并预览', 'template-save', [
      field(data, 'name', 'textField', '模板名称', draft.name, { required: true, maxLength: 60,
        onChange: action('template-change', { token: draft.token }) }),
      field(data, 'body', 'textField', '模板 Markdown', draft.pages[draft.page - 1], {
        multiline: true, maxLines: 8, maxLength: EDIT_SIZE, onChange: action('template-change', { token: draft.token, page: draft.page }),
      }),
    ], { token: draft.token, page: draft.page }), pager(draft.page, draft.pages.length, 'editor-page'),
    buttons(button('继续写模板', 'editor-add')))
  }

  async function goal(s, data) {
    const result = await call(s, '/month', { month: s.month })
    const index = s.page.index
    const target = result.goals[index] ?? { title: '', criterion: '' }
    s.goalSnapshot = result
    return stack(form('保存目标', 'goal-save', [
      field(data, 'title', 'textField', '目标', target.title, { required: true, maxLength: 120 }),
      field(data, 'criterion', 'textField', '验收标准', target.criterion, { multiline: true, maxLines: 4, maxLength: 500 }),
    ], { index, version: result.goalsVersion }),
    index >= 0 && buttons(openButton('移除目标', 'confirm', { target: 'goal', title: target.title, index, version: result.goalsVersion })))
  }

  function history(s, data) {
    const result = s.historyResults
    return stack(form('查找历史和备份', 'history-search', [
      field(data, 'query', 'textField', '搜索文件名或正文', s.history.q, { maxLength: 160 }),
      field(data, 'date', 'date', '月份（任意一天）', s.history.month ? s.history.month + '-01' : ''),
      field(data, 'kind', 'select', '记录类型', s.history.kind || 'all', { options: [
        { label: '全部类型', value: 'all' },
        ...Object.entries(RECORD_KINDS).filter(([value]) => value !== 'goals').map(([value, label]) => ({ value, label })),
      ] }),
    ]), s.history.month && buttons(button('清除月份筛选', 'history-clear-month')),
    result && text(`${result.total} 份记录`, 'muted'),
    result && list(result.records.map((item) => row(item.name, item.excerpt,
      'open', { name: 'history-document', ref: item.name, revision: item.revision },
      item.current ? RECORD_KINDS[item.kind] : '仅备份')), '没有找到匹配的记录'),
    result && pager(result.page, result.pages, 'history-page'))
  }

  async function historyDocument(s) {
    const { ref, revision } = s.page
    const current = await call(s, '/history/document', { name: ref })
    const versions = current.versions
    const deleteRecord = (current.current || versions.length > 0) && row('删除记录及全部备份', '', 'open', {
      name: 'confirm', target: 'delete-document', title: current.name, ref,
      count: versions.length, expected: current.deletionVersion,
    })
    if (revision) {
      const selected = versions.find((item) => item.id === revision)
      const all = row('查看全部版本', '', 'open', { name: 'history-document', ref })
      if (!selected) return stack(notice('这个备份已不存在'), list([all]))
      let preview
      try {
        const record = await call(s, '/history/version', { name: ref, id: revision })
        preview = showRecord(s, '备份正文', record.content)
      } catch (error) {
        preview = notice(errorText(error), 'bad')
      }
      const target = { name: 'confirm', title: current.name, ref, revision, stamp: selected.stamp }
      return stack(text(current.name), text(`备份于 ${selected.stamp}`, 'muted'),
        list([
          row('恢复此版本', '', 'open', { ...target, target: 'restore', expected: current.version }),
          row('删除此备份', '', 'open', { ...target, target: 'delete-backup' }),
          deleteRecord,
          all,
        ]),
        preview)
    }
    const pages = Math.max(1, Math.ceil(versions.length / 8))
    const page = Math.min(s.page.page ?? 1, pages)
    return stack(text(current.name),
      deleteRecord && list([deleteRecord]),
      list(versions.slice((page - 1) * 8, page * 8).map((item) =>
        row(item.stamp, '', 'open', { name: 'history-document', ref, revision: item.id })), '暂无备份'),
      pager(page, pages, 'list-page'),
      current.current ? showRecord(s, '当前版本', current.content) : text('当前没有正文', 'muted'))
  }

  async function workspaces(s) {
    s.workspaces = (await api('/bootstrap')).workspaces
    const page = s.page.page ?? 1
    const offset = (page - 1) * 12
    return stack(list(s.workspaces.slice(offset, offset + 12).map((item, index) => row(item.title, item.path,
      'workspace', { index: offset + index }, item.path === s.root ? '当前' : undefined)), '暂无工作区'),
    pager(page, Math.ceil(s.workspaces.length / 12), 'list-page'))
  }

  const chatMode = (s) => s.page.name === 'reflection' || s.page.mode === 'reflection' ? 'reflection' : 'chat'
  // Directory reads touch every conversation. Reuse metadata when navigating
  // within a thread, but always load the requested message window from disk.
  async function conversationList(s, mode, reload = false) {
    if (reload || !s.directory) {
      const root = s.root
      const response = await call(s, '/chat/threads', { preview: '1' })
      if (s.root !== root) throw new Error('工作区已切换')
      s.directory = response.conversations
    }
    return s.directory.filter((item) => Boolean(item.reviewThread) === (mode === 'reflection'))
  }

  async function thread(s, mode, before) {
    const conversations = await conversationList(s, mode)
    const id = s.threads[mode] ??= conversations[0]?.id ?? randomUUID()
    const result = await call(s, '/chat/thread', { id, ...(before ? { before } : {}), limit: 5 })
    return { ...result, id, title: conversations.find((item) => item.id === id)?.title, mode }
  }

  function draftOf(s, id) {
    const key = JSON.stringify([s.root, id, chatMode(s) === 'reflection' ? '' : s.date])
    let draft = s.prompts.get(key)
    if (!draft) {
      draft = { parts: [], text: '', photos: [], refs: [] }
      s.prompts.set(key, draft)
    }
    return draft
  }

  const WINDOW_SIZE = 1800
  function bubbles(turn, live = false) {
    const count = turn.imageCount ? ' · ' + turn.imageCount + ' 张图' : ''
    const chatMine = '我 · ' + turn.date + count + '\n' + short(turn.prompt, 300)
    const who = turn.task && !turn.model ? '查找结果' : turn.webSources?.length ? 'AI · 联网' : 'AI'
    const reply = readableMarkdown(turn.reply.trimStart())
    if (!live) return { chatMine, chatWindow: short(who + '\n' + reply, WINDOW_SIZE) }
    const seconds = Math.floor((Date.now() - turn.started) / 1000)
    const tail = Array.from(reply).slice(-450).join('')
    return { chatMine, chatWindow: tail ? (tail.length < reply.length ? '…' : '') + tail
      : '等待回复中 · ' + seconds + ' 秒' + (seconds >= 10 ? '\n可以离开页面，稍后回来查看。' : '') }
  }

  function bubble(content, mine) {
    return { ...stack(text(content)), style: { card: mine ? 'tinted' : 'plain', padding: 'S', gap: 'S' } }
  }

  // Saved messages must survive a missing or stale Go data subscription.
  // Only the response currently being generated needs a live binding.
  function savedPair(turn, latest) {
    const { chatMine, chatWindow } = bubbles(turn)
    const mine = latest ? chatMine : short(chatMine.replace(/\s+/g, ' '), 105)
    const reply = latest ? chatWindow : short(chatWindow.replace(/\s+/g, ' '), 220)
    const detail = turn.imageCount ? '查看图片与消息' : turn.webSources?.length ? '查看消息与来源'
      : mine.endsWith('…') || reply.endsWith('…') ? '展开完整消息' : ''
    return [
      mine.split('\n').length > 6 || mine.length > 220
        ? { type: 'textField', label: '我 · 上下滑动阅读', value: mine, readOnly: true,
            multiline: true, maxLines: 4, maxLength: WINDOW_SIZE }
        : bubble(mine, true),
      reply.length > 260 || reply.split('\n').length > 7
        ? { type: 'textField', label: 'AI · 上下滑动阅读', value: reply, readOnly: true,
            multiline: true, maxLines: 7, maxLength: WINDOW_SIZE }
        : bubble(reply, false),
      detail && list([row(detail, '', 'open', { name: 'chat-message', id: turn.id })]),
    ]
  }

  function chatFeed(s, data, conversation) {
    const { turns } = conversation
    const live = activeReply(s)
    data.sending = Boolean(live)
    const visible = turns.slice(s.page.before ? -5 : live ? -1 : -3)
    const earlier = visible.length && (conversation.hasEarlier || turns.length > visible.length)
    const latest = !live && !s.page.before ? turns.at(-1) : null
    if (live) Object.assign(data, bubbles(s.sending, true))
    return stack(
      earlier && list([{ ...row('查看更早的消息', '', 'chat-older', { before: visible[0].id }), icon: 'history' }]),
      !visible.length && !live && text(conversation.mode === 'reflection'
        ? '聊聊预期和结果，找出原因和下一步。' : '可以发文字或图片。聊完再整理，消息不会自动写入日志。', 'muted'),
      visible.flatMap((turn) => savedPair(turn, turn === latest)),
      live && bubble(short(data.chatMine.replace(/\n{2,}/g, '\n'), 180), true),
      live && field(data, 'chatWindow', 'textField', 'AI 正在回复', data.chatWindow,
        { readOnly: true, multiline: true, maxLines: 7, maxLength: WINDOW_SIZE }))
  }

  function activeReply(s, live = s.sending) {
    return live && s.root === live.root && s.page.name === live.mode && !s.page.before &&
      s.threads[live.mode] === live.id && s.chat?.id === live.id && (live.mode === 'reflection' || s.date === live.date)
  }

  function journalPreview(content, ref, empty) {
    const parts = []
    let bytes = 0
    for (const part of pagesOf(readableMarkdown(content), 1750)) {
      if (!part) break
      bytes += Buffer.byteLength(JSON.stringify(part))
      if (bytes > 6000) {
        parts.push(list([row('查看全文', '', 'open', { name: 'document', ref })]))
        break
      }
      parts.push(text(part))
    }
    return parts.length ? parts : [text(empty, 'muted')]
  }

  const chatDraftKey = (s) => JSON.stringify([s.root, s.date, s.chat?.id])

  function activeSummary(s, value) {
    if (s.page.name !== 'chat' || s.page.before || s.chat?.id !== s.threads.chat) return
    const draft = s.chatDrafts.get(chatDraftKey(s))
    if (draft && (!value?.token || value.token === draft.token)) return draft
  }

  function summaryCard(s, data, summary) {
    const { editor, token, turnCount, batchCount } = summary
    const args = { token, page: editor?.page }
    const body = editor ? [
      form('保存修改', 'chat-summary-save', [
        field(data, 'summaryBody', 'textField', '整理稿正文（Markdown）', editor.pages[editor.page - 1], {
          multiline: true, maxLines: 8, maxLength: EDIT_SIZE, onChange: action('chat-summary-change', args),
        }),
      ], args),
      pager(editor.page, editor.pages.length, 'chat-summary-page', { token }),
      buttons(button('取消修改', 'chat-summary-revert', { token }),
        editor.page === editor.pages.length && button('继续写整理稿', 'chat-summary-append', args)),
    ] : [
      showRecord(s, '', summary.content, [button('编辑整理稿', 'chat-summary-edit', { token })]),
      buttons(button('加入整理记录', 'chat-summary-add', { token }, true), button('关闭整理稿', 'chat-summary-cancel', { token })),
    ]
    return {
      ...stack(
        { ...text('本次对话整理稿 · ' + (editor ? '编辑中' : '待确认')), style: { size: 'subtitle', weight: 'semibold' } },
        text(s.date + ' · ' + turnCount + ' 轮对话' + (batchCount > 1 ? ' · 分 ' + batchCount + ' 段汇总' : ''), 'muted'),
        ...body),
      style: { card: 'tinted', padding: 'M', gap: 'S' },
    }
  }

  async function chatView(s, data, caps) {
    const mode = chatMode(s)
    const conversation = await thread(s, mode, s.page.before)
    const reviewing = mode === 'reflection'
    const id = conversation.id
    const draft = draftOf(s, id)
    s.chat = conversation
    const feed = chatFeed(s, data, conversation)
    if (s.page.before) return stack(feed, list([
      s.page.newer?.length > 1 && row('查看后面的消息', '', 'chat-newer'),
      row('回到最新消息', '', 'chat-latest'),
    ].filter(Boolean)))

    const online = s.webSearchAvailable && s.online.get(id) === true
    const summary = !reviewing && s.chatDrafts.get(chatDraftKey(s))
    const args = { id, date: s.date }
    const pending = [
      ...draft.photos.map(({ name, token }) => row(name, '待发送', 'drop-photo', { ...args, token }, '移除')),
      ...draft.refs.map((ref, i) => row('日志图片 ' + (i + 1), '待发送', 'drop-photo', { ...args, ref }, '移除')),
    ]
    const header = list([{ ...row(conversation.title || (reviewing ? '新复盘' : '新对话'),
      '', 'open', { name: 'threads', mode }, '历史对话 ›'), icon: 'chat' }])
    const tools = [
      button(reviewing ? '新复盘' : '新对话', 'chat-new'),
      !reviewing && openButton('当天记录', 'chat-journal'),
      openButton('设置', 'chat-settings', { mode }),
    ].filter(Boolean)
    if (data.sending) return stack(header, feed,
      buttons(button('停止回复', 'chat-stop', { request: s.sending.request }), button('刷新进度', 'refresh')))
    return stack(header,
      { type: 'row', children: tools.map((item) => buttons({ ...item, style: 'plain' })) },
      s.sending && s.sending.root === s.root && list([row('AI 正在回复另一段对话', short(s.sending.prompt, 36),
        'chat-resume', { request: s.sending.request }, '返回查看')]),
      feed,
      draft.error && notice(draft.error, 'warn'),
      pending.length && list(pending),
      draft.parts.length > 0 && stack(
        text('待发送 · ' + draft.parts.length + ' 段，重启引擎后清空', 'muted'),
        list(draft.parts.map((part, index) => row(short(part, 48), '', 'chat-part-remove', { ...args, index }, '移除')))),
      form(draft.error ? '重新发送' : '发送', 'chat-send', [
        field(data, 'prompt', 'textField', reviewing ? '复盘消息' : '发消息', draft.text,
          { multiline: true, maxLines: 4, maxLength: LONG_TEXT,
            placeholder: pending.length ? '可补充说明，或直接发送图片' : '输入消息…',
            onChange: action('chat-draft', args) }),
      ], args),
      buttons(canPickImages(caps) && pending.length < 4 && { ...button('发图片给 AI', 'pick-image', args), icon: 'image' },
        nearLimit(draft.text) && button('分段写长消息', 'chat-part', args),
        !reviewing && !summary && conversation.turns.length > 0 && button('整理这次对话', 'chat-summary')),
      !canPickImages(caps) && text('当前连接不支持选图，请检查 DSH Go 和原生桥版本。', 'muted'),
      s.webSearchAvailable && field(data, 'webSearch', 'toggle', '联网搜索', online, { onChange: action('chat-web-search', { id }) }),
      summary && summaryCard(s, data, summary))
  }

  async function chatJournal(s) {
    const draft = draftOf(s, s.threads.chat)
    const [actual, organized] = await Promise.all([
      call(s, '/entry', { date: s.date }), call(s, '/entry/ai', { date: s.date }),
    ])
    const all = attachmentLinks(actual.content).filter((item) => item.image)
    s.photoList = all
    const offset = (s.imagePage ?? 0) * 8
    const photos = all.slice(offset, offset + 8)
    return stack(text('实际记录 · ' + s.date), ...journalPreview(actual.content, dayFileName(s.date), '当天还没有实际记录。'),
      photos.length && text('选择随下一条消息发送的原图', 'muted'),
      photos.length && choices('chat-images', photos.map((item) => [item.ref, short(item.name, 45)]),
        draft.refs.filter((ref) => photos.some((item) => item.ref === ref)), true),
      all.length > 8 && pager((s.imagePage ?? 0) + 1, Math.ceil(all.length / 8), 'image-page'),
      text('整理记录'), ...journalPreview(organized.content, dayFileName(s.date, true), '当天还没有整理记录。'))
  }

  function chatMessage(s) {
    const turn = s.chat?.turns.find((item) => item.id === s.page.id)
    if (!turn) return text('这条消息已不可用', 'muted')
    const sources = (turn.webSources ?? []).flatMap(({ title, url }, index) =>
      typeof url === 'string' && url.startsWith('https://')
        ? [row(title, '', 'chat-source', { id: turn.id, index })] : [])
    return stack(
      showRecord(s, turn.date, `**我**\n\n${turn.prompt}\n\n**AI**\n\n${turn.reply}`),
      turn.images?.length && list(turn.images.map((ref, i) =>
        row('图片 ' + (i + 1), '', 'open', { name: 'document', ref }))),
      turn.images?.length && !turn.reviewThread && buttons(button('把原图加入整理记录', 'stage-photos', { id: turn.id })),
      sources.length > 0 && list(sources))
  }

  async function chatSettings(s, data) {
    const mode = chatMode(s)
    const conversation = await thread(s, mode)
    s.chat = conversation
    const reviewing = mode === 'reflection'
    const hasTurns = conversation.turns.length > 0
    return stack(
      list([
        row('选择模型', s.model.model, 'open', { name: 'models' }),
        hasTurns && row('重命名对话', '', 'open', { name: 'rename', mode }),
        hasTurns && row('删除对话', '', 'open', {
          name: 'confirm', target: 'chat', title: conversation.title || '当前对话', value: conversation.id, mode,
        }),
      ].filter(Boolean)),
      reviewing && choices('discussion-scope', REFLECTION_SCOPES,
        s.reflectionScopes?.[conversation.id] ?? conversation.turns.at(-1)?.reviewScope ?? ''),
      !reviewing && field(data, 'includeToday', 'toggle', '参考当天日志和整理记录', s.includeToday !== false, { onChange: action('include-today') }),
      !reviewing && field(data, 'memory', 'toggle', '参考近期日志和报告', s.memory !== false, { onChange: action('memory') }))
  }

  async function threads(s) {
    const conversations = await conversationList(s, chatMode(s), true)
    const page = s.page.page ?? 1
    return stack(list(conversations.slice((page - 1) * 12, page * 12).map(({ id, title, lastDate, preview, count }) =>
      row(title, preview || lastDate, 'chat-select', { id }, lastDate + (count ? ' · ' + count + ' 轮' : ''))), '还没有保存的对话'), pager(page, Math.ceil(conversations.length / 12), 'list-page'))
  }

  async function rename(s, data) {
    const current = await thread(s, chatMode(s))
    return stack(form('保存名称', 'chat-title', [
      field(data, 'name', 'textField', '对话名称', s.page.suggestion ?? current.title ?? '', { maxLength: 60, required: true }),
    ], { id: current.id }), buttons(button('根据内容拟标题', 'chat-title-suggest', { id: current.id })))
  }

  async function sources(s) {
    const refs = s.page.ref ? sourcesOf((await call(s, '/evidence', { ref: s.page.ref })).content || '') : (s.sources ?? [])
    const page = s.page.page ?? 1
    return stack(list(refs.slice((page - 1) * 12, page * 12).map(({ name, ref, image }) =>
      row(name, image ? '图片' : '原始记录', 'open', { name: 'document', ref })), '暂无可打开的来源'),
    pager(page, Math.ceil(refs.length / 12), 'list-page'))
  }

  function confirm(s) {
    const titles = {
      chat: '删除对话', goal: '移除目标', template: '删除模板', restore: '恢复备份',
      'delete-backup': '删除备份', 'delete-document': '删除记录及备份',
    }
    const label = titles[s.page.target]
    const version = s.page.stamp ? `\n备份于 ${s.page.stamp}` : ''
    const operation = s.page.target === 'delete-document' ? `永久删除记录及 ${s.page.count} 份备份`
      : s.page.target === 'delete-backup' ? '永久删除备份' : label
    return stack(notice(`${operation} · ${s.page.title}${version}`, 'warn'), {
      type: 'confirm', id: 'confirm', confirmLabel: label, cancelLabel: '取消',
    })
  }

  const views = {
    daily, tasks, weekly, monthly, chat: chatView, reflection: chatView, models, templates, template,
    writing: reportSettings, goal, manage, history, 'history-document': historyDocument, workspaces, document, threads, rename, sources, confirm,
    'chat-journal': chatJournal, 'chat-settings': chatSettings, 'chat-message': chatMessage,
  }

  function loadModels(s) {
    const root = s.root
    return start(s, '正在读取模型列表…', () => api('/options', { root }), (catalog) => {
      s.catalog = { ...catalog, root }
      return catalog.groups.length ? '模型列表已加载' : '可以使用 DSH 默认模型'
    })
  }

  function lookupTasks(s) {
    const values = { root: s.root, anchor: today(), ...s.search }
    s.matches = null
    if (!values.q && values.scope === 'all') return redraw()
    return start(s, '正在查找任务…', () => api('/tasks/search', values), (result) => {
      if (s.root === values.root && s.search.q === values.q && s.search.scope === values.scope && s.search.page === values.page) {
        s.matches = result
      }
      return `查到 ${result.total} 份记录`
    })
  }

  function lookupHistory(s) {
    const values = { root: s.root, ...s.history }
    s.historyResults = null
    return start(s, '正在查找历史记录…', () => api('/history', values), (result) => {
      if (s.root === values.root && s.history.q === values.q && s.history.month === values.month &&
          s.history.kind === values.kind && s.history.page === values.page) s.historyResults = result
      return `查到 ${result.total} 份记录`
    })
  }

  async function currentEditor(s, organized) {
    if (s.page.name === 'daily') return dayEditor(s, false, organized)
    if (s.page.name === 'template' && s.page.draft) return s.page.draft
    throw new Error('请先打开编辑页')
  }

  async function updateDay(s, event) {
    if (s.page.name !== 'daily') return
    const organized = event.value?.organized === true
    const entry = await dayEditor(s, false, organized)
    // An edit may arrive after a tab switch. Its token and page still
    // identify the right file, even when the other editor is visible.
    if (organized && !entry.conflict && (s.page.comparison || s.organizedDrafts.has(entry.key))) return
    if (entry.token !== event.value?.token || entry.page !== event.value?.page) return
    const showMore = nearLimit(entry.pages[entry.page - 1])
    entry.pages[entry.page - 1] = formText(event, organized ? 'organizedBody' : 'body', LONG_TEXT)
    entry.dirty = true
    if (entry.conflict) return publish(s, '有保存冲突，当前草稿已保留')
    const result = await saveDay(s, entry)
    return !showMore && nearLimit(entry.pages[entry.page - 1]) ? redraw() : result
  }

  function switchDate(s, date) {
    dayFileName(date)
    s.date = date
    delete s.page.comparison
    delete s.page.manual
    s.page.part = 1
    s.imagePage = 0
  }

  async function saveGoal(s, index, version, value) {
    const snapshot = s.goalSnapshot
    if (!snapshot || version !== snapshot.goalsVersion) throw new Error('目标已更新，请重新打开目标')
    const next = snapshot.goals.slice()
    if (index === -1 && value) next.push(value)
    else if (next[index] && value) next[index] = value
    else if (next[index] && !value) next.splice(index, 1)
    else throw new Error('这个目标已不存在')
    await call(s, '/month/goals', { month: s.month, goals: next, expected: version })
    s.notice = '月度目标已保存'
    return returnTo(s, 'monthly')
  }

  function composerDraft(s, args) {
    if (activeReply(s) || !s.chat || s.page.before || s.chat.mode !== s.page.name || s.threads[s.chat.mode] !== s.chat.id ||
        args?.id !== s.chat.id || args.date !== s.date) return
    return draftOf(s, s.chat.id)
  }

  function sendChat(s, id, currentText, online) {
    if (s.sending) return { toast: '上一条消息仍在回复，可以先停止回复' }
    if (s.job) return { toast: '正在处理上一项操作' }
    const conversation = s.chat
    if (!conversation || id !== conversation.id || conversation.mode !== s.page.name ||
        id !== s.threads[conversation.mode] || s.page.before) {
      throw new Error('请切回要发送的对话')
    }
    const draft = draftOf(s, id)
    draft.text = currentText
    const photos = draft.photos.slice()
    const imageCount = photos.length + draft.refs.length
    const reviewing = conversation.mode === 'reflection'
    const prompt = [...draft.parts, currentText].filter(Boolean).join('\n\n').trim() ||
      (imageCount ? (reviewing ? '请结合这次复盘分析图片里的信息，区分事实和推测。' : promptForImages) : '')
    if (!prompt) throw new Error('请输入消息或选择图片')
    if (prompt.length > 12000) throw new Error('消息不能超过 12000 个字符')
    const date = reviewing ? today() : s.date
    const payload = {
      root: s.root, date, conversation: id, prompt, memory: !reviewing && s.memory !== false,
      includeToday: !reviewing && s.includeToday !== false,
      webSearch: s.webSearchAvailable && online === true,
      ...s.model,
      ...(reviewing ? { reviewScope: s.reflectionScopes?.[id] ?? conversation.turns.at(-1)?.reviewScope ?? '' }
        : { images: draft.refs.slice() }),
    }
    const contents = JSON.stringify([payload, photos.map((photo) => photo.token)])
    if (draft.request?.contents !== contents) draft.request = { contents, id: randomUUID() }
    const path = reviewing ? '/review/send' : '/chat/send'
    const live = {
      root: s.root, id, date, mode: conversation.mode, prompt, reply: '',
      imageCount, started: Date.now(), request: draft.request.id, controller: new AbortController(),
    }
    draft.error = ''
    const signal = AbortSignal.any([live.controller.signal, AbortSignal.timeout(180_000)])
    const request = { ...payload, id: draft.request.id }
    s.sending = live
    s.notice = ''
    const immediate = patchData(s, { sending: true, prompt: '', ...bubbles(live, true) })
    let timer
    let lastUpdate = 0
    const push = () => {
      timer = null
      if (!mounted || signal.aborted || live !== s.sending || !activeReply(s, live)) return
      lastUpdate = Date.now()
      patchData(s, { chatWindow: bubbles(live, true).chatWindow })
    }
    const onDelta = (delta) => {
      if (signal.aborted || live !== s.sending) return
      live.reply += delta
      if (timer || !activeReply(s, live)) return
      const wait = 250 - (Date.now() - lastUpdate)
      if (wait > 0) timer = setTimeout(push, wait)
      else push()
    }
    const waiting = setInterval(() => { if (!live.reply) push() }, 2000)
    void (async () => {
      let failure = ''
      try {
        const { turn } = await api(path, request, onDelta, photos, signal)
        draft.photos = []
        draft.refs = []
        if (!conversation.title && s.root === live.root) s.directory = null
        draft.request = null
        draft.parts = []
        draft.text = ''
        if (activeReply(s, live)) {
          s.chat.turns = [...s.chat.turns.filter((item) => item.id !== turn.id), turn]
        }
      } catch (error) {
        failure = signal.aborted
          ? (live.controller.signal.aborted ? '已停止回复，消息保留在输入框。' : '等待超过 3 分钟，消息已保留。请检查连接或切换模型。')
          : '发送失败，消息已保留。' + errorText(error)
        draft.error = failure
      } finally {
        clearInterval(waiting)
        clearTimeout(timer)
        s.sending = null
        if (mounted && activeReply(s, live)) {
          patchData(s, {
            sending: false, prompt: draft.text, status: failure || '已收到 AI 回复',
            ...(failure ? { chatWindow: short(failure, WINDOW_SIZE) } : bubbles(s.chat.turns.at(-1))),
          })
          refresh(s)
        } else if (s.root === live.root && ['chat', 'reflection'].includes(s.page.name)) {
          refresh(s)
        }
      }
    })()
    return { ...immediate, ...redraw() }
  }

  async function mergeDay(s, confirmed = false) {
    const [actual, organized] = await Promise.all([dayEditor(s), dayEditor(s, false, true)])
    if (actual.dirty || organized.dirty) throw new Error('请先保存实际记录和整理记录中的改动')
    const page = s.page
    const comparison = page.comparison
    if (confirmed && !comparison) return
    const values = { root: s.root, date: s.date, expected: organized.version }
    if (confirmed) {
      values.expected = comparison.expected
      values.actualVersion = comparison.actualVersion
      values.addition = comparison.addition
    }
    return start(s, '正在核对并入内容…', () => api('/journal/organized/merge', values), (result) => {
      if (s.date === values.date && s.root === values.root) {
        page.comparison = result.review ? result : null
        page.organized = Boolean(result.review)
        page.part = 1
      }
      if (result.review) return '有差异，请核对要追加的内容'
      if (!s.editors.get(actual.key)?.dirty) s.editors.delete(actual.key)
      s.historyResults = null
      return result.unchanged ? '这些内容已在实际记录中' : '已并入 ' + values.date + ' 的实际记录'
    })
  }

  function newChat(s, mode) {
    const id = randomUUID()
    s.threads[mode] = id
    s.notice = ''
    return id
  }

  function enterModule(s, { value }) {
    if (!Object.hasOwn(MODULES, value?.name)) return
    if (value.name === 'chat') return { open: 'panel:' + AI_MENU }
    s.page = { name: value.name }
    s.back = []
    s.notice = ''
    return { refresh: WORK_PANEL, open: `panel:${WORK_PANEL}` }
  }

  const PAGE_ARGUMENTS = ['ref', 'id', 'mode', 'target', 'value', 'index', 'title', 'version', 'expected',
    'revision', 'edit', 'stamp', 'fromTemplate', 'count']
  const actions = {
    module: enterModule,
    open(s, { value }) {
      if (!SUBPAGES.includes(value?.name)) return
      const args = Object.fromEntries(PAGE_ARGUMENTS.filter((key) =>
        ['string', 'boolean', 'number'].includes(typeof value[key])).map((key) => [key, value[key]]))
      const outcome = open(s, value.name, args)
      if (value.name === 'history' && !s.job) return lookupHistory(s)
      return value.name === 'models' && s.catalog?.root !== s.root && !s.job ? loadModels(s) : outcome
    },
    back(s) {
      s.page = s.back.pop() ?? { name: 'home' }
      s.notice = ''
      return s.page.name === 'history' && !s.historyResults && !s.job ? lookupHistory(s) : redraw()
    },
    'list-page'(s, { value }) {
      if (Number.isSafeInteger(value?.page) && value.page > 0) s.page.page = value.page
      return redraw()
    },
    'reading-page'(s, { value }) {
      if (Number.isSafeInteger(value?.page) && value.page > 0) s.page.part = value.page
      return redraw()
    },
    copy(s) { return s.copy ? { copy: s.copy } : { toast: '暂无可复制的内容' } },
    workspace(s, { value }) {
      const workspace = s.workspaces?.[value?.index]
      if (!workspace) throw new Error('请选择可用的工作区')
      s.root = workspace.path
      s.threads = {}
      s.directory = null
      s.chat = null
      s.online.clear()
      s.model = {}
      s.template = ''
      s.search = { q: '', scope: 'all', page: 1 }
      s.history = { q: '', month: '', kind: '', page: 1 }
      s.matches = null
      s.historyResults = null
      s.page = s.back.pop() ?? { name: 'manage' }
      switchDate(s, today())
      s.notice = `已切换到 ${workspace.title}`
      return redraw()
    },
    date(s, event) {
      const date = formText(event, 'date', 10)
      dayFileName(date)
      s.notice = ''
      if (s.page.name === 'monthly') s.month = date.slice(0, 7)
      else switchDate(s, date)
      if (s.page.report && s.page.report.period !== reportPeriod(s)) {
        delete s.page.report
        s.page.part = 1
      }
      return redraw()
    },
    'jump-day'(s, { value }) {
      switchDate(s, value.date)
      return open(s, 'daily')
    },
    'jump-week'(s, { value }) {
      switchDate(s, value.date)
      return open(s, 'weekly')
    },
    'daily-mode'(s, { value }) {
      if (s.page.name !== 'daily' || !['actual', 'organized'].includes(value?.value)) return
      s.page.organized = value.value === 'organized'
      delete s.page.manual
      s.page.part = 1
      const entry = s.editors.get(dayKey(s, s.page.organized))
      s.notice = entry?.dirty ? '当前草稿尚未保存' : ''
      return redraw()
    },
    'daily-write'(s) {
      if (s.page.name !== 'daily' || !s.page.organized) return
      s.page.manual = true
      return redraw()
    },
    'daily-chat'(s) {
      if (s.page.name === 'daily') return enterAssistant(s, 'chat', s.date)
    },
    'save-day': updateDay,
    async 'editor-page'(s, { value }) {
      const editor = await currentEditor(s, value?.organized === true)
      const page = value?.page
      if (Number.isSafeInteger(page) && page > 0 && page <= editor.pages.length) editor.page = page
      return redraw()
    },
    async 'editor-add'(s, { value }) {
      const editor = await currentEditor(s, value?.organized === true)
      editor.pages.push('')
      editor.page = editor.pages.length
      return redraw()
    },
    'reload-day'(s, { value }) {
      s.editors.delete(dayKey(s, value?.organized === true))
      s.notice = '已载入文件中的版本'
      return redraw()
    },
    async 'overwrite-day'(s, { value }) {
      const entry = await dayEditor(s, false, value?.organized === true)
      if (!entry.conflict) return
      await saveDay(s, entry, true)
      return redraw()
    },
    'journal-pick'(s, { value }) {
      if (typeof go.readPickedFile !== 'function' || !journalTarget(s, value)) return { toast: '请重新打开实际记录' }
      s.journalPicker = value
      return { type: 'pickImage', action: 'journal-picked', maxFiles: 1 }
    },
    'journal-picked': insertJournalImage,
    'pick-image'(s, { value }) {
      if (s.job || typeof go.readPickedFile !== 'function') return
      const draft = composerDraft(s, value)
      if (!draft) return { toast: '请回到要发送的对话重新选图' }
      const maxFiles = 4 - draft.refs.length - draft.photos.length
      if (maxFiles <= 0) return { toast: '每次最多发送 4 张图' }
      s.picker = { draft, args: value, page: s.page }
      return { type: 'pickImage', action: 'picked-image', maxFiles }
    },
    'picked-image'(s, event) {
      const selected = s.picker
      s.picker = null
      if (event.value?.status === 'error') return { toast: '选图失败，请重试' }
      if (event.value?.status !== 'selected' || !selected) return
      const draft = composerDraft(s, selected.args)
      if (s.job || selected.page !== s.page || selected.draft !== draft) return { toast: '对话已变化，请重新选图' }
      const files = event.value.files
      if (files.length + draft.photos.length + draft.refs.length > 4) return { toast: '每次最多发送 4 张图' }
      let total = 0
      for (const item of s.prompts.values()) for (const photo of item.photos) total += photo.bytes.length
      const photos = files.map((file) => {
        event.signal?.throwIfAborted()
        const bytes = Buffer.from(go.readPickedFile(file.handle))
        chatImageType(bytes)
        total += bytes.length
        if (total > 4 * IMAGE_LIMIT) throw new Error('待发送图片超过 32 MB，请先发送或移除部分图片')
        return { token: randomUUID(), name: short(file.name || '图片', 80), bytes }
      })
      draft.photos.push(...photos)
      return redraw()
    },
    'drop-photo'(s, { value }) {
      const draft = composerDraft(s, value)
      if (!draft || s.job) return
      draft.photos = draft.photos.filter(({ token }) => token !== value.token)
      draft.refs = draft.refs.filter((ref) => ref !== value.ref)
      return redraw()
    },
    'stage-photos'(s, { value }) {
      if (s.job || s.page.name !== 'chat-message' || value?.id !== s.page.id) return
      const turn = s.chat?.turns.find((item) => item.id === s.page.id)
      if (!turn?.images?.length || turn.reviewThread) return
      const links = turn.images.map((ref, i) => '![图片 ' + (i + 1) + '](' + ref + ')')
      if (links.some((link, i) => attachmentLinks(link)[0]?.ref !== turn.images[i])) throw new Error('图片链接无效')
      return appendNote(s, links.join('\n\n'), turn.date)
    },
    async 'read-images'(s, { value }) {
      if (s.panel !== CHAT_PANEL) return
      if (value?.date) switchDate(s, value.date)
      const source = (await call(s, '/entry', { date: s.date })).content
      const photos = attachmentLinks(source).filter((item) => item.image).map((item) => item.ref)
      const images = value?.ref ? photos.filter((ref) => ref === value.ref) : photos.slice(0, 4)
      if (!images.length) return { toast: '请先从当天日志选择图片' }
      const id = newChat(s, 'chat')
      s.page = { name: 'chat' }
      s.back = []
      draftOf(s, id).refs = images
      draftOf(s, id).text = promptForImages
      return redraw()
    },
    search(s, event) {
      if (s.job) return { toast: '正在处理上一项操作' }
      const q = formText(event, 'query', 160, true).trim()
      const scope = formText(event, 'scope', 20) || 'all'
      if (!Object.hasOwn(TASK_SCOPES, scope)) throw new Error('请选择有效的时间范围')
      s.search = { q, scope, page: 1 }
      return lookupTasks(s)
    },
    'search-page'(s, { value }) {
      if (s.job) return { toast: '正在处理上一项操作' }
      s.search.page = Math.max(1, Math.min(Number(value?.page) || 1, s.matches?.pages ?? 1))
      return lookupTasks(s)
    },
    'save-search'(s) {
      if (!s.matches?.records.length) return { toast: '暂无可保存的结果' }
      const { query, range, records, page, pages } = s.matches
      const bounds = range.start ? `${range.start} 至 ${range.end}` : range.label
      const results = records.map(({ name, snippet }) =>
        `- [${name}](${encodeURI(name)})\n\n${snippet.split('\n').map((line) => '> ' + line).join('\n')}`)
      return appendNote(s, archiveTaskNote([
        `## 任务查找 · ${query || '工作记录'}\n\n范围：${bounds} · 第 ${page} / ${pages} 页`, ...results,
      ].join('\n\n')))
    },
    'models-load': loadModels,
    'model-free'(s) {
      s.showFree = !s.showFree
      s.page.page = 1
      if (!s.showFree && (s.model.provider?.endsWith('-free') || s.model.model?.startsWith('free:'))) s.model = {}
      return redraw()
    },
    'model-select'(s, { value }) {
      const model = s.modelRows?.[value?.index]
      if (!model && value?.index !== -1) throw new Error('请选择可用的模型')
      s.model = model ? { provider: model.provider, model: model.model } : {}
      return actions.back(s)
    },
    'report-toggle'(s, { value }) {
      if (!['weekly', 'monthly'].includes(s.page.name) || value?.period !== reportPeriod(s) ||
          !['', 'summary', 'review'].includes(value.kind)) return
      s.page.report = value.kind ? { period: value.period, kind: value.kind } : null
      s.page.part = 1
      s.notice = ''
      return redraw()
    },
    'writing-open'(s, { value }) {
      const writing = s.page.writing
      if (!writing || writing.kind !== value?.kind) return
      return open(s, 'writing', { draft: { ...writing, token: randomUUID() } })
    },
    'writing-select'(s, { value }) {
      const draft = s.page.draft
      if (s.page.name !== 'writing' || !draft?.choices.some((item) => item.id === value?.value)) return
      draft.preset = value.value
      return redraw()
    },
    'writing-change'(s, event) {
      const draft = s.page.draft
      if (s.page.name !== 'writing' || !draft || draft.token !== event.value?.token) return
      draft.prompt = formText(event, 'writingPrompt', draft.limit)
    },
    'writing-reset'(s, { value }) {
      const draft = s.page.draft
      if (s.page.name !== 'writing' || !draft || draft.token !== value?.token) return
      Object.assign(draft, { preset: 'brief', prompt: '', token: randomUUID() })
      return redraw()
    },
    async 'writing-save'(s, event) {
      const draft = s.page.draft
      if (s.page.name !== 'writing' || !draft || draft.token !== event.value?.token) return
      draft.prompt = formText(event, 'writingPrompt', draft.limit, true)
      await call(s, '/report-style/save', {
        kind: draft.kind, preset: draft.preset, prompt: draft.prompt, expected: draft.version,
      })
      if (s.page.draft !== draft) return
      const result = actions.back(s)
      s.notice = '模板设置已保存，下次生成时使用'
      return result
    },
    'week-generate'(s) {
      const values = { root: s.root, start: s.date, template: s.template, ...s.model }
      return start(s, '正在生成周报…', () => api('/summarize', values), revealReport(s, 'summary', '周报已保存'))
    },
    'week-evaluate'(s) {
      const values = { root: s.root, start: s.date, writingVersion: s.page.writing?.version, ...s.model }
      return start(s, '正在评价周报…', () => api('/week/review', values), revealReport(s, 'review', '周报评价已保存'))
    },
    'month-generate'(s) {
      const values = { root: s.root, month: s.month, writingVersion: s.page.writing?.version, ...s.model }
      return start(s, '正在生成月报…', () => api('/month/summarize', values), revealReport(s, 'summary', '月报已保存'))
    },
    'month-evaluate'(s) {
      const values = { root: s.root, month: s.month, ...s.model }
      return start(s, '正在复盘本月目标…', () => api('/month/review', values), revealReport(s, 'review', '目标复盘已保存'))
    },
    'goal-save'(s, event) {
      return saveGoal(s, event.value?.index, event.value?.version, {
        title: formText(event, 'title', 120).trim(), criterion: formText(event, 'criterion', 500, true).trim(),
      })
    },
    'template-select'(s, { value }) {
      s.template = value?.id ?? ''
      s.notice = '已选择周报模板'
      return returnTo(s, 'weekly')
    },
    'template-change'(s, event) {
      const draft = s.page.draft
      if (!draft || draft.token !== event.value?.token) return
      if (event.value.bind === 'data.name') draft.name = formText(event, 'name', 60)
      if (event.value.bind === 'data.body' && event.value.page === draft.page) {
        draft.pages[draft.page - 1] = formText(event, 'body', EDIT_SIZE)
      }
    },
    async 'template-save'(s, event) {
      const draft = s.page.draft
      if (!draft || draft.token !== event.value?.token || draft.page !== event.value.page) return
      draft.name = formText(event, 'name', 60)
      draft.pages[draft.page - 1] = formText(event, 'body', EDIT_SIZE)
      const saved = await call(s, '/template/save', {
        name: draft.name, body: draft.pages.join(''), original: draft.original, expected: draft.expected,
      })
      s.template = 'custom:' + saved.name
      if (s.back.at(-1)?.name === 'template') s.back.pop()
      s.page = { name: 'template', id: s.template }
      s.notice = '模板已保存'
      return redraw()
    },
    'history-search'(s, event) {
      if (s.job) return { toast: '正在处理上一项操作' }
      const date = formText(event, 'date', 10, true)
      if (date) dayFileName(date)
      const kind = formText(event, 'kind', 16, true)
      s.history = { q: formText(event, 'query', 160, true), month: date.slice(0, 7), kind: kind === 'all' ? '' : kind, page: 1 }
      return lookupHistory(s)
    },
    'history-clear-month'(s) {
      if (s.job) return { toast: '正在处理上一项操作' }
      s.history.month = ''
      s.history.page = 1
      return lookupHistory(s)
    },
    'history-page'(s, { value }) {
      if (s.job) return { toast: '正在处理上一项操作' }
      if (Number.isSafeInteger(value?.page) && value.page > 0) s.history.page = value.page
      return lookupHistory(s)
    },
    memory(s, { value }) { s.memory = value?.value === true },
    'include-today'(s, { value }) { s.includeToday = value?.value === true },
    'discussion-scope'(s, { value }) {
      if (!REFLECTION_SCOPES.some(([scope]) => scope === value?.value) || !s.chat?.id) return
      s.reflectionScopes ??= {}
      s.reflectionScopes[s.chat.id] = value.value
      return redraw()
    },
    'chat-new'(s) {
      const mode = chatMode(s)
      newChat(s, mode)
      const outcome = s.page.name === mode ? redraw() : returnTo(s, mode)
      delete s.page.before
      delete s.page.newer
      s.page.part = 1
      return outcome
    },
    async 'chat-select'(s, { value }) {
      const mode = chatMode(s)
      const conversation = (await conversationList(s, mode)).find(({ id }) => id === value?.id)
      if (!conversation) throw new Error('这段对话已不可用')
      s.threads[mode] = conversation.id
      if (mode === 'chat') switchDate(s, conversation.lastDate)
      const outcome = returnTo(s, mode)
      delete s.page.newer
      delete s.page.before
      s.page.part = 1
      return outcome
    },
    'chat-older'(s, { value }) {
      if (s.chat?.turns.some(({ id }) => id === value?.before)) {
        s.page.newer ??= []
        s.page.newer.push(s.page.before)
        s.page.before = value.before
      }
      return redraw()
    },
    'chat-newer'(s) {
      s.page.before = s.page.newer?.pop()
      return redraw()
    },
    'chat-latest'(s) {
      delete s.page.newer
      delete s.page.before
      return redraw()
    },
    'chat-images'(s, { value }) {
      if (s.sending?.id === s.threads.chat || s.job || s.page.name !== 'chat-journal' || !s.chat || s.chat.id !== s.threads.chat) return
      const draft = draftOf(s, s.chat.id)
      const page = s.imagePage ?? 0
      const offered = new Set((s.photoList ?? []).slice(page * 8, (page + 1) * 8).map(({ ref }) => ref))
      const elsewhere = draft.refs.filter((ref) => !offered.has(ref))
      const refs = [...new Set([...elsewhere, ...(value?.values ?? []).filter((ref) => offered.has(ref))])]
      if (refs.length + draft.photos.length > 4) return { toast: '每次最多发送 4 张图' }
      draft.refs = refs
      return redraw()
    },
    'image-page'(s, { value }) {
      if (Number.isSafeInteger(value?.page) && value.page > 0) s.imagePage = value.page - 1
      return redraw()
    },
    'chat-draft'(s, event) {
      if (activeReply(s)) return
      if (event.value?.date && event.value.date !== s.date) return
      if (s.chat && s.page.name === s.chat.mode && event.value?.id === s.chat.id) {
        const prompt = formText(event, 'prompt', LONG_TEXT)
        const draft = draftOf(s, s.chat.id)
        const more = nearLimit(draft.text)
        draft.text = prompt
        if (more !== nearLimit(prompt)) return redraw()
        return patchData(s, { prompt })
      }
    },
    'chat-part-remove'(s, { value }) {
      const draft = composerDraft(s, value)
      if (!draft || s.job || !Number.isInteger(value.index) || !draft.parts[value.index]) return
      draft.parts.splice(value.index, 1)
      return redraw()
    },
    'chat-part'(s, { value }) {
      const draft = composerDraft(s, value)
      if (s.job || !draft || !nearLimit(draft.text)) return
      if (!draft.text.trim()) return { toast: '可以先输入一段内容' }
      if ([...draft.parts, draft.text].join('\n\n').length > 11500) return { toast: '已接近对话长度上限' }
      draft.parts.push(draft.text)
      draft.text = ''
      return redraw()
    },
    'chat-web-search'(s, { value }) {
      if (s.webSearchAvailable && value?.id === s.chat?.id) s.online.set(value.id, value.value === true)
    },
    'chat-resume'(s, { value }) {
      const live = s.sending
      if (!live || live.request !== value?.request || live.root !== s.root) return redraw()
      s.threads[live.mode] = live.id
      if (live.mode === 'chat') switchDate(s, live.date)
      s.page = { name: live.mode }
      s.back = []
      return redraw()
    },
    'chat-stop'(s, { value }) {
      if (s.sending && s.sending.request === value?.request) {
        s.sending.controller.abort()
        return { toast: '正在停止回复' }
      }
    },
    'chat-send'(s, event) {
      if (event.value?.date && event.value.date !== s.date) return { toast: '日期已切换，请核对后再发送' }
      const online = event.value?.values?.['data.webSearch'] ?? s.online.get(event.value?.id)
      return sendChat(s, event.value?.id, formText(event, 'prompt', LONG_TEXT, true), online)
    },
    'chat-summary'(s) {
      if (s.sending && s.chat?.id === s.sending.id) return { toast: '请等待回复完成再整理' }
      if (s.page.name !== 'chat' || !s.chat?.turns.length || s.page.before) return
      const pending = draftOf(s, s.chat.id)
      if (pending.photos.length || pending.refs.length || pending.parts.length || pending.text.trim()) {
        return { toast: '还有未发送的内容，请先发送或移除，再整理对话' }
      }
      const key = chatDraftKey(s)
      if (s.chatDrafts.get(key)?.editor) return
      const values = { root: s.root, date: s.date, id: s.chat.id, ...s.model }
      return start(s, '正在整理这次对话…', () => api('/chat/journal-summary', values), (result) => {
        s.chatDrafts.set(key, { ...result, token: randomUUID() })
        if (s.page.name === 'chat' && chatDraftKey(s) === key) s.page.part = 1
        return '整理稿已生成，可以选择加入当天整理记录'
      })
    },
    'chat-summary-edit'(s, { value }) {
      const draft = activeSummary(s, value)
      if (!draft || draft.editor) return
      if (s.job) return { toast: '正在处理上一项操作' }
      draft.editor = { pages: pagesOf(draft.content, EDIT_SIZE), page: 1 }
      s.notice = ''
      return redraw()
    },
    'chat-summary-change'(s, event) {
      const editor = activeSummary(s, event.value)?.editor
      if (!editor || editor.page !== event.value?.page) return
      editor.pages[editor.page - 1] = formText(event, 'summaryBody', EDIT_SIZE)
    },
    'chat-summary-page'(s, { value }) {
      const editor = activeSummary(s, value)?.editor
      const page = value?.page
      if (!editor || !Number.isSafeInteger(page) || page < 1 || page > editor.pages.length) return
      editor.page = page
      return redraw()
    },
    'chat-summary-append'(s, { value }) {
      const editor = activeSummary(s, value)?.editor
      if (!editor || editor.page !== value?.page || editor.page !== editor.pages.length) return
      editor.page = editor.pages.push('')
      return redraw()
    },
    'chat-summary-revert'(s, { value }) {
      const draft = activeSummary(s, value)
      if (!draft?.editor) return
      delete draft.editor
      draft.token = randomUUID()
      return redraw()
    },
    'chat-summary-save'(s, event) {
      const draft = activeSummary(s, event.value)
      const editor = draft?.editor
      if (!editor || editor.page !== event.value?.page) return
      editor.pages[editor.page - 1] = formText(event, 'summaryBody', EDIT_SIZE)
      const content = editor.pages.join('')
      if (!content.trim()) return { toast: '整理稿不能为空' }
      draft.content = content
      delete draft.editor
      draft.token = randomUUID()
      s.page.part = 1
      s.notice = '整理稿已更新，确认加入后才写入当天整理记录'
      return redraw()
    },
    'chat-summary-add'(s, { value }) {
      const key = chatDraftKey(s)
      const draft = activeSummary(s, value)
      if (!draft || draft.editor) return
      const editorKey = dayKey(s, true)
      if (s.editors.get(editorKey)?.dirty) throw new Error('请先保存当天整理记录的改动')
      const values = { root: s.root, date: s.date, content: draft.content }
      return start(s, '正在加入整理记录…', () => api('/journal/organized/add', values), (result) => {
        if (!s.editors.get(editorKey)?.dirty) s.editors.delete(editorKey)
        s.chatDrafts.delete(key)
        return result.unchanged ? '这份整理稿已经加入过了' : `已加入 ${values.date} 的整理记录`
      })
    },
    'chat-summary-cancel'(s, { value }) {
      const draft = activeSummary(s, value)
      if (!draft || draft.editor || s.job) return
      s.chatDrafts.delete(chatDraftKey(s))
      s.notice = ''
      return redraw()
    },
    'chat-source'(s, { value }) {
      const source = s.chat?.turns.find(({ id }) => id === value?.id)?.webSources?.[value.index]
      if (source?.url?.startsWith('https://')) return { link: source.url }
    },
    'organized-review'(s) {
      const key = dayKey(s, true)
      if (s.editors.get(key)?.dirty) throw new Error('请先保存当天整理记录的改动')
      const values = { root: s.root, date: s.date, ...s.model }
      return start(s, 'AI 正在归并整理记录…', () => api('/journal/organized/review', values), (result) => {
        s.organizedDrafts.set(key, result)
        if (s.page.name === 'daily' && dayKey(s, true) === key) s.page.part = 1
        return '归并稿已生成，可以选择采用'
      })
    },
    'organized-adopt'(s) {
      const key = dayKey(s, true)
      const draft = s.organizedDrafts.get(key)
      if (!draft) return
      if (s.editors.get(key)?.dirty) throw new Error('请先保存当天整理记录的改动')
      const values = { root: s.root, date: s.date, content: draft.content, expected: draft.expected }
      return start(s, '正在保存整理记录…', () => api('/save/ai', values), () => {
        if (!s.editors.get(key)?.dirty) s.editors.delete(key)
        s.organizedDrafts.delete(key)
        return '已采用整理结果，可以并入实际记录'
      })
    },
    'organized-cancel'(s) {
      s.organizedDrafts.delete(dayKey(s, true))
      s.notice = ''
      return redraw()
    },
    'organized-merge'(s) { return mergeDay(s) },
    'merge-confirm'(s) { return mergeDay(s, true) },
    'merge-cancel'(s) {
      delete s.page.comparison
      s.notice = ''
      return redraw()
    },
    async 'chat-title'(s, event) {
      if (event.value?.id !== s.threads[chatMode(s)]) return
      await call(s, '/chat/title', { id: event.value.id, title: formText(event, 'name', 60), date: s.date })
      s.directory = null
      return actions.back(s)
    },
    'chat-title-suggest'(s, { value }) {
      if (value?.id !== s.threads[chatMode(s)]) return
      const page = s.page
      const values = { root: s.root, id: value.id, ...s.model }
      return start(s, '正在拟标题…', () => api('/chat/title/suggest', values), ({ title }) => {
        page.suggestion = title
        return '可调整标题后保存'
      })
    },
    async confirm(s, { value }) {
      if (s.page.name !== 'confirm') return
      if (value?.confirmed !== true) return actions.back(s)
      const job = s.page
      if (job.target === 'chat') {
        if (s.sending?.id === job.value) return { toast: '请先停止回复再删除对话' }
        if (s.threads[job.mode] !== job.value) throw new Error('请选择当前对话后再删除')
        await call(s, '/chat/delete', { id: job.value })
        for (const key of s.prompts.keys()) {
          const [root, id] = JSON.parse(key)
          if (root === s.root && id === job.value) s.prompts.delete(key)
        }
        for (const key of s.chatDrafts.keys()) {
          const [root, , id] = JSON.parse(key)
          if (root === s.root && id === job.value) s.chatDrafts.delete(key)
        }
        s.directory = null
        delete s.threads[job.mode]
        s.online.delete(job.value)
      } else if (job.target === 'template') {
        await call(s, '/template/delete', { name: job.value })
        if (s.template === 'custom:' + job.value) s.template = ''
        return returnTo(s, 'templates')
      } else if (job.target === 'restore') {
        await call(s, '/history/restore', { name: job.ref, id: job.revision, expected: job.expected })
        for (const [key] of s.editors) {
          const [root, date, organized] = JSON.parse(key)
          if (root === s.root && dayFileName(date, organized) === job.ref) s.editors.delete(key)
        }
        s.page = { name: 'history-document', ref: job.ref }
        s.back.pop()
        s.historyResults = null
        s.notice = '已恢复此版本'
        return redraw()
      } else if (job.target === 'delete-backup') {
        let message = '已删除所选备份'
        try {
          await call(s, '/history/delete', { name: job.ref, id: job.revision })
        } catch (error) {
          if (error?.status !== 404) throw error
          message = '这个备份已不存在'
        }
        s.historyResults = null
        if (s.page !== job) return redraw()
        while (s.back.at(-1)?.name === 'history-document' && s.back.at(-1).ref === job.ref) s.back.pop()
        s.page = { name: 'history-document', ref: job.ref }
        s.notice = message
        return redraw()
      } else if (job.target === 'delete-document') {
        const root = s.root
        const history = s.history
        return start(s, '正在删除记录及备份…', async () => {
          const result = await api('/history/delete-document', { root, name: job.ref, expected: job.expected })
          const records = await api('/history', { root, ...history }).catch(() => null)
          return { result, records }
        }, ({ result, records }) => {
          for (const [key] of s.editors) {
            const [savedRoot, date, organized] = JSON.parse(key)
            if (savedRoot === root && dayFileName(date, organized) === job.ref) s.editors.delete(key)
          }
          if (s.root === root && s.history === history) s.historyResults = records
          if (s.page === job) returnTo(s, 'history')
          return result.cleanupPending ? '记录已移出历史，部分临时文件仍待清理'
            : `已删除记录及 ${result.backupCount} 份备份`
        })
      } else if (job.target === 'goal') {
        return saveGoal(s, job.index, job.version, null)
      }
      return actions.back(s)
    },
  }

  go.panel(PANEL, {
    view: () => ({ v: 2, title: '工作日志', ...stack(menu()) }),
    actions: { module: (scope, event) => enterModule(stateFor(scope), event) },
  })

  // The native back button pops the detail page to this static list.
  go.panel(AI_MENU, {
    view: () => ({ v: 2, title: 'AI 对话', ...stack(menu(AI_PAGES, 'ai-open')) }),
    actions: { 'ai-open': (scope, event) => enterAssistant(stateFor(scope), event.value?.name) },
  })

  go.panel(WORK_PANEL, panelFor(stateFor))
  go.panel(CHAT_PANEL, panelFor(chatState))

  function panelFor(stateFor) {
    return {
      async view(scope, caps = {}) {
        if (!caps.components?.includes('form') || !caps.components.includes('textField')) {
          return { v: 1, type: 'stack', title: '工作日志', children: [
            notice('请使用支持原生表单的 DSH Go。也可以在 DSH Go 的网页界面打开周报。'),
          ] }
        }
        const s = stateFor(scope)
        const data = { status: s.notice || '自动保存' }
        let body
        try {
          await ensureRoot(s)
          if (s.page.name === 'home') body = menu()
          else if (s.root || ['manage', 'workspaces'].includes(s.page.name)) {
            body = await views[s.page.name](s, data, caps)
          } else {
            body = stack(text('打开一个工作区后即可使用周报。', 'muted'),
              list([row('选择工作区', '', 'open', { name: 'workspaces' })]))
          }
        } catch (error) {
          body = stack(notice(errorText(error), 'bad'), buttons(button('重新读取', 'refresh')))
        }
        const header = s.page.name !== 'home' && pageHeader(s, data)
        s.data = data
        for (const emit of s.listeners) emit(data)
        const title = s.workspaces?.find(({ path }) => path === s.root)?.title
        const pageTitle = titleOf(s.page.name)
        return { v: 2, title: title ? short(`${pageTitle} · ${title}`, 90) : pageTitle,
          ...stack(header,
            s.job ? !activeReply(s) && notice(s.job) : s.notice && s.page.name !== 'daily' && notice(s.notice), body) }
      },
      data(scope, emit) {
        const s = stateFor(scope)
        s.listeners.add(emit)
        emit(s.data)
        return () => s.listeners.delete(emit)
      },
      actions: Object.fromEntries(Object.entries({ ...actions, refresh: redraw }).map(([name, handler]) => [
        name, async (scope, event) => {
          const s = stateFor(scope)
          try {
            return await handler(s, event)
          } catch (error) {
            const message = errorText(error)
            return event.value?.bind ? publish(s, message) : { toast: message }
          }
        },
      ])),
    }
  }
}

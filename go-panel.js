import { randomUUID } from 'node:crypto'
import { addDays, attachmentLinks, dayFileName, monthDates } from './storage.js'
import { archiveTaskNote } from './tasks.js'
import {
  PANEL, EDIT_SIZE, TASK_SCOPES, RECORD_KINDS, action, button, buttons, choices, field, form,
  list, notice, pager, pagesOf, readText, row, short, sourcesOf, stack, text,
} from './go-view.js'

const WORK_PANEL = 'weekly-work'
const MODULES = {
  daily: { title: '每日日志', subtitle: '日志、整理记录与图片', icon: 'note' },
  chat: { title: 'AI 对话', subtitle: '对话、查任务与复盘', icon: 'chat' },
  weekly: { title: '周报', subtitle: '生成与评价周报', icon: 'calendar' },
  monthly: { title: '月报与目标', subtitle: '汇总周报，复盘月度目标', icon: 'goal' },
  manage: { title: '管理', subtitle: '工作区和历史版本', icon: 'folder' },
}
const CHAT_MODES = [['chat', '对话'], ['tasks', '查任务'], ['reflection', '复盘']]
const PAGE_TITLES = {
  tasks: '查任务', reflection: '复盘', history: '历史记录', 'history-document': '历史版本',
  workspaces: '工作区', document: '记录预览', sources: '资料来源', templates: '周报模板',
  template: '模板详情', goal: '月度目标', models: '选择模型', threads: '历史对话',
  'chat-settings': '对话设置', rename: '重命名对话', confirm: '确认操作',
}
const SUBPAGES = Object.keys(PAGE_TITLES).filter((name) => name !== 'tasks' && name !== 'reflection')
const NOTE_KIND = (ai) => ai ? '/entry/ai' : '/entry'
const SAVE_KIND = (ai) => ai ? '/save/ai' : '/save'
const REFLECTION_SCOPES = [['', '仅当前对话'], ...Object.entries(TASK_SCOPES).filter(([scope]) => scope !== 'all')]
const promptForImages = '请根据这些图片整理我今天记录的内容，保留原文中的数值、单位和关键细节。'

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

function newState(scope, today) {
  return {
    scope, root: '', date: today, month: today.slice(0, 7), ai: false, page: { name: 'home' }, back: [],
    editors: new Map(), prompts: new Map(), threads: {}, chatTurn: 0, images: [], reflectionScope: '',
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
  const call = (s, path, values = {}) => api(path, { root: s.root, ...values })
  const refresh = (s) => { if (mounted) go.refresh?.(WORK_PANEL, s.scope) }
  const redraw = () => ({ refresh: WORK_PANEL })

  function publish(s, message) {
    s.notice = message
    s.data = { ...s.data, status: message }
    for (const emit of s.listeners) emit(s.data)
    return { patch: { status: message } }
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
    s.workspaces = (await api('/bootstrap')).workspaces
    const current = (ctx.get?.('sessions')?.list?.() ?? []).find((session) =>
      session.id === s.scope.sessionId || session.header?.id === s.scope.sessionId)
    s.root = s.workspaces.find(({ path }) => path === current?.header?.cwd)?.path ?? s.workspaces[0]?.path ?? ''
  }

  async function dayEditor(s, checkDisk = false) {
    const key = JSON.stringify([s.root, s.date, s.ai])
    let entry = s.editors.get(key)
    if (!entry || (checkDisk && !entry.dirty)) {
      const saved = await call(s, NOTE_KIND(s.ai), { date: s.date })
      if (!entry || entry.version !== saved.version) {
        entry = { key, token: randomUUID(), pages: pagesOf(saved.content, EDIT_SIZE), page: 1, version: saved.version }
        s.editors.set(key, entry)
      }
    }
    return entry
  }

  async function saveDay(s, e, useLatest = false) {
    e.dirty = true
    const [root, date, ai] = JSON.parse(e.key)
    const expected = useLatest ? (await call(s, NOTE_KIND(ai), { date })).version : e.version
    try {
      const saved = await api(SAVE_KIND(ai), { root, date, content: e.pages.join(''), expected })
      e.version = saved.version
      e.conflict = false
      e.dirty = false
      return publish(s, '已保存')
    } catch (error) {
      e.conflict = error?.status === 409
      publish(s, e.conflict ? '文件有新版本，当前草稿已保留' : errorText(error))
      return e.conflict ? redraw() : { patch: { status: s.notice } }
    }
  }

  async function appendNote(s, content, date = s.date) {
    const entry = await call(s, '/entry/ai', { date })
    const value = content.trim()
    if (!value || entry.content.includes(value)) return { toast: '内容已在整理记录中' }
    await call(s, '/save/ai', {
      date, content: [entry.content.trimEnd(), value].filter(Boolean).join('\n\n'), expected: entry.version,
    })
    s.editors.delete(JSON.stringify([s.root, date, true]))
    s.notice = `已存入 ${date} 的整理记录`
    return redraw()
  }

  const dateInput = (s, data, label = '日期', value = s.date) =>
    field(data, 'date', 'date', label, value, { onChange: action('date') })
  const openButton = (label, name, extra, primary) => button(label, 'open', { name, ...extra }, primary)
  const titleOf = (name) => MODULES[name]?.title ?? PAGE_TITLES[name] ?? '工作日志'

  function menu() {
    return list(Object.entries(MODULES).map(([name, item]) => ({
      ...row(item.title, item.subtitle, 'module', { name }), icon: item.icon,
    })))
  }

  function pageHeader(s) {
    const previous = s.back.at(-1)
    return stack(
      previous && buttons({ ...button(`‹ ${titleOf(previous.name)}`, 'back'), style: 'plain' }),
      { ...text(titleOf(s.page.name)), style: { size: 'title', weight: 'semibold' } },
      CHAT_MODES.some(([name]) => s.page.name === name) && choices('chat-mode', CHAT_MODES, s.page.name))
  }

  function manage(s) {
    const workspace = s.workspaces?.find(({ path }) => path === s.root)
    return list([
      { ...row('工作区', workspace?.title, 'open', { name: 'workspaces' }), icon: 'workspace' },
      { ...row('历史记录', s.root ? '查看、恢复和删除备份版本' : '请先选择工作区',
        s.root ? 'open' : undefined, { name: 'history' }), icon: 'history' },
    ])
  }

  async function daily(s, data, caps) {
    const entry = await dayEditor(s, true)
    const name = dayFileName(s.date, s.ai)
    const attached = sourcesOf(entry.pages.join(''))
    const photos = attached.filter((item) => item.image)
    const canPick = caps.features?.includes('files')
    return stack(
      dateInput(s, data),
      choices('step-date', [['-1', '前一天'], ['1', '后一天']]),
      choices('note-kind', [['original', '原始日志'], ['ai', 'AI 整理记录']], s.ai ? 'ai' : 'original'),
      form('保存', 'save-day', [field(data, 'body', 'textField', s.ai ? '整理内容' : '日志正文',
        entry.pages[entry.page - 1], { multiline: true, maxLines: 8, maxLength: EDIT_SIZE,
          onChange: action('save-day', { token: entry.token, page: entry.page }) })],
      { token: entry.token, page: entry.page }),
      text({ $: 'data.status' }, 'muted'),
      pager(entry.page, entry.pages.length, 'editor-page'),
      buttons(button('追加一页', 'editor-add'), openButton('预览', 'document', { ref: name }),
        !s.ai && canPick && button('插入图片', 'pick-image'),
        !s.ai && photos.length > 0 && button('用 AI 读图', 'read-images')),
      entry.conflict && buttons(button('载入磁盘版本', 'reload-day'), button('用草稿覆盖', 'overwrite-day')),
      !s.ai && !canPick && text('支持文件选择的 DSH Go Android 版本可从相册插入图片。', 'muted'),
      attached.length > 0 && list(attached.slice(0, 8).map(({ name: title, ref, image }) =>
        row(title, image ? '图片' : '来源', 'open', { name: 'document', ref }))),
      attached.length > 8 && buttons(openButton('查看所有原文和附件', 'sources', { ref: name })),
    )
  }

  function showRecord(s, title, content, extra) {
    const shown = readText(content, s.page.part ?? 1, title)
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
      buttons(button('用 AI 读这张图', 'read-images', { ref: s.page.ref, date: info.start })))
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

  async function weekly(s, data) {
    const week = await call(s, '/week', { start: s.date })
    const total = week.days.reduce((sum, day) => sum + day.tasks, 0)
    const checked = week.days.reduce((sum, day) => sum + day.completed, 0)
    return stack(dateInput(s, data, '选择周内日期'),
      choices('step-date', [['-7', '上周'], ['7', '下周']]),
      text(`${week.start} 至 ${week.end} · ${week.days.filter((day) => day.hasEntry).length}/7 天有记录 · 已勾选 ${checked}/${total}`),
      buttons(button(week.summary ? '重新生成周报' : '生成周报', 'week-generate', undefined, true),
        week.summary && button(week.review ? '重新评价' : 'AI 评价周报', 'week-evaluate')),
      list([week.summary, week.review].filter(Boolean).map((report) =>
        row(report.name, report.stale ? '依据已更新 · 可以重新评价' : '', 'open', { name: 'document', ref: report.name })),
      '可先添加每日日志，再生成周报。'),
      list([row('选择模型', '', 'open', { name: 'models' }), row('周报模板', '', 'open', { name: 'templates' })]),
      list(week.days.map((day) => row(day.date, day.hasEntry ? '有日志' : '暂无日志', 'jump-day', { date: day.date }))))
  }

  async function monthly(s, data) {
    const result = await call(s, '/month', { month: s.month })
    return stack(dateInput(s, data, '选择月内日期', s.month + '-01'),
      choices('step-month', [['-1', '上月'], ['1', '下月']]),
      text(`${s.month} · ${result.journalDays} 天有记录 · ${result.weeks.filter((week) => week.hasReport).length} 份周报`),
      buttons(button(result.summary ? '重新生成月报' : '生成月报', 'month-generate', undefined, true),
        openButton('选择模型', 'models')),
      list([result.summary, result.review].filter(Boolean).map((report) =>
        row(report.name, report.stale ? '依据已更新 · 可以重新复盘' : '', 'open', { name: 'document', ref: report.name })),
      '暂无月报或目标复盘'),
      text(`本月目标 · ${result.goals.length} 项`),
      list(result.goals.map((goal, index) => row(goal.title, goal.criterion, 'open', { name: 'goal', index })),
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
      return showRecord(s, report.name, report.content, [
        button('使用此模板', 'template-select', { id }, true),
        custom && openButton('编辑模板', 'template', { id, edit: true }),
        custom && openButton('删除模板', 'confirm', { target: 'template', title: report.name, value: id.slice(7) }),
      ])
    }
    if (!s.page.draft) {
      const saved = custom ? await call(s, '/template/get', { name: id.slice(7) }) : { name: '', body: '' }
      s.page.draft = { name: saved.name, pages: pagesOf(saved.body, EDIT_SIZE), page: 1, token: randomUUID() }
    }
    const draft = s.page.draft
    return stack(form('保存模板', 'template-save', [
      field(data, 'name', 'textField', '模板名称', draft.name, { required: true, maxLength: 60,
        onChange: action('template-change', { token: draft.token }) }),
      field(data, 'body', 'textField', '模板 Markdown', draft.pages[draft.page - 1], {
        multiline: true, maxLines: 8, maxLength: EDIT_SIZE, onChange: action('template-change', { token: draft.token, page: draft.page }),
      }),
    ], { token: draft.token, page: draft.page }), pager(draft.page, draft.pages.length, 'editor-page'),
    buttons(button('追加一页', 'editor-add')))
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
          all,
        ]),
        preview)
    }
    const pages = Math.max(1, Math.ceil(versions.length / 8))
    const page = Math.min(s.page.page ?? 1, pages)
    return stack(text(current.name),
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
  async function thread(s, mode) {
    const response = await call(s, '/chat/threads')
    const conversations = response.conversations.filter((item) => Boolean(item.reviewThread) === (mode === 'reflection'))
    const id = s.threads[mode] ??= conversations[0]?.id ?? randomUUID()
    const result = await call(s, '/chat/thread', { id })
    return { ...result, id, conversations, title: conversations.find((item) => item.id === id)?.title, mode }
  }

  function draftOf(s, id) {
    let draft = s.prompts.get(id)
    if (!draft) {
      draft = { parts: [], text: '' }
      s.prompts.set(id, draft)
    }
    return draft
  }

  async function chatView(s, data) {
    const mode = chatMode(s)
    const conversation = await thread(s, mode)
    const reviewing = mode === 'reflection'
    const turn = conversation.turns.at(-1 - s.chatTurn) ?? conversation.turns.at(-1)
    const draft = draftOf(s, conversation.id)
    s.chat = conversation
    s.turn = turn
    const original = reviewing ? '' : (await call(s, '/entry', { date: s.date })).content
    const photoList = attachmentLinks(original).filter((item) => item.image)
    s.photoList = photoList
    const offset = (s.imagePage ?? 0) * 8
    const photos = photoList.slice(offset, offset + 8)
    const reply = turn ? showRecord(s, turn.model ? 'AI' : '查找结果', turn.reply, [
      button('存入整理记录', 'save-reply'),
    ]) : text(reviewing ? '可以从实际发生的事聊起，看看哪里卡住了。' : '可以聊工作记录，也可以问以前做过哪些事。', 'muted')
    return stack(list([row(conversation.title || (reviewing ? '新复盘' : '新对话'),
      reviewing ? '管理复盘' : '管理对话', 'open', { name: 'chat-settings', mode })]),
      conversation.turns.length > 1 && buttons(
        s.chatTurn < conversation.turns.length - 1 && button('上一轮', 'chat-turn', { offset: s.chatTurn + 1 }),
        s.chatTurn > 0 && button('下一轮', 'chat-turn', { offset: s.chatTurn - 1 })),
      turn && text(`${turn.date} · 我\n${short(turn.prompt, 1300)}`),
      reply,
      photos.length > 0 && choices('chat-images', photos.map((item) => [item.ref, short(item.name, 45)]),
        s.images.filter((ref) => photos.some((item) => item.ref === ref)), true),
      photoList.length > 8 && pager((s.imagePage ?? 0) + 1, Math.ceil(photoList.length / 8), 'image-page'),
      draft.parts.length > 0 && text(`已暂存 ${draft.parts.length} 段内容`, 'muted'),
      form('发送', 'chat-send', [field(data, 'prompt', 'textField', reviewing ? '复盘内容' : '对话内容', draft.text,
        { multiline: true, maxLines: 8, maxLength: EDIT_SIZE, onChange: action('chat-draft', { id: conversation.id }) })],
      { id: conversation.id }),
      buttons(button('暂存这一段，继续写', 'chat-part'),
        !reviewing && button('整理当天日志', 'chat-daily'),
        turn && button('存整段对话', 'save-transcript')),
    )
  }

  async function chatSettings(s, data) {
    const mode = chatMode(s)
    const conversation = await thread(s, mode)
    s.chat = conversation
    const reviewing = mode === 'reflection'
    const hasTurns = conversation.turns.length > 0
    return stack(
      list([
        row(reviewing ? '新建复盘' : '新建对话', '', 'chat-new'),
        row('历史对话', '', 'open', { name: 'threads', mode }),
        row('选择模型', s.model.model, 'open', { name: 'models' }),
        hasTurns && row('重命名对话', '', 'open', { name: 'rename', mode }),
        hasTurns && row('删除对话', '', 'open', {
          name: 'confirm', target: 'chat', title: conversation.title || '当前对话', value: conversation.id, mode,
        }),
      ].filter(Boolean)),
      reviewing ? choices('discussion-scope', REFLECTION_SCOPES,
        s.reflectionScopes?.[conversation.id] ?? conversation.turns.at(-1)?.reviewScope ?? '')
        : dateInput(s, data, '记入整理记录的日期'),
      !reviewing && field(data, 'memory', 'toggle', '参考近期日志和报告', s.memory !== false, { onChange: action('memory') }))
  }

  async function threads(s) {
    const { conversations } = await thread(s, chatMode(s))
    const page = s.page.page ?? 1
    return stack(list(conversations.slice((page - 1) * 12, page * 12).map(({ id, title, lastDate }) =>
      row(title, lastDate, 'chat-select', { id })), '还没有保存的对话'), pager(page, Math.ceil(conversations.length / 12), 'list-page'))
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
    const titles = { chat: '删除对话', goal: '移除目标', template: '删除模板', restore: '恢复备份', 'delete-backup': '删除备份' }
    const label = titles[s.page.target]
    const version = s.page.stamp ? `\n备份于 ${s.page.stamp}` : ''
    const operation = s.page.target === 'delete-backup' ? '永久删除备份' : label
    return stack(notice(`${operation} · ${s.page.title}${version}`, 'warn'), {
      type: 'confirm', id: 'confirm', confirmLabel: label, cancelLabel: '取消',
    })
  }

  const views = {
    daily, tasks, weekly, monthly, chat: chatView, reflection: chatView, models, templates, template,
    goal, manage, history, 'history-document': historyDocument, workspaces, document, threads, rename, sources, confirm,
    'chat-settings': chatSettings,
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

  async function currentEditor(s) {
    if (s.page.name === 'daily') return dayEditor(s)
    if (s.page.name === 'template' && s.page.draft) return s.page.draft
    throw new Error('请先打开编辑页')
  }

  async function updateDay(s, event) {
    if (s.page.name !== 'daily') return
    const entry = await dayEditor(s)
    if (entry.token !== event.value?.token || entry.page !== event.value?.page) return
    entry.pages[entry.page - 1] = formText(event, 'body', EDIT_SIZE)
    entry.dirty = true
    if (entry.conflict) return publish(s, '有保存冲突，当前草稿已保留')
    return saveDay(s, entry)
  }

  function switchDate(s, date) {
    dayFileName(date)
    s.date = date
    s.images = []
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

  function sendChat(s, id, currentText, useDraft = true) {
    if (s.job) return { toast: '正在处理上一项操作' }
    const conversation = s.chat
    if (!conversation || id !== conversation.id || conversation.mode !== chatMode(s)) {
      throw new Error('请切回要发送的对话')
    }
    const draft = draftOf(s, id)
    if (useDraft) draft.text = currentText
    const prompt = (useDraft ? [...draft.parts, currentText].filter(Boolean).join('\n\n') : currentText).trim()
    if (!prompt || prompt.length > 12000) throw new Error('请输入 1 至 12000 个字符的对话内容')
    const reviewing = conversation.mode === 'reflection'
    const date = reviewing ? today() : s.date
    const payload = {
      root: s.root, date, conversation: id, prompt, memory: !reviewing && s.memory !== false,
      ...s.model,
      ...(reviewing ? { reviewScope: s.reflectionScopes?.[id] ?? conversation.turns.at(-1)?.reviewScope ?? '' }
        : { images: s.images.slice() }),
    }
    const contents = JSON.stringify(payload)
    if (draft.request?.contents !== contents) draft.request = { contents, id: randomUUID() }
    const path = reviewing ? '/review/send' : '/chat/send'
    return start(s, 'AI 正在回复…', () => api(path, { ...payload, id: draft.request.id }), () => {
      draft.request = null
      if (useDraft && [...draft.parts, draft.text].filter(Boolean).join('\n\n').trim() === prompt) {
        draft.parts = []
        draft.text = ''
      }
      if (s.chat?.id === id) {
        s.chatTurn = 0
        s.page.part = 1
      }
      return '已收到 AI 回复'
    })
  }

  function newChat(s, mode) {
    const id = randomUUID()
    s.threads[mode] = id
    s.chatTurn = 0
    s.notice = ''
    return id
  }

  function enterModule(s, { value }) {
    if (!Object.hasOwn(MODULES, value?.name)) return
    s.page = { name: value.name }
    s.back = []
    s.notice = ''
    return { ...redraw(), open: `panel:${WORK_PANEL}` }
  }

  const PAGE_ARGUMENTS = ['ref', 'id', 'mode', 'target', 'value', 'index', 'title', 'version', 'expected', 'revision', 'edit', 'stamp']
  const actions = {
    module: enterModule,
    'chat-mode'(s, { value }) {
      if (!CHAT_MODES.some(([name]) => name === value?.value) || s.page.name === value.value) return
      s.page = { name: value.value }
      s.chatTurn = 0
      s.notice = ''
      return redraw()
    },
    open(s, { value }) {
      if (!SUBPAGES.includes(value?.name)) return
      const args = Object.fromEntries(PAGE_ARGUMENTS.filter((key) =>
        ['string', 'boolean', 'number'].includes(typeof value[key])).map((key) => [key, value[key]]))
      const outcome = open(s, value.name, args)
      if (value.name === 'history' && !s.historyResults && !s.job) return lookupHistory(s)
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
      s.chat = null
      s.chatTurn = 0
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
      if (s.page.name === 'monthly') s.month = date.slice(0, 7)
      else switchDate(s, date)
      return redraw()
    },
    'step-date'(s, { value }) {
      const amount = Number(value?.value)
      if ([-7, -1, 1, 7].includes(amount)) switchDate(s, addDays(s.date, amount))
      return redraw()
    },
    'step-month'(s, { value }) {
      if (value?.value === '-1') s.month = addDays(s.month + '-01', -1).slice(0, 7)
      if (value?.value === '1') s.month = addDays(monthDates(s.month).at(-1), 1).slice(0, 7)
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
    'note-kind'(s, { value }) {
      s.ai = value?.value === 'ai'
      return redraw()
    },
    'save-day': updateDay,
    async 'editor-page'(s, { value }) {
      const editor = await currentEditor(s)
      const page = value?.page
      if (Number.isSafeInteger(page) && page > 0 && page <= editor.pages.length) editor.page = page
      return redraw()
    },
    async 'editor-add'(s) {
      const editor = await currentEditor(s)
      editor.pages.push('')
      editor.page = editor.pages.length
      return redraw()
    },
    async 'reload-day'(s) {
      s.editors.delete((await dayEditor(s)).key)
      s.notice = '已载入文件中的版本'
      return redraw()
    },
    async 'overwrite-day'(s) {
      const entry = await dayEditor(s)
      if (!entry.conflict) return
      await saveDay(s, entry, true)
      return redraw()
    },
    async 'pick-image'(s) {
      if (s.page.name !== 'daily' || s.ai || typeof go.readPickedFile !== 'function') return
      const entry = await dayEditor(s)
      s.picker = { key: entry.key, entry }
      return { type: 'pickImage', action: 'picked-image', maxFiles: 4 }
    },
    async 'picked-image'(s, event) {
      const selected = s.picker
      s.picker = null
      if (event.value?.status !== 'selected' || !selected) return
      const [root, date] = JSON.parse(selected.key)
      const links = []
      for (const file of event.value.files.slice(0, 4)) {
        event.signal?.throwIfAborted()
        const data = Buffer.from(go.readPickedFile(file.handle)).toString('base64')
        const { attachment } = await api('/attachment/save', { root, date, name: file.name, data })
        links.push(`![${attachment.name}](${attachment.ref})`)
      }
      const entry = selected.entry
      const parts = pagesOf([entry.pages.join('').trimEnd(), ...links].filter(Boolean).join('\n\n'), EDIT_SIZE)
      entry.pages = parts
      entry.page = parts.length
      await saveDay(s, entry)
      return redraw()
    },
    async 'read-images'(s, { value }) {
      if (value?.date) switchDate(s, value.date)
      const source = (await call(s, '/entry', { date: s.date })).content
      const photos = attachmentLinks(source).filter((item) => item.image).map((item) => item.ref)
      const images = value?.ref ? photos.filter((ref) => ref === value.ref) : photos.slice(0, 4)
      if (!images.length) return { toast: '请先从当天日志选择图片' }
      const id = newChat(s, 'chat')
      s.images = images
      draftOf(s, id).text = promptForImages
      return open(s, 'chat')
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
    'week-generate'(s) {
      const values = { root: s.root, start: s.date, template: s.template, ...s.model }
      return start(s, '正在生成周报…', () => api('/summarize', values), () => '周报已保存')
    },
    'week-evaluate'(s) {
      const values = { root: s.root, start: s.date, ...s.model }
      return start(s, '正在评价周报…', () => api('/week/review', values), () => '周报评价已保存')
    },
    'month-generate'(s) {
      const values = { root: s.root, month: s.month, ...s.model }
      return start(s, '正在生成月报…', () => api('/month/summarize', values), () => '月报已保存')
    },
    'month-evaluate'(s) {
      const values = { root: s.root, month: s.month, ...s.model }
      return start(s, '正在复盘本月目标…', () => api('/month/review', values), () => '目标复盘已保存')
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
      const saved = await call(s, '/template/save', { name: draft.name, body: draft.pages.join('') })
      s.template = 'custom:' + saved.name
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
    'discussion-scope'(s, { value }) {
      if (!REFLECTION_SCOPES.some(([scope]) => scope === value?.value) || !s.chat?.id) return
      s.reflectionScopes ??= {}
      s.reflectionScopes[s.chat.id] = value.value
      return redraw()
    },
    'chat-new'(s) {
      const mode = chatMode(s)
      newChat(s, mode)
      s.images = []
      s.page.part = 1
      return s.page.name === mode ? redraw() : returnTo(s, mode)
    },
    async 'chat-select'(s, { value }) {
      const mode = chatMode(s)
      const conversation = (await thread(s, mode)).conversations.find(({ id }) => id === value?.id)
      if (!conversation) throw new Error('这段对话已不可用')
      s.threads[mode] = conversation.id
      s.chatTurn = 0
      if (mode === 'chat') switchDate(s, conversation.lastDate)
      const outcome = returnTo(s, mode)
      s.page.part = 1
      return outcome
    },
    'chat-turn'(s, { value }) {
      if (Number.isSafeInteger(value?.offset) && value.offset >= 0 &&
          value.offset < (s.chat?.turns.length ?? 0)) s.chatTurn = value.offset
      s.page.part = 1
      return redraw()
    },
    'chat-images'(s, { value }) {
      const page = s.imagePage ?? 0
      const offered = new Set((s.photoList ?? []).slice(page * 8, (page + 1) * 8).map(({ ref }) => ref))
      const elsewhere = s.images.filter((ref) => !offered.has(ref))
      s.images = [...new Set([...elsewhere, ...(value?.values ?? []).filter((ref) => offered.has(ref))])].slice(0, 4)
      return redraw()
    },
    'image-page'(s, { value }) {
      if (Number.isSafeInteger(value?.page) && value.page > 0) s.imagePage = value.page - 1
      return redraw()
    },
    'chat-draft'(s, event) {
      if (event.value?.id === s.chat?.id) draftOf(s, s.chat.id).text = formText(event, 'prompt', EDIT_SIZE)
    },
    'chat-part'(s) {
      if (!s.chat?.id) return
      const draft = draftOf(s, s.chat.id)
      if (!draft.text.trim()) return { toast: '可以先输入一段内容' }
      if ([...draft.parts, draft.text].join('\n\n').length > 11500) return { toast: '已接近对话长度上限' }
      draft.parts.push(draft.text)
      draft.text = ''
      return redraw()
    },
    'chat-send'(s, event) { return sendChat(s, event.value?.id, formText(event, 'prompt', EDIT_SIZE, true)) },
    'chat-daily'(s) { return sendChat(s, s.chat?.id, '请整理当天已经记录的学习和工作内容，保留重要事实、数据和下一步。', false) },
    'save-reply'(s) {
      if (!s.turn) return
      const body = s.turn.task || s.turn.reviewThread
        ? archiveTaskNote(`## ${s.turn.reviewThread || s.turn.task?.type === 'review' ? '工作复盘' : '任务查找'}\n\n${s.turn.reply}`)
        : s.turn.reply
      return appendNote(s, body)
    },
    async 'save-transcript'(s) {
      const result = await call(s, '/chat/transcript', { id: s.chat?.id })
      return appendNote(s, result.content)
    },
    async 'chat-title'(s, event) {
      if (event.value?.id !== s.threads[chatMode(s)]) return
      await call(s, '/chat/title', { id: event.value.id, title: formText(event, 'name', 60), date: s.date })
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
        if (s.threads[job.mode] !== job.value) throw new Error('请选择当前对话后再删除')
        await call(s, '/chat/delete', { id: job.value })
        s.prompts.delete(job.value)
        delete s.threads[job.mode]
        s.chatTurn = 0
      } else if (job.target === 'template') {
        await call(s, '/template/delete', { name: job.value })
        if (s.template === 'custom:' + job.value) s.template = ''
        return returnTo(s, 'templates')
      } else if (job.target === 'restore') {
        await call(s, '/history/restore', { name: job.ref, id: job.revision, expected: job.expected })
        for (const [key] of s.editors) {
          const [root, date, ai] = JSON.parse(key)
          if (root === s.root && dayFileName(date, ai) === job.ref) s.editors.delete(key)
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

  go.panel(WORK_PANEL, {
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
      s.data = data
      for (const emit of s.listeners) emit(data)
      const title = s.workspaces?.find(({ path }) => path === s.root)?.title
      const pageTitle = titleOf(s.page.name)
      return { v: 2, title: title ? short(`${pageTitle} · ${title}`, 90) : pageTitle,
        ...stack(s.page.name !== 'home' && pageHeader(s),
          s.job ? notice(s.job) : s.notice && s.page.name !== 'daily' && notice(s.notice), body) }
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
  })
}

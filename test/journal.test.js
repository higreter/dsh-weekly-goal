import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { apply } from '../index.js'
import { mountGoPanel } from '../go-panel.js'

const date = '2026-12-09'

// Exercise the same handlers used by the browser, without running a DSH session.
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'weekly-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const routes = new Map()
  const requests = []
  const searches = []
  const services = {
    connection: { requestRejection: () => undefined },
    workingDirectory: { defaultDirectory: root },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'test' }) },
    llm: {
      async *stream(request) {
        requests.push(request)
        yield { type: 'text-delta', text: '已核验。' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    web: {
      async search({ query }) {
        searches.push(query)
        return { content: '示例结果', sources: [] }
      },
    },
  }
  apply({
    get: (key) => services[key],
    inject(keys, mount) {
      if (keys.includes('webServer')) mount({
        effect: (register) => register(),
        get: (key) => services[key],
        webServer: { register: ({ path, handler, auth }) => {
          assert.equal(auth, 'required')
          routes.set(path.replace(/^\/plugins\/[^/]+/, ''), handler)
        } },
      })
    },
  })
  async function call(path, data = {}, method = 'POST', expected = 200) {
    const input = { root, date, ...data }
    const request = Readable.from([Buffer.from(JSON.stringify(input))])
    Object.assign(request, { headers: {}, method, url: path + '?' + new URLSearchParams(input) })
    let status, body
    await routes.get(path)(request, {
      writeHead(code) { status = code },
      end(raw) { body = JSON.parse(raw) },
    })
    assert.equal(status, expected, path + ' ' + (body.error ?? ''))
    return body
  }
  return { call, folder: join(root, '周报'), requests, searches, routes, root, llm: services.llm, services }
}

test('Every HTTP route requires DSH admission before reading input or returning workspace data', async (t) => {
  const { services, routes, requests, searches, folder } = await setup(t)
  const { signal } = new AbortController()
  let checks = 0
  async function denied(path, expected, { peer, origin } = {}) {
    const req = {
      headers: { origin, accept: 'application/x-ndjson' },
      get method() { assert.fail('method accessed before admission') },
      get url() { assert.fail('URL accessed before admission') },
      on() { assert.fail('body read before admission') },
    }
    let status, body
    await routes.get(path)(req, {
      writeHead(code, headers) {
        status = code
        assert.equal(headers['Cache-Control'], 'no-store')
      },
      write() { assert.fail('stream started before admission') },
      end(raw) { body = JSON.parse(raw) },
    }, peer)
    assert.equal(status, expected, path)
    assert.deepEqual(Object.keys(body).sort(), ['error', 'ok'])
    assert.equal(body.ok, false)
    assert.doesNotMatch(body.error, /private details/)
  }
  assert(routes.has('/attachment') && routes.has('/chat/send') && routes.has('/save'))
  services.connection = {
    requestRejection(req) { assert.equal(req.headers.origin, undefined); checks++; return 401 },
    admit() { assert.fail('must not fall back after rejection') },
  }
  for (const path of routes.keys()) await denied(path, 401)
  assert.equal(checks, routes.size)
  for (const connection of [undefined, {}, { requestRejection: () => null },
    { requestRejection: () => { throw new Error('private details') } },
    { admit: async () => { throw new Error('private details') } },
    { admit: () => ({}) }, { admit: () => ({ peer: null }) },
    { admit: () => ({ peer: { signal }, rejection: 403 }) },
  ]) {
    services.connection = connection
    await denied('/bootstrap', 403, { origin: 'http://127.0.0.1:9999' })
  }
  services.connection = { admit: () => ({ rejection: 503 }) }
  await denied('/review/send', 503)
  services.connection = { admit: async () => ({ rejection: 401 }) }
  await denied('/attachment', 401)
  services.connection = { requestRejection: () => undefined }
  await denied('/save', 403, { origin: 'https://example.org', peer: { signal } })
  await denied('/save', 403, { peer: { signal: AbortSignal.abort() } })
  await denied('/save', 403, { peer: {} })
  assert.equal(requests.length + searches.length, 0)
  await assert.rejects(readFile(join(folder, date + '.md')), { code: 'ENOENT' })
})

test('DSH admission works for both legacy Connection and WebServer-provided peers', async (t) => {
  const { call, services, routes, root } = await setup(t)
  const peer = { signal: new AbortController().signal }
  services.connection = { admit: async (req) => {
    assert.equal(req.method, 'GET')
    return { peer }
  } }
  assert((await call('/bootstrap', {}, 'GET')).workspaces.some((item) => item.path === root))
  let checked = false
  services.connection = { requestRejection() { checked = true; return 403 } }
  let status
  await routes.get('/bootstrap')({ headers: {}, method: 'GET', url: '/bootstrap' }, {
    writeHead(code) { status = code },
    end(raw) { assert(JSON.parse(raw).workspaces.some((item) => item.path === root)) },
  }, peer)
  assert.equal(status, 200)
  assert.equal(checked, false)
  await call('/bootstrap', {}, 'GET', 403)
  assert.equal(checked, true)
})

test('A correction survives staging and exact retries are idempotent', async (t) => {
  const { call } = await setup(t)
  const add = (content) => call('/journal/organized/add', { content })
  await add('未完成库存核验。')
  const result = await add('完成库存核验。')
  assert.equal(result.content, '未完成库存核验。\n\n完成库存核验。\n')
  assert.equal((await add('完成库存核验。')).version, result.version)
})

test('Merging handles additions, manual edits and changes during confirmation', async (t) => {
  const { call, folder } = await setup(t)
  const staged = '- [x] 核验 36 张'
  const merge = '/journal/organized/merge'
  const first = await call('/save/ai', { content: staged })
  await call(merge, { expected: first.version })
  const next = await call('/save/ai', { content: staged + '\n\n- [x] 已归档' })
  const expected = next.version
  const appended = await call(merge, { expected })
  assert.equal(appended.content.match(/核验/g).length, 1)
  assert((await call(merge, { expected })).unchanged)
  const manual = appended.content.replace('36', '35')
  await call('/save', { content: manual, expected: appended.version })
  const review = await call(merge, { expected })
  assert(review.review)
  assert.equal(review.addition, staged)
  assert.equal(await readFile(join(folder, date + '.md'), 'utf8'), manual)
  await call('/save', { content: manual + '\n补充说明' })
  await call(merge, { expected, actualVersion: review.actualVersion, addition: staged }, 'POST', 409)
  const current = await call(merge, { expected })
  const saved = await call(merge, { expected, actualVersion: current.actualVersion, addition: '另有 1 张待确认' })
  assert(saved.content.includes('35 张') && !saved.content.includes('36 张') && saved.content.includes('1 张待确认'))
})

test('Old merge comments stay on disk until an explicit edit', async (t) => {
  const { call, folder } = await setup(t)
  await call('/save', { content: '原始内容' })
  const file = join(folder, date + '.md')
  const raw = '<!-- wr-merged-organized:' + 'a'.repeat(64) + ' -->\n已归档\n<!-- /wr-merged-organized -->\n'
  await writeFile(file, raw)
  const entry = await call('/entry', {}, 'GET')
  assert.equal(entry.content, '已归档\n')
  assert.equal(await readFile(file, 'utf8'), raw)
  await call('/save', { expected: entry.version, content: '手动更新' })
})

test('Template copies cannot overwrite each other or a newer custom edit', async (t) => {
  const { call } = await setup(t)
  const preview = () => call('/template/preview', { id: 'kpt' }, 'GET')
  const { copyName: name } = await preview()
  const create = { name, original: '', body: '第一份' }
  await call('/template/save', create)
  assert.notEqual((await preview()).copyName, name)
  await call('/template/save', { ...create, body: '新副本' }, 'POST', 409)
  const { version: expected } = await call('/template/get', { name }, 'GET')
  await call('/template/save', { name, original: name, expected, body: '更新' })
  await call('/template/save', { name, original: name, expected, body: '旧稿' }, 'POST', 409)
})

test('Weekly reviews and monthly reports use separate, versioned writing instructions', async (t) => {
  const { call, requests, folder } = await setup(t)
  const start = '2026-12-07'
  const month = '2026-12'
  const week = () => call('/week', { start }, 'GET')
  const monthly = () => call('/month', { month }, 'GET')
  const save = (writing, preset, prompt, expected = 200) => call('/report-style/save', {
    kind: writing.kind, preset, prompt, expected: writing.version,
  }, 'POST', expected)
  await call('/save', { content: '核验了 36 张单据。' })
  await call('/summarize', { start })
  const review = (await week()).writing
  const summary = (await monthly()).writing
  assert.equal(review.preset, 'brief')
  assert.equal(summary.preset, 'brief')
  await call('/week/review', { start })
  assert.match(requests.at(-1).system, /最多 3 条/)
  await call('/month/summarize', { month })
  assert.match(requests.at(-1).system, /至多 5 条/)
  assert.doesNotMatch(requests.at(-1).system, /记录覆盖/)
  const previous = (await monthly()).summary.content
  const count = requests.length
  await save(review, 'issues', '只看延期风险')
  await save(summary, 'custom', '交付物按项目列成表格')
  await save(review, 'check', '过时的设置', 409)
  await call('/week/review', { start, writingVersion: review.version }, 'POST', 409)
  await call('/month/summarize', { month, writingVersion: summary.version }, 'POST', 409)
  await save(summary, 'custom', '  ', 400)
  await save(summary, 'issues', '', 400)
  await save(review, 'brief', '字'.repeat(601), 400)
  assert.equal((await monthly()).summary.content, previous)
  assert.equal(requests.length, count)
  assert.equal((await week()).writing.prompt, '只看延期风险')
  assert.equal((await monthly()).writing.preset, 'custom')
  await call('/week/review', { start })
  assert.match(requests.at(-1).system, /按影响从大到小排列/)
  assert.match(requests.at(-1).system, /只看延期风险/)
  assert.doesNotMatch(requests.at(-1).system, /交付物按项目列成表格/)
  await call('/month/summarize', { month })
  assert.match(requests.at(-1).system, /交付物按项目列成表格/)
  assert.match(requests.at(-1).system, /不要编造信息/)
  assert.doesNotMatch(requests.at(-1).system, /只看延期风险|本月概览|至多 5 条/)
  await call('/summarize', { start })
  assert.doesNotMatch(requests.at(-1).system, /只看延期风险|交付物按项目列成表格/)
  await writeFile(join(folder, '模板', '月报.json'), '{')
  const invalid = await monthly()
  assert.match(invalid.writing.warning, /格式有误/)
  assert(invalid.summary.content)
  await save(invalid.writing, 'brief', '')
  assert.equal((await monthly()).writing.prompt, '')
})

test('Web lookup and personal history use separate sources', async (t) => {
  const { call, searches } = await setup(t)
  const send = (prompt) => call('/chat/send', { conversation: randomUUID(), id: randomUUID(), prompt, webSearch: true })
  await send('帮我搜索一下 DSH Go 最新版本')
  await send('联网搜索 React 官方文档')
  await send('查找「库存核验」的任务')
  await send('我之前做过 agent 相关任务吗？')
  assert.deepEqual(searches, ['帮我搜索一下 DSH Go 最新版本', '联网搜索 React 官方文档'])
})

test('Long summaries include message endings and only the selected date', async (t) => {
  const { call, requests } = await setup(t)
  const id = randomUUID()
  const send = (prompt, day) => call('/chat/send', { conversation: id, id: randomUUID(), date: day, prompt })
  await send('前一天的内容', '2026-12-08')
  for (let i = 0; i < 4; i++) await send('说明'.repeat(4200) + '验收编号ZB-' + i, date)
  requests.length = 0
  const result = await call('/chat/journal-summary', { id })
  assert.equal(result.turnCount, 4)
  assert(result.batchCount > 1)
  const inputs = JSON.stringify(requests.map((r) => r.messages))
  assert(!inputs.includes('前一天的内容'))
  for (let i = 0; i < 4; i++) assert(inputs.includes('验收编号ZB-' + i))
})

test('Chat and reflection stream real deltas, save only complete replies and deduplicate retries', async (t) => {
  const { root, call, routes, llm } = await setup(t)
  for (const path of ['/chat/send', '/review/send']) {
    const conversation = randomUUID()
    const data = { root, date, conversation, prompt: '今天读了红楼梦', id: randomUUID() }
    let interrupt = true
    let events
    llm.stream = async function* () {
      yield { type: 'text-delta', text: '读了《红' }
      assert.deepEqual(events, [{ delta: '读了《红' }])
      if (interrupt) throw new Error('中断')
      yield { type: 'text-delta', text: '楼梦》。' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
    const send = async () => {
      events = []
      const request = Readable.from([Buffer.from(JSON.stringify(data))])
      Object.assign(request, { headers: { accept: 'application/x-ndjson' }, method: 'POST', url: path })
      await routes.get(path)(request, {
        writeHead(status, headers) {
          assert.equal(status, 200)
          assert.match(headers['Content-Type'], /application\/x-ndjson/)
        },
        write(line) { events.push(JSON.parse(line)) },
        end() {},
      })
      return events.at(-1)
    }
    const read = () => call('/chat/thread', { id: conversation }, 'GET')
    assert.match((await send()).error, /中断/)
    assert.equal((await read()).turns.length, 0)
    interrupt = false
    const result = await send()
    assert.equal(result.turn.reply, '读了《红楼梦》。')
    assert.equal(events.length, 3)
    assert.deepEqual(await send(), result)
    assert.equal(events.length, 1)
    assert.equal((await read()).turns.length, 1)
  }
})

async function openAssistantPage(panels, name, scope = {}) {
  const menu = panels['weekly-ai']
  const { items } = (await menu.view(scope)).children[0]
  const { action } = items.find((item) => item.action.args.name === name)
  const result = await menu.actions[action.id](scope, { value: action.args })
  assert.equal(result.open, 'panel:weekly-chat')
  assert.equal(result.refresh, 'weekly-chat')
  return panels[result.open.slice(6)]
}

test('Native AI menu opens three full pages without rendering the selected page in the menu', async () => {
  const panels = {}
  const calls = []
  const caps = { components: ['form', 'textField'] }
  const api = async (path) => {
    calls.push(path)
    if (path === '/bootstrap') return { workspaces: [{ path: 'project' }] }
    if (path === '/chat/threads') return { conversations: [] }
    if (path === '/chat/thread') return { turns: [] }
    assert.fail(path)
  }
  mountGoPanel({ dshGo: { panel: (id, panel) => { panels[id] = panel } } }, api, () => date)
  const { dshGo } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  for (const id of ['weekly-ai', 'weekly-chat']) {
    assert.equal(dshGo.contributes.panels.find((item) => item.id === id)?.presentation, 'page')
  }
  const home = panels.weekly
  const { action } = home.view().children[0].items.find((item) => item.title === 'AI 对话')
  const link = await home.actions[action.id]({}, { value: action.args })
  assert.equal(link.open, 'panel:weekly-ai')
  const menu = panels[link.open.slice(6)]
  const initial = menu.view()
  assert.equal(initial.children.length, 1)
  assert.equal(initial.children[0].type, 'list')
  assert.deepEqual(initial.children[0].items.map((item) => item.title), ['对话', '查任务', '复盘'])
  assert.deepEqual(calls, [])
  for (const name of ['tasks', 'reflection', 'chat']) {
    const panel = await openAssistantPage(panels, name)
    const page = await panel.view({}, caps)
    const body = JSON.stringify(page)
    assert(!body.includes('chat-mode') && !body.includes('chat-tools'))
    assert.equal(body.includes('任务关键词'), name === 'tasks')
    assert.equal(body.includes('复盘消息'), name === 'reflection')
    assert.equal(body.includes('chat-send'), name !== 'tasks')
    assert.equal(body.includes('data.date'), name === 'chat')
    if (name === 'tasks') assert.deepEqual(calls, ['/bootstrap'])
    if (name === 'chat') {
      assert.deepEqual(page.children[0], { type: 'date', label: '日期', bind: 'data.date', onChange: 'date' })
    }
    assert.deepEqual(menu.view(), initial)
  }
  assert.equal(await menu.actions['ai-open']({}, { value: { name: 'daily' } }), undefined)
})

test('Native chat updates separate sender and assistant bubbles before refresh and restores interrupted drafts', async () => {
  const panels = {}
  const turns = []
  const scope = {}
  let data, finish, refreshed, release
  const api = async (path, args, onDelta) => {
    if (path === '/bootstrap') return { workspaces: [{ path: 'project' }] }
    if (path === '/chat/threads') return { conversations: [{ id: 'topic' }] }
    if (path === '/chat/thread') return { turns: turns.slice() }
    if (path === '/entry' || path === '/entry/ai') return { content: '' }
    assert.equal(path, '/chat/send')
    onDelta('你读了《红')
    await new Promise((resolve) => { release = resolve })
    if (args.prompt === '发送失败') throw new Error('网络中断')
    const turn = { ...args, reply: '你读了《红楼梦》。' }
    turns.push(turn)
    return { turn }
  }
  mountGoPanel({ dshGo: {
    panel: (id, panel) => { panels[id] = panel },
    refresh: () => finish(),
  } }, api, () => date)
  const panel = panels['weekly-chat']
  const render = () => panel.view(scope, { components: ['form', 'textField'] })
  const submit = async (text) => {
    refreshed = new Promise((resolve) => { finish = resolve })
    const { patch } = await panel.actions['chat-send'](scope, {
      value: { id: 'topic', date, values: { 'data.prompt': text } },
    })
    assert.equal(patch.prompt, '')
    assert.equal(patch.sending, true)
    assert(patch.chatMine.includes(text))
    assert(!patch.chatWindow.includes(text))
  }
  await openAssistantPage(panels, 'chat', scope)
  const stop = panel.data(scope, (next) => { data = next })
  const initial = JSON.stringify(await render())
  assert(!initial.includes('data.chatMine') && !initial.includes('data.chatWindow'))
  await submit('今天读了红楼梦')
  assert.match(data.chatWindow, /你读了《红$/)
  assert.equal(turns.length, 0)
  const streaming = JSON.stringify(await render())
  assert.equal(JSON.parse(streaming).children[0].type, 'date')
  assert(streaming.includes('今天读了红楼梦') && streaming.includes('data.chatWindow') && streaming.includes('停止回复'))
  await panels.weekly.actions.module(scope, { value: { name: 'daily' } })
  await panels['weekly-work'].view(scope, { components: ['form', 'textField'] })
  assert.match(data.chatWindow, /你读了《红$/)
  release()
  await refreshed
  assert.equal(data.sending, false)
  assert.equal(data.prompt, '')
  assert.match(data.chatWindow, /你读了《红楼梦》。/)
  const saved = JSON.stringify(await render())
  assert(saved.includes('今天读了红楼梦') && saved.includes('你读了《红楼梦》。'))
  assert(!saved.includes('data.chatMine') && !saved.includes('data.chatWindow'))
  await submit('发送失败')
  release()
  await refreshed
  assert.equal(data.prompt, '发送失败')
  assert.match(data.chatWindow, /网络中断/)
  const failed = JSON.stringify(await render())
  assert(failed.includes('网络中断') && failed.includes('你读了《红楼梦》。'))
  assert.equal(data.prompt, '发送失败')
  await submit('切换到别处')
  await openAssistantPage(panels, 'reflection', scope)
  await render()
  const other = data
  release()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(data, other)
  stop()
})

test('Mobile photo drafts stay in their composer until a successful send and never write either journal', async () => {
  const panels = {}
  const sent = [], writes = []
  const api = async (path, args, delta, photos) => {
    if (path === '/bootstrap') return { workspaces: [{ path: 'project' }] }
    if (path === '/chat/threads') return { conversations: [{ id: 'topic' }] }
    if (path === '/chat/thread') return { turns: [] }
    if (path === '/entry' || path === '/entry/ai') return { content: '原文' }
    if (path === '/chat/send') {
      sent.push({ args, photos })
      if (sent.length === 1) throw new Error('连接失败')
      return { turn: { ...args, reply: '读图完成' } }
    }
    writes.push(path)
  }
  mountGoPanel({ dshGo: {
    panel: (id, panel) => { panels[id] = panel },
    readPickedFile: (handle) => Buffer.from(handle === 'bad' ? '00' : '89504e470d0a1a0a', 'hex'),
  } }, api, () => date)
  let panel = panels['weekly-work']
  const run = (action, value = {}) => panel.actions[action]({}, { value })
  const render = async () => JSON.stringify(await panel.view({}, { components: ['form', 'textField'], features: ['files'] }))
  await run('module', { name: 'daily' })
  const actual = await render()
  assert(actual.includes('data.body') && !actual.includes('data.organizedBody') && !actual.includes('pick-image'))
  await run('daily-mode', { value: 'organized' })
  const staged = await render()
  assert(staged.includes('data.organizedBody') && !staged.includes('data.body'))
  assert.equal((await run('daily-chat')).open, 'panel:weekly-chat')
  panel = panels['weekly-chat']
  const args = { id: 'topic', date }
  const pick = () => run('pick-image', args)
  const finish = (handle = 'ok') => run('picked-image', { status: 'selected', files: [{ handle, name: '凭证.png' }] })
  assert((await render()).includes('pick-image'))
  assert.equal((await pick()).type, 'pickImage')
  await openAssistantPage(panels, 'reflection')
  await render()
  assert((await finish()).toast)
  await openAssistantPage(panels, 'chat')
  assert(!(await render()).includes('凭证.png'))
  await pick()
  assert((await finish('bad')).toast)
  await pick()
  await finish()
  const pending = await render()
  assert(pending.includes('凭证.png') && !pending.includes('89504e47'))
  await run('drop-photo', { ...args, token: JSON.parse(pending.match(/"token":("[^"]+")/)[1]) })
  assert(!(await render()).includes('凭证.png'))
  await pick()
  await finish()
  await run('date', { value: '2025-01-02' })
  assert(!(await render()).includes('凭证.png'))
  await run('date', { value: date })
  assert((await render()).includes('凭证.png'))
  for (let i = 0; i < 2; i++) {
    await run('chat-send', { ...args, values: { 'data.prompt': '' } })
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal((await render()).includes('凭证.png'), i === 0)
    assert.equal(sent[i].photos.length, 1)
    assert.match(sent[i].args.prompt, /图片/)
    assert.deepEqual(sent[i].args.images, [])
    assert(!JSON.stringify(sent[i].args).includes('bytes'))
  }
  assert.equal(sent[0].args.id, sent[1].args.id)
  assert.deepEqual(writes, [])
})

test('A native chat draft is editable by date and only the approved revision is added', async () => {
  const panels = {}
  const writes = []
  const api = async (path, args) => {
    if (path === '/bootstrap') return { workspaces: [{ path: 'project' }] }
    if (path === '/chat/threads') return { conversations: [{ id: 'topic' }] }
    if (path === '/chat/thread') return { turns: [{ date, prompt: '今天的任务', reply: '已核验' }] }
    if (path === '/entry' || path === '/entry/ai') return { content: '' }
    if (path === '/chat/journal-summary') return { turnCount: 1, content: '核对 36 张' }
    writes.push({ path, ...args })
    return {}
  }
  mountGoPanel({ dshGo: { panel: (id, panel) => { panels[id] = panel } } }, api, () => date)
  const panel = panels['weekly-chat']
  const run = (action, value = {}) => panel.actions[action]({}, { value })
  const render = () => panel.view({}, { components: ['form', 'textField'] })
  const argsOf = (view, id) => {
    if (!view || typeof view !== 'object') return
    if (view.id === id && view.args) return view.args
    for (const child of Object.values(view)) {
      const args = argsOf(child, id)
      if (args) return args
    }
  }
  await openAssistantPage(panels, 'chat')
  await render()
  await run('chat-summary')
  await new Promise((resolve) => setImmediate(resolve))
  const first = await render()
  const edit = argsOf(first, 'chat-summary-edit')
  assert(edit?.token)
  await run('chat-summary-edit', edit)
  const page = argsOf(await render(), 'chat-summary-save')
  await run('chat-summary-change', { ...page, value: '核对 35 张' })
  await run('date', { value: '2026-12-10' })
  assert(!JSON.stringify(await render()).includes('本次对话整理稿'))
  await run('date', { value: date })
  await render()
  let data
  const stop = panel.data({}, (next) => { data = next })
  assert.equal(data.summaryBody, '核对 35 张')
  await run('chat-summary-revert', edit)
  const restored = await render()
  assert(JSON.stringify(restored).includes('核对 36 张'))
  await run('chat-summary-edit', argsOf(restored, 'chat-summary-edit'))
  const save = argsOf(await render(), 'chat-summary-save')
  const submit = (text) => run('chat-summary-save', { ...save, values: { 'data.summaryBody': text } })
  assert((await submit('  ')).toast)
  await submit('核对 **35 张**')
  const revised = await render()
  assert(JSON.stringify(revised).includes('核对 **35 张**'))
  await run('chat-summary-add', argsOf(first, 'chat-summary-add'))
  assert.deepEqual(writes, [])
  await run('chat-summary-add', argsOf(revised, 'chat-summary-add'))
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(writes, [{ path: '/journal/organized/add', root: 'project', date, content: '核对 **35 张**' }])
  stop()
})

function mobileHost(services, options = {}) {
  const panels = {}
  const caps = { components: ['form', 'textField'], features: ['files'] }
  apply({
    get: (key) => services[key],
    inject(keys, mount) {
      if (keys.includes('dshGo')) mount({ dshGo: {
        panel: (id, panel) => { panels[id] = panel }, ...options,
      } })
    },
  })
  async function session(name) {
    const result = await panels.weekly.actions.module({}, { value: { name } })
    const panel = result.open === 'panel:weekly-ai' ? await openAssistantPage(panels, name) : panels[result.open.slice(6)]
    const state = {}
    state.stop = panel.data({}, (data) => { state.data = data })
    state.run = (id, value = {}) => panel.actions[id]({}, { value })
    state.view = async () => JSON.stringify(await panel.view({}, caps))
    state.args = async (id) => {
      const match = (await state.view()).match(new RegExp('"id":"' + id + '","args":(\\{[^}]+\\})'))
      assert(match, 'Missing action ' + id)
      return JSON.parse(match[1])
    }
    return state
  }
  return session
}

test('Go inserts a journal image into the selected original only and rejects a stale picker', async (t) => {
  const { services, call } = await setup(t)
  const session = mobileHost(services, { readPickedFile: () => Buffer.from('89504e470d0a1a0a', 'hex') })
  const daily = await session('daily')
  await daily.run('date', { value: date })
  const original = '记录'.repeat(440)
  await daily.run('save-day', { ...await daily.args('save-day'), value: original })
  const view = await daily.view()
  assert(view.includes('插入图片到原文') && !view.includes('发图片给 AI') && !view.includes('追加一页'))
  const pick = async () => daily.run('journal-pick', await daily.args('journal-pick'))
  const selected = { status: 'selected', files: [{ handle: 'img', name: '读书.png' }] }
  assert.equal((await pick()).type, 'pickImage')
  await daily.run('date', { value: '2026-12-10' })
  assert.match((await daily.run('journal-picked', selected)).toast, /切换/)
  assert.equal((await call('/entry', { date: '2026-12-10' }, 'GET')).content, '')
  await daily.run('date', { value: date })
  await pick()
  const saved = await daily.run('journal-picked', selected)
  assert.match(saved.toast, /已插入/)
  const entry = (await call('/entry', {}, 'GET')).content
  assert(entry.startsWith(original + '\n![读书.png](附件/' + date + '/'))
  assert.equal((await call('/entry/ai', {}, 'GET')).content, '')
  assert.equal((await call('/chat/threads', {}, 'GET')).conversations.length, 0)
  await daily.view()
  assert(daily.data.body.includes('读书.png'))
  daily.stop()
})

test('Go opens stored messages as literal bubbles with working older / latest navigation', async (t) => {
  const { services, call } = await setup(t)
  const first = randomUUID()
  for (let n = 1; n <= 9; n++) {
    await call('/chat/send', { id: randomUUID(), conversation: first, prompt: '进度第' + n + '次' })
  }
  await call('/chat/send', { id: randomUUID(), conversation: randomUUID(), prompt: '另一个主题' })
  const session = mobileHost(services)
  const chat = await session('chat')
  await chat.view()
  await chat.run('open', { name: 'threads', mode: 'chat' })
  const history = await chat.view()
  assert(history.includes('进度第9次') && history.includes('9 轮'))
  await chat.run('chat-select', { id: first })
  const latest = await chat.view()
  assert(latest.includes('进度第7次') && latest.includes('进度第9次') && latest.includes('已核验。'))
  assert(!latest.includes('data.chatMine') && !latest.includes('data.chatWindow'))
  await chat.run('chat-older', await chat.args('chat-older'))
  assert((await chat.view()).includes('进度第2次'))
  await chat.run('chat-older', await chat.args('chat-older'))
  assert((await chat.view()).includes('进度第1次'))
  await chat.run('chat-latest')
  assert((await chat.view()).includes('进度第9次'))
  await chat.run('open', { name: 'chat-journal' })
  const journal = await chat.view()
  assert(journal.includes('实际记录') && !journal.includes('data.date'))
  await chat.run('back')
  assert((await chat.view()).includes('进度第9次'))
  chat.stop()
})

test('The top chat date selects the message, journal and summary day without mixing drafts', async (t) => {
  const { services, call } = await setup(t)
  let ready
  const session = mobileHost(services, { refresh: (panel) => ready(panel) })
  const chat = await session('chat')
  const nextDay = '2026-12-10'
  const select = async (day) => {
    const picker = JSON.parse(await chat.view()).children[0]
    await chat.run(picker.onChange, { bind: picker.bind, value: day })
    const args = await chat.args('chat-send')
    assert.equal(chat.data.date, day)
    assert.equal(args.date, day)
    return args
  }
  const first = await select(date)
  await chat.run('chat-draft', { ...first, value: '留给前一天的草稿' })
  const second = await select(nextDay)
  assert.equal(chat.data.prompt, '')
  const stale = await chat.run('chat-send', { ...first, values: { 'data.prompt': '旧日期' } })
  assert.match(stale.toast, /日期已切换/)
  const sent = new Promise((resolve) => { ready = resolve })
  await chat.run('chat-send', { ...second, values: { 'data.prompt': '今天核对了 12 张单据' } })
  await sent
  const { turns } = await call('/chat/thread', { id: second.id }, 'GET')
  assert.deepEqual(turns.map((turn) => turn.date), [nextDay])
  await chat.view()
  const summarized = new Promise((resolve) => { ready = resolve })
  await chat.run('chat-summary')
  await summarized
  const add = await chat.args('chat-summary-add')
  const added = new Promise((resolve) => { ready = resolve })
  await chat.run('chat-summary-add', add)
  await added
  await chat.run('open', { name: 'chat-journal' })
  const journal = await chat.view()
  assert(journal.includes(nextDay) && journal.includes('已核验。') && !journal.includes('data.date'))
  assert.equal((await call('/entry/ai', { date }, 'GET')).content, '')
  await chat.run('back')
  await select(date)
  assert.equal(chat.data.prompt, '留给前一天的草稿')
  chat.stop()
})

test('Go can stop a stalled provider, retry immediately and ignore a late answer', { timeout: 4000 }, async (t) => {
  const { services, llm, call } = await setup(t)
  let entered, release, refreshed
  const waiting = new Promise((resolve) => { entered = resolve })
  const original = llm.stream
  llm.stream = async function * () {
    entered()
    await new Promise((resolve) => { release = resolve })
    yield { type: 'text-delta', text: '迟到的回答' }
  }
  const session = mobileHost(services, { refresh: (id) => refreshed(id) })
  const chat = await session('chat')
  const args = await chat.args('chat-send')
  const send = () => chat.run('chat-send', { ...args, values: { 'data.prompt': '背了单词' } })
  const stopped = new Promise((resolve) => { refreshed = resolve })
  await send()
  await waiting
  assert((await chat.view()).includes('停止回复'))
  await chat.run('chat-stop', await chat.args('chat-stop'))
  assert.equal(await stopped, 'weekly-chat')
  assert((await chat.view()).includes('已停止回复'))
  assert.equal(chat.data.prompt, '背了单词')
  llm.stream = original
  const retry = new Promise((resolve) => { refreshed = resolve })
  await send()
  await retry
  release()
  await new Promise((resolve) => setImmediate(resolve))
  const saved = (await call('/chat/thread', { id: args.id }, 'GET')).turns
  assert.deepEqual(saved.map((item) => item.reply), ['已核验。'])
  chat.stop()
})

test('Short Go messages need no staging and long parts remain visible until sent', async (t) => {
  const { services, call } = await setup(t)
  let done
  const sent = new Promise((resolve) => { done = resolve })
  const session = mobileHost(services, { refresh: done })
  const chat = await session('chat')
  const initial = await chat.view()
  assert(!initial.includes('分段写长消息') && !initial.includes('暂存这一段'))
  const args = await chat.args('chat-send')
  const first = '摘录'.repeat(430)
  await chat.run('chat-draft', { ...args, value: first })
  await chat.run('chat-part', await chat.args('chat-part'))
  const pending = await chat.view()
  assert(pending.includes('重启引擎后清空') && pending.includes('摘录'))
  await chat.run('chat-send', { ...args, values: { 'data.prompt': '最后一段' } })
  await sent
  const { turns } = await call('/chat/thread', { id: args.id }, 'GET')
  assert.equal(turns[0].prompt, first + '\n\n最后一段')
  assert(!(await chat.view()).includes('重启引擎后清空'))
  chat.stop()
})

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
        webServer: { register: ({ path, handler }) => routes.set(path.replace(/^\/plugins\/[^/]+/, ''), handler) },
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
  return { call, folder: join(root, '周报'), requests, searches, routes, root, llm: services.llm }
}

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

test('Native chat updates the same bounded window before refresh and restores interrupted drafts', async () => {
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
  const panel = panels['weekly-work']
  const render = () => panel.view(scope, { components: ['form', 'textField'] })
  const submit = async (text) => {
    refreshed = new Promise((resolve) => { finish = resolve })
    const { patch } = await panel.actions['chat-send'](scope, {
      value: { id: 'topic', date, values: { 'data.prompt': text } },
    })
    assert.equal(patch.prompt, '')
    assert.equal(patch.sending, true)
    assert(patch.chatWindow.includes(text))
  }
  await panel.actions.module(scope, { value: { name: 'chat' } })
  const stop = panel.data(scope, (next) => { data = next })
  const fields = []
  JSON.stringify(await render(), (key, node) => {
    if (node?.bind === 'data.chatWindow') fields.push(node)
    return node
  })
  assert.equal(fields.length, 1)
  assert.equal(fields[0].readOnly, true)
  assert.equal(fields[0].multiline, true)
  assert.equal(fields[0].maxLines, 8)
  await submit('今天读了红楼梦')
  assert.match(data.chatWindow, /你读了《红$/)
  assert.equal(turns.length, 0)
  release()
  await refreshed
  assert.equal(data.sending, false)
  assert.equal(data.prompt, '')
  assert.match(data.chatWindow, /你读了《红楼梦》。/)
  const saved = data.chatWindow
  await submit('发送失败')
  release()
  await refreshed
  assert.equal(data.prompt, '发送失败')
  assert.match(data.chatWindow, /网络中断/)
  await render()
  assert.equal(data.chatWindow, saved)
  assert.equal(data.prompt, '发送失败')
  await submit('切换到别处')
  await panel.actions['chat-mode'](scope, { value: { value: 'reflection' } })
  await render()
  const other = data
  release()
  await refreshed
  assert.equal(data, other)
  stop()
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
  const panel = panels['weekly-work']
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
  await run('module', { name: 'chat' })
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

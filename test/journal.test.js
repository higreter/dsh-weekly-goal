import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { apply } from '../index.js'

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
  return { call, folder: join(root, '周报'), requests, searches }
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

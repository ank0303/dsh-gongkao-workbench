// Public regression tests: use the repository's own synthetic fixtures only.
// They build a fake DSH Host ctx and capture the webServer prefix handler.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixture = path.join(here, 'fixtures', 'sample-data')
const entry = path.join(here, '..', 'index.js')

async function mount(t, { envDir, config } = {}) {
  // Isolate every test to a fresh directory. Do not touch the real ~/.dsh state.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'study-wb-test-'))
  const saved = { d: process.env.STUDY_WORKBENCH_DATA_DIR, s: process.env.STUDY_WORKBENCH_SKILL_DIR }
  process.env.STUDY_WORKBENCH_DATA_DIR = dataDir
  if (envDir === undefined) delete process.env.STUDY_WORKBENCH_SKILL_DIR
  else process.env.STUDY_WORKBENCH_SKILL_DIR = envDir
  // Unique query bursts fresh module evaluation per test (state caches live at module scope).
  const api = await import(pathToFileURL(entry).href + '?t=' + Date.now() + '-' + Math.random())
  let handler
  // Cordis passes the plugin row config as apply's second argument. Do not put
  // config on the context proxy: in real DSH, reading ctx.config throws unless
  // it is declared in `inject`, which is exactly what broke the mounted bundle.
  const ctx = {
    effect: (fn) => fn(),
    get: (name) => (name === 'connection' ? {} : undefined),
    webServer: { register: (r) => { handler = r.handler; return () => {} } },
  }
  api.apply(ctx, config || {})
  t.after(() => {
    if (saved.d === undefined) delete process.env.STUDY_WORKBENCH_DATA_DIR
    else process.env.STUDY_WORKBENCH_DATA_DIR = saved.d
    if (saved.s === undefined) delete process.env.STUDY_WORKBENCH_SKILL_DIR
    else process.env.STUDY_WORKBENCH_SKILL_DIR = saved.s
    fs.rmSync(dataDir, { recursive: true, force: true })
  })
  const call = async (method, p, body) => {
    const { Readable } = await import('node:stream')
    const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)])
    req.method = method
    req.url = '/study-workbench' + p
    req.headers = {}
    let response = null
    const res = { headersSent: false, writeHead: (code, headers) => { response = { code, headers } }, end: (text) => { response.body = text } }
    await handler(req, res)
    return { ...response, json: response.body ? JSON.parse(response.body) : null }
  }
  return { call, dataDir }
}

test('starts with no configured data source and shows a friendly empty state', async (t) => {
  const { call, dataDir } = await mount(t)
  const refs = await call('GET', '/refs')
  assert.equal(refs.code, 200)
  assert.equal(refs.json.skillDir, null)
  assert.equal(refs.json.source, 'unconfigured')
  assert.deepEqual(refs.json.refs, [])
  const questions = await call('GET', '/questions')
  assert.equal(questions.code, 200)
  assert.deepEqual(questions.json.questions, [])
  const state = await call('GET', '/state')
  assert.equal(state.code, 200)
  assert.deepEqual(state.json.wrong, [])
  assert.equal(fs.existsSync(path.join(dataDir, 'questions')), true)
  // The user can still use the workbench by importing their own question.
  const imported = await call('POST', '/questions/import', { module: '其他', raw: '## 练习示例\n\n1+1 等于多少？\n答案：2' })
  assert.equal(imported.json.ok, true)
  assert.equal(imported.json.added, 1)
})

test('reads a configured local data source and supports the main study loop', async (t) => {
  const { call } = await mount(t, { envDir: fixture })
  const refs = await call('GET', '/refs')
  assert.equal(refs.code, 200)
  assert.equal(refs.json.refs.length, 1)
  assert.equal(refs.json.refs[0].module, '资料分析')
  assert.match(refs.json.refs[0].md, /图表读数/)
  const questions = await call('GET', '/questions')
  assert.equal(questions.json.questions.length, 2)
  assert.equal(questions.json.questions[0].bank, 'skill')
  assert.match(questions.json.questions[0].body, /答案：B/)

  // Practice attempt + wrong-answer book
  const id = questions.json.questions[0].id
  await call('POST', '/log', { entry: { id, module: '资料分析', result: 'wrong' } })
  await call('POST', '/wrong', { action: 'add', item: { id, module: '资料分析', title: '总量与占比', body: '12 ÷ 40 = 30%' } })
  assert.equal((await call('GET', '/state')).json.wrong.length, 1)
  await call('POST', '/wrong', { action: 'update', item: { id, module: '资料分析', cause: '知识盲区' } })
  assert.equal((await call('GET', '/state')).json.wrong[0].cause, '知识盲区')

  // Notes, review cards and an exam record
  await call('POST', '/notes', { action: 'add', note: { title: '读数', body: '先看单位' } })
  assert.equal((await call('GET', '/notes')).json.notes.length, 1)
  await call('POST', '/cards', { action: 'add', card: { front: '占比', back: '部分除以整体' } })
  assert.equal((await call('GET', '/cards')).json.cards.length, 1)
  await call('POST', '/exams', { action: 'add', exam: { title: '匿名复盘', total: 70 } })
  assert.equal((await call('GET', '/exams')).json.exams.length, 1)

  // Timed mock paper draws from the configured data source.
  const mock = await call('POST', '/mock/paper', { module: '资料分析', count: 2 })
  assert.equal(mock.code, 200)
  assert.equal(mock.json.ok, true)
  assert.equal(mock.json.questions.length, 2)
  // Custom imports work alongside the configured source.
  const imported = await call('POST', '/questions/import', { module: '其他', raw: '## 样例\n\nQuestion?\n答案：A' })
  assert.equal(imported.json.added, 1)
  assert.equal((await call('GET', '/questions')).json.questions.length, 3)
  // Settings persist inside this temporary data directory.
  await call('POST', '/settings', { settings: { examId: 'guokao' } })
  assert.equal((await call('GET', '/state')).json.settings.examId, 'guokao')
})

test('plugin setting wins over STUDY_WORKBENCH_SKILL_DIR; missing directory degrades gracefully', async (t) => {
  const { call } = await mount(t, { config: { skillDir: fixture }, envDir: path.join(os.tmpdir(), 'not-a-real-dir') })
  assert.equal((await call('GET', '/refs')).json.refs.length, 1)
  const second = await mount(t, { config: { skillDir: path.join(os.tmpdir(), 'not-a-real-dir') }, envDir: fixture })
  const r = await second.call('GET', '/refs')
  assert.equal(r.code, 200)
  assert.equal(r.json.skillDir, null)
  assert.equal(r.json.refs.length, 0)
})

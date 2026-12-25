// local-study-workbench — Host half
// Optionally indexes references/ and examples/ in a user-configured local data directory.
// Serves /study-workbench/* routes: quick reference, questions, wrong answers, notes and the assistant.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'

export const name = 'study-workbench'
export const inject = ['webServer', 'connection']

const SESSION_ID = 'dsh-study-workbench-' + randomUUID()
const API_ROOT = '/study-workbench'

// Optional DSH row config. Resolution order: plugin setting > environment variable > unset.
// There is deliberately no built-in third-party directory or default skill name.
function configuredDir(source) {
  const value = typeof source === 'string' ? source.trim() : ''
  if (!value) return null
  try { return fs.statSync(value).isDirectory() ? path.resolve(value) : null } catch { return null }
}
function resolveDataDir(config) {
  const fromSetting = config && typeof config.skillDir === 'string' ? config.skillDir.trim() : ''
  const fromEnv = String(process.env.STUDY_WORKBENCH_SKILL_DIR || '').trim()
  if (fromSetting) return { dir: configuredDir(fromSetting), source: 'setting', configured: true }
  if (fromEnv) return { dir: configuredDir(fromEnv), source: 'env', configured: true }
  return { dir: null, source: 'none', configured: false }
}

const DEFAULT_DATA_DIR = path.join(os.homedir(), '.dsh', 'study-workbench')
// Store all user-generated study data locally. A caller may open an isolated directory for tests.
const getStateDir = () => (process.env.STUDY_WORKBENCH_DATA_DIR || DEFAULT_DATA_DIR)
let STATE_DIR = getStateDir()
let STATE_FILE = path.join(STATE_DIR, 'state.json')
let USER_Q_DIR = path.join(STATE_DIR, 'questions')
let PAPER_DIR = path.join(STATE_DIR, 'papers') // 整卷做题：一卷一个 md，不进模块题库
let CHAT_IMG_DIR = path.join(STATE_DIR, 'chat-images')
let SKILL_DIR = null

function setDataDir(dir) {
  SKILL_DIR = dir
  STATE_DIR = getStateDir()
  STATE_FILE = path.join(STATE_DIR, 'state.json')
  USER_Q_DIR = path.join(STATE_DIR, 'questions')
  PAPER_DIR = path.join(STATE_DIR, 'papers')
  CHAT_IMG_DIR = path.join(STATE_DIR, 'chat-images')
  REF_CACHE = null
  Q_CACHE = null
  CARD_CACHE = null
}

// Reads a configured data directory. Missing directories simply mean "no data source".
function dataFiles(subdir, ext) {
  if (!SKILL_DIR) return []
  const dir = path.join(SKILL_DIR, subdir)
  try { return fs.readdirSync(dir).filter(f => f.endsWith(ext)) } catch { return [] }
}
const Q_TEMPLATE = [
  '# 真题导入模板（下划线开头的文件不会被收录）',
  '',
  '把要导入的真题放进这个文件夹（同目录其它 .md / .txt / .json 都会被自动收录到题库）：',
  '- 文件名按模块命名会自动归类：资料分析 / 数量关系 / 言语理解 / 判断推理 / 常识判断 / 申论',
  '- 用「## 标题」分题；每题建议写：材料、问题、选项、解析、答案',
  '- 也可用 .json：数组，每项 { "module": "...", "title": "...", "body": "...", "answer": "..." }',
  '',
  '## 2023 某省考 资料分析 示例格式',
  '材料：……',
  '问题：……',
  'A. …… B. …… C. …… D. ……',
  '解析：……',
  '答案：C',
  '',
].join('\n')
function ensureUserDir() {
  try { fs.mkdirSync(USER_Q_DIR, { recursive: true }) } catch { /* ignore */ }
  try { const tpl = path.join(USER_Q_DIR, '_模板.md'); if (!fs.existsSync(tpl)) fs.writeFileSync(tpl, Q_TEMPLATE, 'utf8') } catch { /* ignore */ }
}

// 文件前缀 -> 模块名（数组顺序即匹配优先级，长前缀在前）
const MODULE_BY_PREFIX = [
  ['zhenti-shili', '真题示例'],
  ['beikao-jihua', '策略与备考'],
  ['cuoti-muban', '策略与备考'],
  ['strategy', '策略与备考'],
  ['ziliao', '资料分析'],
  ['shuliang', '数量关系'],
  ['yanyu', '言语理解'],
  ['panduan', '判断推理'],
  ['changshi', '常识判断'],
  ['shizheng', '常识判断'],
  ['shenlun', '申论'],
]

function moduleOf(fileBase) {
  const base = String(fileBase).replace(/\.md$/i, '')
  for (const [p, m] of MODULE_BY_PREFIX) {
    if (base === p || base.startsWith(p + '-')) return m
  }
  return '其他'
}

let REF_CACHE = null
let Q_CACHE = null

function readRefs() {
  const dir = SKILL_DIR ? path.join(SKILL_DIR, 'references') : ''
  const files = dataFiles('references', '.md')
  return files.map(f => {
    const md = fs.readFileSync(path.join(dir, f), 'utf8')
    const title = (md.match(/^#\s+(.+)$/m)?.[1] || f.replace(/\.md$/i, '')).trim()
    return { id: f.replace(/\.md$/i, ''), module: moduleOf(f), title, md }
  }).sort((a, b) => a.id.localeCompare(b.id))
}

function readQuestions() {
  const dir = SKILL_DIR ? path.join(SKILL_DIR, 'examples') : ''
  const files = dataFiles('examples', '.md')
  const out = []
  for (const f of files) {
    const base = f.replace(/\.md$/i, '')
    const module = moduleOf(base)
    const md = fs.readFileSync(path.join(dir, f), 'utf8')
    // 练习标题既可能是顶层 `## 练习 N：`，也可能是 `### 练习 N：` 挂在 `## 一、xx` 分类下。
    // 用 `^(#{2,4})` 放开层级；并把最近的上级 `## 一、xx` 作为题型前缀写进 title。
    const re = /^(#{2,4})\s*练习\s*([0-9]+)\s*[：:]\s*(.+)$/gm
    const lineStarts = []
    { let idx = 0; for (const ln of md.split('\n')) { lineStarts.push(idx); idx += ln.length + 1 } }
    const lineOf = (off) => { let lo = 0, hi = lineStarts.length - 1, r = 0; while (lo <= hi) { const mid = (lo + hi) >> 1; if (lineStarts[mid] <= off) { r = mid; lo = mid + 1 } else hi = mid - 1 } return r }
    const groupAtLine = []
    { let g = ''; const lines = md.split('\n'); for (let i = 0; i < lines.length; i += 1) { const hm = lines[i].match(/^##\s+(.+)$/); if (hm && !/^\s*练习\s*[0-9]+\s*[：:]/.test(hm[1])) { const t = hm[1].trim(); g = /^[一二三四五六七八九十]+、/.test(t) ? t.replace(/^[一二三四五六七八九十]+、/, '') : '' } groupAtLine[i] = g } }
    const marks = []
    let m
    while ((m = re.exec(md))) {
      const lineNo = lineOf(m.index)
      marks.push({ num: m[2], title: m[3].trim(), group: groupAtLine[lineNo] || '', headerEnd: re.lastIndex })
    }
    for (let i = 0; i < marks.length; i += 1) {
      const start = marks[i].headerEnd
      const end = i + 1 < marks.length ? md.lastIndexOf('\n', marks[i + 1].headerEnd - marks[i + 1].title.length) : md.length
      const body = md.slice(start, end > start ? end : md.length).trim()
      // 去重题号：同一文件里序号可能因分章节重复，id 用「文件 + 组名 + 序号」保证唯一
      const fullTitle = marks[i].group ? `${marks[i].group} · ${marks[i].title}` : marks[i].title
      out.push({ id: `${base}-${marks[i].group ? marks[i].group + '-' : ''}${marks[i].num}`, module, num: marks[i].num, title: fullTitle, body, bank: 'skill' })
    }
  }
  return out
}

function getRefs(force) { if (force || !REF_CACHE) REF_CACHE = readRefs(); return REF_CACHE }
function getQuestions(force) { if (force || !Q_CACHE) Q_CACHE = readQuestions(); return Q_CACHE }

// ---- 卡片：从公式/速查文件里抽出「概念卡 / 公式卡」 ----
let CARD_CACHE = null
const CARD_FILES = ['shuliang-gongshi', 'panduan-guilv', 'yanyu-ciyu', 'shenlun-biaoda', 'shizheng-redian']
function readCards() {
  const out = []
  const seen = new Set()
  if (!SKILL_DIR) return out
  for (const id of CARD_FILES) {
    const p = path.join(SKILL_DIR, 'references', id + '.md')
    if (!fs.existsSync(p)) continue
    const module = moduleOf(id)
    const md = fs.readFileSync(p, 'utf8')
    let m
    const bul = /^\s*[-*+]\s+(.+)$/gm
    while ((m = bul.exec(md))) {
      const t = m[1].trim()
      const mm = t.match(/^\*\*([^*]{1,28})\*\*\s*[：:]\s*(.+)$/) || t.match(/^([^：:]{1,22})[：:]\s*(.+)$/)
      if (mm) {
        const front = mm[1].replace(/\*\*/g, '').trim()
        const back = mm[2].replace(/\*\*/g, '').trim()
        if (front.length >= 2 && back.length >= 3 && front.length <= 28) {
          const k = front + '||' + back
          if (!seen.has(k)) { seen.add(k); out.push({ id: id + '-' + out.length, module, front, back }) }
        }
      }
    }
    const lines = md.split(/\r?\n/)
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i]
      if (!/^\s*\|.*\|\s*$/.test(ln) || /^\s*\|[\s:|-]+\|\s*$/.test(ln)) continue
      const cells = ln.trim().replace(/^\||\|$/g, '').split('|').map(c => c.replace(/\*\*/g, '').trim())
      if (cells.length >= 2 && cells[0] && cells[0].length <= 20 && cells.slice(1).join(' ').length >= 3 && !/^(项目|题型|方法|序号|名称|模块|类别)$/.test(cells[0])) {
        const k = cells[0] + '||' + cells.slice(1).join(' · ')
        if (!seen.has(k)) { seen.add(k); out.push({ id: id + '-t' + i, module, front: cells[0], back: cells.slice(1).join(' · ') }) }
      }
    }
  }
  return out
}
function getCards(force) { if (force || !CARD_CACHE) CARD_CACHE = readCards(); return CARD_CACHE }

// ---- 导入题目：把粘贴的文本切成题 ----
function parseImported(module, raw) {
  let text = String(raw || '').replace(/\r\n/g, '\n').trim()
  if (!text) return []
  // 去掉文件头：一级标题 `# xxx` 与紧随的引用说明 blockquote，避免被当成第一道题
  text = text.replace(/^#\s+.*$/m, '').replace(/^(\s*>[^\n]*\n?)+/m, '').trim()
  const parts = text.split(/^#{2,3}\s+/m).map(s => s.trim()).filter(Boolean)
  const chunks = parts.length ? parts : [text]
  const base = 'custom-' + Date.now()
  return chunks.map((chunk, i) => {
    const lines = chunk.split('\n')
    let title = (lines[0] || '导入题目').trim()
    let body = lines.slice(1).join('\n').trim()
    if (!body && lines.length === 1) { title = (title.split('\n')[0] || '导入题目').slice(0, 30); body = chunk }
    return { id: base + '-' + i, module: module || '其他', num: String(i + 1), title: title.slice(0, 60), body, custom: true }
  })
}

function defaultState() { return { wrong: [], log: [], settings: {}, customQuestions: [], chat: [], chats: [], notes: [], exams: [], customCards: [] } }
function loadState() {
  try { return { ...defaultState(), ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) } }
  catch { return defaultState() }
}
function saveState(s) {
  fs.mkdirSync(STATE_DIR, { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8')
}

function safeRead(p) { try { return fs.readFileSync(p, 'utf8') } catch { return '' } }

// ---- 考情数据：内置常见考试的科目/分值/题型/加试，作为「考情」与「AI 排计划」的底表 ----
// 数据来源：新疆维吾尔自治区 2025/2026 年度公务员招录公告与公共科目笔试大纲（人社厅/公务员局）、
// 国考及多省联考公开题型分值。数值按通用口径，具体以当年报考岗位公告为准。
// 单模块模考：按模块参考用时 + 题量，专项练速度。
const MODULE_SPEC = {
  '常识判断': { name: '常识判断 · 模块模考', minutes: 8, count: 20 },
  '资料分析': { name: '资料分析 · 模块模考', minutes: 25, count: 20 },
  '判断推理': { name: '判断推理 · 模块模考', minutes: 35, count: 40 },
  '言语理解': { name: '言语理解 · 模块模考', minutes: 35, count: 40 },
  '数量关系': { name: '数量关系 · 模块模考', minutes: 12, count: 15 },
}

// 全真模考套卷配置：直接映射到题库 5 个模块，题量贴近对应考试官方分布。
const MOCK_SPEC = {
  xinjiang: { name: '新疆区考 · 行测全真模考', minutes: 120, parts: [
    { module: '常识判断', count: 25 }, { module: '言语理解', count: 25 }, { module: '数量关系', count: 15 }, { module: '判断推理', count: 35 }, { module: '资料分析', count: 15 },
  ] },
  guokao: { name: '国考 · 行测全真模考', minutes: 120, parts: [
    { module: '常识判断', count: 20 }, { module: '言语理解', count: 40 }, { module: '数量关系', count: 15 }, { module: '判断推理', count: 40 }, { module: '资料分析', count: 20 },
  ] },
  shengkao: { name: '省考 · 行测全真模考', minutes: 120, parts: [
    { module: '常识判断', count: 20 }, { module: '言语理解', count: 35 }, { module: '数量关系', count: 15 }, { module: '判断推理', count: 35 }, { module: '资料分析', count: 20 },
  ] },
}

const EXAM_INFO = {
  xinjiang: {
    name: '新疆维吾尔自治区公务员考试（区考／联考）',
    note: '参加多省联考。行测客观题 120 分钟；申论主观题 150 分钟。按职位分类分级命题（A/B/C 类）。',
    subjects: [
      { subject: '行政职业能力测验', time: 120, full: 100, type: '客观题', modules: [
        { name: '政治理论', qty: 15, note: '2025 年新增，党的创新理论、铸牢中华民族共同体意识、新疆本地政策' },
        { name: '常识判断', qty: 10, note: '法律/经济/人文/科技/地理，侧重国情区情' },
        { name: '言语理解与表达', qty: 25, note: '选词填空、段落阅读、语句表达、语句排序' },
        { name: '数量关系', qty: 15, note: '数学运算为主，选做题型优先' },
        { name: '判断推理', qty: 35, note: '图形推理、定义判断、类比推理、逻辑判断（题量最大）' },
        { name: '资料分析', qty: 15, note: '文字材料、图表数据的综合理解与分析' },
      ] },
      { subject: '申论', time: 150, full: 100, type: '主观题', modules: [
        { name: '归纳概括', qty: null, note: '单一题核心，材料围绕新疆实际' },
        { name: '综合分析', qty: null, note: '分析型题目' },
        { name: '提出对策', qty: null, note: '对策类' },
        { name: '贯彻执行', qty: null, note: '公文写作' },
        { name: '文章写作', qty: null, note: '大作文，留足 60 分钟' },
      ] },
    ],
    extra: [
      { name: '公安专业科目', for: '公安系统人民警察（含特警）、法检司法警察职位', time: 120, note: '客观题：职业素养/基础知识/基本能力，计入总成绩' },
      { name: '国家通用语言文字基础知识', for: '使用维吾尔语言文字答题的考生', time: 60, note: '不计入笔试总成绩，但须达合格线，否则不得进入下一环节' },
    ],
  },
  guokao: {
    name: '国家公务员考试（国考）',
    note: '副省级 135 题／地市级 130 题，120 分钟；申论按副省/地市/执法分卷。',
    subjects: [
      { subject: '行政职业能力测验', time: 120, full: 100, type: '客观题', modules: [
        { name: '政治理论', qty: 20, note: '近年新增模块' },
        { name: '常识判断', qty: 15, note: '国考口径' },
        { name: '言语理解与表达', qty: 40, note: '' },
        { name: '数量关系', qty: 15, note: '' },
        { name: '判断推理', qty: 40, note: '' },
        { name: '资料分析', qty: 20, note: '' },
      ] },
      { subject: '申论', time: 180, full: 100, type: '主观题', modules: [
        { name: '归纳概括', qty: null, note: '' }, { name: '综合分析', qty: null, note: '' },
        { name: '提出对策', qty: null, note: '' }, { name: '贯彻执行', qty: null, note: '' }, { name: '文章写作', qty: null, note: '' },
      ] },
    ],
    extra: [],
  },
  shengkao: {
    name: '省考（通用口径）',
    note: '多省 100–135 题、120 分钟；各模块题量略有差异，以本省公告为准。',
    subjects: [
      { subject: '行政职业能力测验', time: 120, full: 100, type: '客观题', modules: [
        { name: '常识判断', qty: 20, note: '' }, { name: '言语理解与表达', qty: 35, note: '' },
        { name: '数量关系', qty: 15, note: '' }, { name: '判断推理', qty: 35, note: '' }, { name: '资料分析', qty: 20, note: '' },
      ] },
      { subject: '申论', time: 150, full: 100, type: '主观题', modules: [
        { name: '归纳概括', qty: null, note: '' }, { name: '综合分析', qty: null, note: '' },
        { name: '提出对策', qty: null, note: '' }, { name: '贯彻执行', qty: null, note: '' }, { name: '文章写作', qty: null, note: '' },
      ] },
    ],
    extra: [],
  },
}

// 从正文里切词做粗匹配：中文按 2-gram，英文/数字按词
function keywords(text) {
  const s = String(text || '').toLowerCase()
  const set = new Set()
  for (const w of s.match(/[a-z0-9]+/g) || []) if (w.length >= 2) set.add(w)
  const cjk = s.replace(/[^\u4e00-\u9fa5]/g, ' ')
  for (const run of cjk.split(/\s+/)) for (let i = 0; i + 2 <= run.length; i += 1) set.add(run.slice(i, i + 2))
  return set
}

// 选参考资料：同模块全部候选，按与「当前题目」的关键词重叠打分排序，命中多的优先，
// 再把总字数控制在预算内（预算由调用方按模型上下文给，默认约 6000 字）。
function pickRefs(context, budget) {
  const refs = getRefs()
  const mod = context && context.module
  const qkw = keywords(context && context.question)
  let pool = mod ? refs.filter(r => r.module === mod) : []
  // 当前题目不在任何模块 ref 时，全库按关键词找最相关的两篇
  if (!pool.length && qkw.size) {
    pool = refs.map(r => ({ r, s: overlap(keywords(r.title + '\n' + r.md.slice(0, 2000)), qkw) }))
      .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 2).map(x => x.r)
  }
  if (!pool.length) return []
  const scored = pool.map(r => ({ r, s: qkw.size ? overlap(keywords(r.title + '\n' + r.md), qkw) : 0 }))
    .sort((a, b) => b.s - a.s)
  const out = []
  let left = budget
  for (const { r } of scored) {
    if (left <= 0) break
    const take = Math.min(r.md.length, Math.max(1200, Math.min(left, 4200)))
    out.push({ title: r.title, md: r.md.slice(0, take) })
    left -= take
  }
  return out
}
function overlap(setA, setB) { let n = 0; for (const k of setB) if (setA.has(k)) n += 1; return n }

// 把考生档案（报考信息/目标/摸底）、近期数据、笔记、错题统计压成一段「学习画像」喂给 AI，
// 让规划、答疑、复盘各环节都能基于用户真实情况作答，而不是每次重新问一遍。
function buildProfileBrief() {
  let s
  try { s = loadState() } catch { return [] }
  const st = s.settings || {}
  const lines = []
  const exam = EXAM_INFO[st.examId] || EXAM_INFO.xinjiang
  const pr = st.examProfile || {}
  lines.push('', '【考生画像】')
  lines.push(`- 目标考试：${pr.examName || exam.name}`)
  if (pr.post) lines.push(`- 报考岗位/类别：${pr.post}`)
  if (pr.extra) lines.push(`- 加试科目：${pr.extra}`)
  if (pr.examDate || st.examDate) {
    const d = pr.examDate || st.examDate
    const left = Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 86400000)
    lines.push(`- 考试日期：${d}（距今 ${left >= 0 ? left : 0} 天）`)
  }
  if (pr.dailyHours) lines.push(`- 每天可投入：约 ${pr.dailyHours} 小时`)
  if (pr.targetScore) lines.push(`- 行测目标分：${pr.targetScore}`)
  if (pr.baseline && typeof pr.baseline === 'object') {
    const b = Object.entries(pr.baseline).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k} ${v}%`).join('、')
    if (b) lines.push(`- 摸底正确率：${b}`)
  }
  // 近期答题与错题统计
  const log = s.log || []
  const attempts = log.filter(e => e.result === 'right' || e.result === 'wrong')
  if (attempts.length) {
    const byMod = {}
    for (const e of attempts) { byMod[e.module] = byMod[e.module] || [0, 0]; byMod[e.module][1] += 1; if (e.result === 'right') byMod[e.module][0] += 1 }
    const seg = Object.entries(byMod).map(([m, [r, t]]) => `${m} ${Math.round(r / t * 100)}%(${t}题)`).join('、')
    lines.push(`- 近期各模块正确率：${seg}`)
  }
  const wrong = s.wrong || []
  if (wrong.length) {
    const causes = {}
    for (const w of wrong) { const c = w.cause || '未归因'; causes[c] = (causes[c] || 0) + 1 }
    lines.push(`- 错题 ${wrong.length} 道，错因分布：${Object.entries(causes).map(([c, n]) => `${c} ${n}`).join('、')}`)
  }
  const exams = s.exams || []
  if (exams.length) {
    const last = exams[0]
    lines.push(`- 最近套题：${last.title}${last.total != null ? '，总分 ' + last.total : ''}${last.minutes ? '，用时 ' + last.minutes + ' 分' : ''}`)
  }
  const notes = s.notes || []
  if (notes.length) lines.push(`- 笔记 ${notes.length} 条（方法/时政/日志）`)
  return lines
}

// 通用学习规范：命中模块时，把通用答题/复盘要求注入助手上下文。
// 这里没有第三方课程内容，也不假定某一套方法论。用户资料会在参考资料段另行注入。
const MODULE_PLAYBOOK = {
  '资料分析': [
    '先定义材料中的指标、时期与单位，再选公式；写清每个公式中符号的含义。',
    '展示计算过程并做合理的估算校验；指出哪一步取整，避免只报一个答案。',
    '按「题型识别 → 公式 → 估算过程 → 选答案 → 易错点」组织。',
    '易错点优先提示：增长率有正负，比较题先对齐时期和口径。',
  ],
  '数量关系': [
    '先识别题型，列出已知量和所求量，再选择列式或赋值方法。',
    '必须写出赋值/列式过程和验算，不能只给答案；同时提示该题的时间成本和取舍。',
  ],
  '判断推理': [
    '图形推理：按「位置→样式→数量→属性→特殊」优先级套规律，讲清为什么排除其他规律。',
    '定义判断：用「要素法」拆定义的主体/对象/条件/方式/结果，逐项比对。',
    '类比推理：先判大类（语义/逻辑/语法）再判小类。',
    '逻辑判断：翻译推理先翻译成符号再推（充分→必要），加强/削弱指出论据与结论的关系。',
  ],
  '言语理解': [
    '逻辑填空：先看语境（转折/并列/解释/递进）再辨析词义，说明每个选项为什么错。',
    '片段阅读：找关联词和中心句定主旨，区分「主旨题」与「细节题」的解法。',
    '语句排序：先定首句、再抓捆绑、最后验证。',
  ],
  '常识判断': ['给出答案及其依据；不确定时明确说明，不编造事实。说明其他选项为什么错，标注考点归属。'],
  '申论': [
    '按题型分别教写法：',
    '· 单一题（归纳概括）：先审题定作答对象与范围 → 回材料找要点（勾画关键词）→ 合并同类项分类 → 分条书写（总括句+要点）。',
    '· 综合分析：解释含义 → 分析原因/影响 → 得出结论或对策。',
    '· 提出对策：问题反推对策，主体+方式+内容，可操作性优先。',
    '· 公文/贯彻执行：标题+称谓+正文（发文事由-主体-结语）+落款，注意文种格式。',
    '· 大作文：给立意（总论点）+ 分论点框架 + 每段论证思路 + 可用素材方向，不写整篇范文。',
    '教用户"怎么写"时给出可套用的句式与结构，指出材料要点怎么提取。',
  ],
}

function buildSystem(context, budget) {
  const lines = [
    '你是「公考学习工作台」的解题与备考助手，是嵌在工作台里的 AI 学习中枢。',
    '只使用用户提供的资料、对话内容和可验证的公开知识；不要假定用户属于某个课程体系。',
    '如果配置了用户资料，优先引用其中的方法；没有命中参考资料或无法确认答案时，明确说明。',
    '能力与要求：',
    '1) 讲题按「题型识别 → 解题思路 → 速算/推理过程 → 答案 → 易错点」组织；',
    '2) 资料分析、数量关系的题必须展示速算过程，不能只给答案；',
    '3) 申论类问题要教「怎么写」：给结构框架、可套用句式、要点提取方法，而不是只点评；',
    '4) 用户让你排计划时，严格结合【考生画像】里的考试、剩余天数、每天可投入、摸底短板、错题错因来排，给出「分阶段 → 本周 → 每日」的可执行计划，并指出先补哪个模块及理由；',
    '5) 用户问考试安排时，说明信息有时效性，提醒以官方最新公告为准；',
    '6) 使用中文，简洁专业，能落到"下一步做什么"。',
  ]
  const brief = buildProfileBrief()
  if (brief.length) lines.push(...brief)
  const mod = context && context.module
  if (mod) {
    lines.push('', `【当前模块】${mod}`)
    const pb = MODULE_PLAYBOOK[mod]
    if (pb) lines.push('【本模块答题规范（必须遵守）】', ...pb.map(x => '- ' + x))
  }
  // 参考文档：命中模块时确保该模块的核心方法论一定被带上
  const refs = pickRefs(context, budget || 6000)
  for (const r of refs) lines.push('', `【参考资料：${r.title}】`, r.md)
  if (!refs.length && mod) {
    // 兜底：模块参考没命中，直接找该模块下最相关的一篇
    const cand = getRefs().filter(r => r.module === mod)
    if (cand.length) lines.push('', `【参考资料：${cand[0].title}】`, cand[0].md.slice(0, 4000))
  }
  if (context && context.planRequest) {
    lines.push('', '【当前请求：制定备考计划】用户点了"让 AI 排计划"，请直接输出可执行的阶段/本周/每日计划，不要反问已知道的画像信息。')
  }
  if (context && context.question) {
    lines.push('', '【用户当前题目】', String(context.question).slice(0, 3000))
  }
  if (context && context.wantMarks) {
    lines.push('', '【额外要求：题干重点标注】在你讲解正文的最后，单独用一个 ```json 代码块输出题干重点标注，格式严格为：',
      '{"marks":[{"text":"题干中逐字摘录的原文片段","note":"为什么标这里"}]}',
      '要求：text 必须是【用户当前题目】里出现的原文片段（逐字，不得改写、不得加省略号、不得含标点改动），用于在题面高亮；标出解题关键句、转折/结论、易错点等，3~8 条；正文照常完整讲解，标注放在最后。')
  }
  if (context && context.logicFill) {
    lines.push('', '【题型提示：逻辑填空】本题是逻辑填空题，题干里的横线在扫描时可能丢失（显示为断句/空白）。请：先给正确答案；再把题干按原文还原并用 ____ 标出每个空格；然后逐空讲解（第一空/第二空…分别填什么词、为什么，结合词义与语境），并说明其余选项为何不合适；最后给易错提示。')
  }
  return lines.join('\n')
}

// 用 harness 的默认模型（DSH 设置里选的那个，与主对话一致）；没有默认时退回第一个可用 provider 的模型。
// 列出所有可用 provider/model，供用户自选
async function listAllModels(ctx) {
  const llm = ctx.get('llm');  if (!llm) return { models: [], diag: ['no llm service'] }
  const out = []; const diag = []
  const callProv = async (name) => {
    try { const fn = llm[name]; if (typeof fn !== 'function') { diag.push(name + ': not a function'); return [] }
      const r = await fn.call(llm); return r || []
    } catch (e) { diag.push(name + ' error: ' + (e && e.message)); return [] }
  }
  const seenPid = new Set()
  const providers = [...(await callProv('listProviders')), ...(await callProv('listConfigurableProviders'))]
  diag.push('providers: ' + providers.length)
  for (const p of providers) {
    const pid = typeof p === 'string' ? p : (p && (p.id || p.provider || p.name))
    if (!pid || seenPid.has(pid)) continue
    seenPid.add(pid)
    try {
      const models = await llm.listModels(pid)
      diag.push('provider ' + pid + ': ' + (models ? models.length : 0) + ' models')
      for (const mm of (models || [])) {
        const mid = typeof mm === 'string' ? mm : (mm && (mm.id || mm.model))
        if (!mid) continue
        const name = (mm && (mm.name || mm.label)) || mid
        out.push({ provider: pid, model: mid, label: pid + ' / ' + name })
      }
    } catch (e) { diag.push('provider ' + pid + ' listModels error: ' + (e && e.message)) }
  }
  return { models: out, diag }
}

async function resolveModel(ctx, prefer) {
  const llm = ctx.get('llm')
  if (!llm) return null
  // 1) 用户显式选的（本次 body 传入 或 保存的偏好）
  let pref = prefer || null
  if (!pref) { try { pref = (loadState().settings || {}).chatModel } catch { pref = null } }
  if (pref && pref.provider && pref.model) return { provider: pref.provider, model: pref.model, source: 'pref' }
  // 2) DSH 默认模型
  let sel = null
  try { sel = ctx.get('agentDefaultModel')?.currentSelection?.() } catch { sel = null }
  if (sel && sel.provider && sel.model) return { provider: sel.provider, model: sel.model, source: 'default' }
  // 兜底：列 provider 及其模型，取第一个
  try {
    let providers = null
    if (typeof llm.listProviders === 'function') providers = await llm.listProviders()
    else if (typeof llm.listConfigurableProviders === 'function') providers = await llm.listConfigurableProviders()
    for (const p of (providers || [])) {
      const pid = typeof p === 'string' ? p : (p && (p.id || p.provider || p.name))
      if (!pid) continue
      try {
        const models = await llm.listModels(pid)
        if (models && models.length) {
          const mid = typeof models[0] === 'string' ? models[0] : (models[0].id || models[0].model)
          if (mid) return { provider: pid, model: mid, source: 'fallback' }
        }
      } catch { /* 该 provider 无可列模型，跳过 */ }
    }
  } catch { /* ignore */ }
  return null
}

// ---- 把题干里的题图真正交给模型（DSH 附件库 → image 内容块）----
// 消息文本里形如 ![](/study-workbench/img/xxx.png) 的题图：读盘 → attachments.saveImages → { type:'image', attachment }
// 模型不支持图片时 DSH 会自己降级成文本占位；附件服务缺失或超限时保持纯文本，不影响正常问答。
const IMG_LINK_RE = /!\[[^\]]*\]\(\/study-workbench\/img\/([^)\s]+)\)/g
async function attachImages (ctx, messages) {
  const attachments = ctx.get && ctx.get('attachments')
  if (!attachments || typeof attachments.saveImages !== 'function') return 0
  const last = [...messages].reverse().find(m => m.role === 'user')
  if (!last) return 0
  const textBlock = last.content.find(b => b.type === 'text')
  if (!textBlock) return 0
  const names = []
  for (const m of String(textBlock.text || '').matchAll(IMG_LINK_RE)) {
    let n = m[1]
    try { n = decodeURIComponent(n) } catch { /* 原样 */ }
    if (/[\\/]|\.\./.test(n) || names.includes(n)) continue
    names.push(n)
  }
  if (!names.length) return 0
  const inputs = []
  for (const n of names.slice(0, 6)) {
    const mime = /\.png$/i.test(n) ? 'image/png' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.webp$/i.test(n) ? 'image/webp' : /\.gif$/i.test(n) ? 'image/gif' : null
    if (!mime) continue
    try {
      const buf = fs.readFileSync(path.join(USER_Q_DIR, 'assets', n))
      if (!buf.length || buf.length > 4 * 1024 * 1024) continue
      inputs.push({ data: new Uint8Array(buf), mediaType: mime, name: n })
    } catch { /* 缺图跳过 */ }
  }
  if (!inputs.length) return 0
  let refs = null
  try { refs = await attachments.saveImages(inputs) } catch { return 0 }
  if (!Array.isArray(refs) || !refs.length) return 0
  last.content.push(...refs.map(r => ({ type: 'image', attachment: r })))
  textBlock.text = String(textBlock.text).replace(IMG_LINK_RE, '[图片见附件]').replace(/\n{3,}/g, '\n\n')
  return refs.length
}

// ---- 用户在助手输入框里自主上传的图片（dataURL：data:image/png;base64,....）----
// 同样走 DSH 附件库 → { type:'image', attachment }，让模型能看图。
// chat-images is created inside the selected state directory; see setDataDir.
async function attachChatImages (ctx, msg) {
  const attachments = ctx.get && ctx.get('attachments')
  if (!attachments || typeof attachments.saveImages !== 'function') return 0
  const list = Array.isArray(msg.images) ? msg.images.filter(x => typeof x === 'string' && /^data:image\//.test(x)) : []
  if (!list.length) return 0
  const inputs = []
  for (const du of list.slice(0, 6)) {
    const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(du)
    if (!m) continue
    try {
      const buf = Buffer.from(m[2], 'base64')
      if (!buf.length || buf.length > 4 * 1024 * 1024) continue
      inputs.push({ data: new Uint8Array(buf), mediaType: m[1], name: 'user-image-' + Date.now() + '.' + (m[1] === 'image/png' ? 'png' : m[1] === 'image/jpeg' ? 'jpg' : m[1].split('/')[1]) })
    } catch { /* 跳过 */ }
  }
  if (!inputs.length) return 0
  let refs = null
  try { refs = await attachments.saveImages(inputs) } catch { return 0 }
  if (!Array.isArray(refs) || !refs.length) return 0
  msg.content.push(...refs.map(r => ({ type: 'image', attachment: r })))
  // 用户自己上传的图 = 这轮要问的题。明确告诉模型以图为准（不要顺着历史里的旧题答）
  const tb = msg.content.find(b => b.type === 'text')
  if (tb) tb.text = String(tb.text || '') + '\n（用户上传了一张图片作为本轮问题：请以图片里的题目为准来讲解；此前对话里的旧题仅作上下文。）'
  return refs.length
}

async function callChat(ctx, body) {
  const llm = ctx.get('llm')
  const sel = await resolveModel(ctx, body && body.model)
  if (!llm || !sel) {
    throw new Error('当前没有可用模型，请先在 DSH 设置 → 模型 里接入并选择一个模型')
  }
  const call = await llm.prepareCall(
    { provider: sel.provider, model: sel.model, maxTokens: 3000 },
    undefined,
    controls => controls
  )
  const srcMsgs = Array.isArray(body.messages) ? body.messages : []
  const messages = srcMsgs.slice(-16).map(msg => ({
    role: msg.role === 'assistant' ? 'assistant' : 'user',
    content: [{ type: 'text', text: String(msg.content ?? '') }],
    source: { kind: 'study-workbench' },
  }))
  // 用户自上传的图片（最后一条 user 消息的 images 数组，dataURL）
  let attachedChat = 0
  try {
    const slicedFrom = srcMsgs.length - messages.length
    let lastIdx = -1
    for (let i = srcMsgs.length - 1; i >= 0; i--) { if (srcMsgs[i].role === 'user') { lastIdx = i; break } }
    const srcLast = lastIdx >= 0 ? srcMsgs[lastIdx] : null
    if (srcLast && Array.isArray(srcLast.images) && srcLast.images.length) {
      // 把 dataURL 挂到对应的已映射消息上再走统一 attachChatImages
      const target = messages[lastIdx - slicedFrom]
      target.images = srcLast.images
      attachedChat = await attachChatImages(ctx, target)
    }
  } catch { /* 图片失败按纯文本 */ }
  let attached = 0
  try { attached = await attachImages(ctx, messages) } catch { /* 纯文本兜底 */ }
  const system = buildSystem(body.context, 6000)
  let text = ''
  for await (const chunk of call.stream({ ...call.config, system, messages, sessionId: SESSION_ID })) {
    if (chunk.type === 'text-delta') text += chunk.text
    else if (chunk.type === 'finish' && ['error', 'aborted'].includes(chunk.reason?.kind)) {
      throw new Error(chunk.reason?.failure?.message || '模型调用失败')
    }
  }
  return { text, images: attached + attachedChat }
}

function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(obj))
}
function readBody(req) {
  return new Promise(resolve => {
    let data = ''
    req.on('data', c => { data += c; if (data.length > 30_000_000) req.destroy() })
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}) } catch { resolve({}) } })
    req.on('error', () => resolve({}))
  })
}

function detectModuleFromName(name) {
  const s = String(name)
  if (/资料/.test(s)) return '资料分析'
  if (/数量/.test(s)) return '数量关系'
  if (/言语/.test(s)) return '言语理解'
  // 「常识判断」也含「判断」二字——必须先判常识，否则会被归到判断推理
  if (/常识|时政/.test(s)) return '常识判断'
  if (/判断/.test(s)) return '判断推理'
  if (/申论/.test(s)) return '申论'
  return moduleOf(s)
}
// 题干 OCR 丢失（**题干** 后面直接是 A. 选项）：这种题没法做，直接从题库里滤掉。
function isEmptyStemBody(body) {
  const m = String(body || '').replace(/^\s*(?:\*\*题干\*\*|题干)\s*[：:]\s*/, '')
  const k = m.search(/(?:^|\n|\s)[ABCDabcd]\s*[.．、]\s*/)
  const head = (k >= 0 ? m.slice(0, k) : m).trim()
  return !head
}
function readUserQuestions() {
  if (!fs.existsSync(USER_Q_DIR)) return []
  const files = fs.readdirSync(USER_Q_DIR).filter(f => /\.(md|txt|json)$/i.test(f) && !f.startsWith('_'))
  const out = []
  for (const f of files) {
    let raw = ''
    try { raw = fs.readFileSync(path.join(USER_Q_DIR, f), 'utf8') } catch { continue }
    // 题库归属：gwy- 前缀 = 真题库（gwy-zhenti 转换），其余 = 自定义导入
    const bank = /^gwy-/i.test(f) ? 'zhenti' : 'custom'
    if (/\.json$/i.test(f)) {
      try {
        const j = JSON.parse(raw); const arr = Array.isArray(j) ? j : (j.questions || [])
        arr.forEach((q, i) => { if (isEmptyStemBody(q.body)) return; out.push({ id: 'u-' + f + '-' + i, module: q.module || '其他', title: q.title || ('题' + (i + 1)), body: q.body || '', answer: q.answer || '', custom: true, bank }) })
      } catch { /* skip bad json */ }
      continue
    }
    const module = detectModuleFromName(f)
    const parsed = parseImported(module, raw)
    parsed.forEach((q, i) => { if (isEmptyStemBody(q.body)) return; out.push({ ...q, id: 'u-' + f.replace(/\.[^.]+$/, '') + '-' + i, custom: true, bank }) })
  }
  return out
}

// ---- 整卷做题：卷清单 + 单卷题目 ----
function readPaperIndex() {
  try {
    const fp = path.join(PAPER_DIR, 'index.json')
    if (fs.existsSync(fp)) { const j = JSON.parse(fs.readFileSync(fp, 'utf8')); if (Array.isArray(j) && j.length) return j }
  } catch { /* ignore */ }
  if (!fs.existsSync(PAPER_DIR)) return []
  return fs.readdirSync(PAPER_DIR).filter(f => /\.md$/i.test(f) && !f.startsWith('_')).map(f => {
    const id = f.replace(/\.md$/i, '')
    const m = id.match(/^(.+?)-(.+?)-(行测|申论)-(.+)$/)
    return { id, file: f, title: id, subject: m ? m[3] : '', region: m ? m[2] : '', year: m ? (parseInt(m[1], 10) || 0) : 0, paperType: m ? m[4] : '', questions: 0 }
  })
}
function loadPaper(id) {
  const safe = String(id || '').replace(/[\\/]|\.\./g, '')
  if (!safe) return null
  const fp = path.join(PAPER_DIR, safe + '.md')
  if (!fs.existsSync(fp)) return null
  const raw = fs.readFileSync(fp, 'utf8')
  const meta = readPaperIndex().find(p => p.id === safe) || { id: safe, title: safe, subject: '' }
  const module = meta.subject === '申论' ? '申论' : '行测'
  const parsed = parseImported(module, raw)
  return {
    ...meta,
    questions: parsed.map((q, i) => ({ id: 'paper-' + safe + '-' + i, module, title: q.title, body: q.body, answer: '' })),
  }
}

async function route(ctx, req, res, dataDir) {
  const url = new URL(req.url, 'http://localhost')
  const sub = url.pathname.replace(/^\/study-workbench/, '') || '/'
  const method = req.method || 'GET'

  if (method === 'GET' && sub === '/refs') {
    return json(res, 200, { skillDir: dataDir || null, refs: getRefs(), source: dataDir ? 'configured' : 'unconfigured' })
  }
  if (method === 'GET' && sub.startsWith('/img/')) {
    // 题图静态资源：从 questions/assets/ 读，防目录穿越
    const name = decodeURIComponent(sub.slice('/img/'.length))
    if (/[\\/]|\.\./.test(name)) { json(res, 400, { error: 'bad path' }); return }
    const fp = path.join(USER_Q_DIR, 'assets', name)
    try {
      const data = fs.readFileSync(fp)
      const ext = path.extname(fp).toLowerCase()
      const mime = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'application/octet-stream'
      res.writeHead(200, { 'content-type': mime, 'cache-control': 'max-age=86400' })
      res.end(data)
    } catch { json(res, 404, { error: 'img not found' }) }
    return
  }
  if (method === 'GET' && sub === '/papers') {
    return json(res, 200, { papers: readPaperIndex() })
  }
  if (method === 'GET' && sub === '/paper') {
    const p = loadPaper(url.searchParams.get('id') || '')
    if (!p) return json(res, 404, { error: '卷不存在或未导入' })
    return json(res, 200, p)
  }
  if (method === 'GET' && sub === '/questions') {
    const custom = (loadState().customQuestions || []).map(q => ({ ...q, bank: q.bank || 'custom' }))
    return json(res, 200, { questions: [...getQuestions(), ...readUserQuestions(), ...custom] })
  }
  if (method === 'POST' && sub === '/mock/paper') {
    const body = await readBody(req)
    let spec
    if (body.module) {
      // 单模块模考
      const ms = MODULE_SPEC[body.module]
      if (!ms) return json(res, 400, { ok: false, error: '未知模块：' + body.module })
      spec = { name: ms.name, minutes: ms.minutes, parts: [{ module: body.module, count: body.count || ms.count }] }
    } else {
      const examId = body.examId || 'guokao'
      spec = MOCK_SPEC[examId] || MOCK_SPEC.guokao
    }
    const st = loadState()
    const bank = body.bank && body.bank !== 'all' ? String(body.bank) : null
    const all = [...getQuestions(), ...readUserQuestions(), ...(st.customQuestions || []).map(q => ({ ...q, bank: q.bank || 'custom' }))]
      .filter(q => !bank || (q.bank || 'custom') === bank)
    // 规则：做对过的题不再出；做错的题、没做过的题都可以出（错题会被重新抽到）
    const rightIds = new Set((st.log || []).filter(e => e.result === 'right' && e.id).map(e => e.id))
    const rnd = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
    const paper = []
    let resetNote = ''
    for (const part of spec.parts) {
      const pool = all.filter(q => q.module === part.module)
      let fresh = pool.filter(q => !rightIds.has(q.id)) // 排除做对过的
      if (fresh.length < part.count) {
        // 该模块"没做对过"的题不够 → 放宽：全池重抽（含做对的），并提示
        resetNote = '（部分模块已做对的题较多，个别题可能重复出现）'
        fresh = pool.slice()
      }
      const picked = rnd(fresh).slice(0, part.count)
      picked.forEach(q => paper.push(q))
    }
    const shuffled = rnd(paper)
    return json(res, 200, {
      ok: true, name: spec.name, durationSec: spec.minutes * 60,
      questions: shuffled.map(q => ({ id: q.id, module: q.module, title: q.title, body: q.body, answer: q.answer || '' })),
      note: resetNote,
    })
  }
  if (method === 'GET' && sub === '/model') {
    let model = null
    try { model = await resolveModel(ctx) } catch { model = null }
    return json(res, 200, { model })
  }
  if (method === 'GET' && sub === '/chat/models') {
    let models = []; let diag = []
    try { const r = await listAllModels(ctx); models = r.models || []; diag = r.diag || [] } catch (e) { diag = ['error: ' + (e && e.message)] }
    let cur = null
    try { cur = await resolveModel(ctx) } catch { cur = null }
    const pref = (loadState().settings || {}).chatModel || null
    return json(res, 200, { models, current: cur, preferred: pref, diag })
  }
  if (method === 'POST' && sub === '/chat/model') {
    // 保存用户自选模型（null 表示恢复默认）
    const body = await readBody(req)
    const s = loadState(); s.settings = s.settings || {}
    if (body && body.provider && body.model) s.settings.chatModel = { provider: body.provider, model: body.model }
    else delete s.settings.chatModel
    saveState(s)
    return json(res, 200, { ok: true, chatModel: s.settings.chatModel || null })
  }
  if (method === 'GET' && sub === '/exam') {
    const st = loadState().settings || {}
    return json(res, 200, { exams: EXAM_INFO, selected: st.examId || 'guokao', profile: st.examProfile || {} })
  }
  if (method === 'GET' && sub === '/notes') {
    return json(res, 200, { notes: loadState().notes || [] })
  }
  if (method === 'POST' && sub === '/notes') {
    const body = await readBody(req)
    const s = loadState()
    s.notes = Array.isArray(s.notes) ? s.notes : []
    const n = body.note || {}
    const now = new Date().toISOString()
    if (body.action === 'add' && (n.title || n.body)) {
      s.notes.unshift({ id: 'n' + Date.now() + '-' + Math.floor(Math.random() * 1000), kind: n.kind || '方法笔记', module: n.module || '综合', title: String(n.title || '').slice(0, 120), body: String(n.body || ''), createdAt: now, updatedAt: now })
    } else if (body.action === 'update' && n.id) {
      s.notes = s.notes.map(x => (x.id === n.id ? { ...x, ...n, updatedAt: now } : x))
    } else if (body.action === 'remove' && n.id) {
      s.notes = s.notes.filter(x => x.id !== n.id)
    }
    saveState(s)
    return json(res, 200, { ok: true, notes: s.notes })
  }
  if (method === 'GET' && sub === '/exams') {
    return json(res, 200, { exams: loadState().exams || [] })
  }
  if (method === 'POST' && sub === '/exams') {
    const body = await readBody(req)
    const s = loadState()
    s.exams = Array.isArray(s.exams) ? s.exams : []
    const e = body.exam || {}
    const now = new Date().toISOString()
    if (body.action === 'add' && (e.title || e.date)) {
      s.exams.unshift({ id: 'e' + Date.now(), title: e.title || '套题复盘', date: e.date || now.slice(0, 10), total: Number(e.total) || null, minutes: Number(e.minutes) || null, modules: e.modules || [], causes: e.causes || {}, improve: e.improve || '', nextGoal: e.nextGoal || '', createdAt: now })
    } else if (body.action === 'remove' && e.id) {
      s.exams = s.exams.filter(x => x.id !== e.id)
    }
    saveState(s)
    return json(res, 200, { ok: true, exams: s.exams })
  }
  if (method === 'GET' && sub === '/cards') {
    const custom = loadState().customCards || []
    return json(res, 200, { cards: [...getCards(), ...custom] })
  }
  if (method === 'POST' && sub === '/cards') {
    const body = await readBody(req)
    const s = loadState()
    s.customCards = Array.isArray(s.customCards) ? s.customCards : []
    const c = body.card || {}
    if (body.action === 'add' && (c.front || c.back)) {
      s.customCards.unshift({ id: 'cc' + Date.now(), module: c.module || '综合', front: String(c.front || '').slice(0, 200), back: String(c.back || '').slice(0, 600), custom: true })
    } else if (body.action === 'remove' && c.id) {
      s.customCards = s.customCards.filter(x => x.id !== c.id)
    }
    saveState(s)
    return json(res, 200, { ok: true, cards: s.customCards })
  }
  if (method === 'POST' && sub === '/questions/import') {
    const body = await readBody(req)
    const s = loadState()
    const added = parseImported(body.module, body.raw)
    s.customQuestions = (s.customQuestions || []).concat(added)
    saveState(s)
    return json(res, 200, { ok: true, added: added.length, total: s.customQuestions.length })
  }
  if (method === 'POST' && sub === '/questions/import-file') {
    const body = await readBody(req)
    const p = String(body.path || '')
    let raw = ''
    try { raw = fs.readFileSync(p, 'utf8') } catch (e) { return json(res, 200, { ok: false, error: '读不到文件：' + e.message }) }
    const module = body.module || detectModuleFromName(path.basename(p))
    const added = parseImported(module, raw)
    const s = loadState()
    s.customQuestions = (s.customQuestions || []).concat(added)
    saveState(s)
    return json(res, 200, { ok: true, added: added.length, total: s.customQuestions.length })
  }
  if (method === 'GET' && sub === '/state') {
    return json(res, 200, loadState())
  }
  if (method === 'POST' && sub === '/rescan') {
    getRefs(true); getQuestions(true)
    return json(res, 200, { ok: true, refs: REF_CACHE.length, questions: Q_CACHE.length })
  }
  if (method === 'POST' && sub === '/settings') {
    const body = await readBody(req)
    const s = loadState()
    s.settings = { ...s.settings, ...(body.settings || {}) }
    saveState(s)
    return json(res, 200, { ok: true, settings: s.settings })
  }
  if (method === 'POST' && sub === '/log') {
    const body = await readBody(req)
    const s = loadState()
    if (body.entry) s.log.push({ ...body.entry, at: body.entry.at || new Date().toISOString() })
    saveState(s)
    return json(res, 200, { ok: true })
  }
  if (method === 'POST' && sub === '/wrong') {
    const body = await readBody(req)
    const s = loadState()
    const item = body.item || {}
    // 错题用 module + id 作复合主键：不同模块出现同题号时互不覆盖，避免静默丢错题。
    const keyOf = (w) => String(w.module || '') + '|' + String(w.id || '')
    if (body.action === 'add' && item.id) {
      if (!s.wrong.some(w => keyOf(w) === keyOf(item))) {
        s.wrong.unshift({ ...item, createdAt: item.createdAt || new Date().toISOString(), mastered: false })
      }
    } else if (body.action === 'update' && item.id) {
      s.wrong = s.wrong.map(w => (keyOf(w) === keyOf(item) ? { ...w, ...item } : w))
    } else if (body.action === 'remove' && item.id) {
      s.wrong = s.wrong.filter(w => keyOf(w) !== keyOf(item))
    }
    saveState(s)
    return json(res, 200, { ok: true, wrong: s.wrong })
  }
  if (method === 'GET' && sub === '/chat/history') {
    const s = loadState()
    return json(res, 200, { chats: s.chats || [] })
  }
  if (method === 'POST' && sub === '/chat/save') {
    const body = await readBody(req)
    const s = loadState()
    s.chats = s.chats || []
    const id = body.id || ('c' + Date.now())
    const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-300)
    const firstUser = messages.find(m => m.role === 'user')
    const title = String((firstUser && firstUser.content) || '新对话').replace(/\s+/g, ' ').slice(0, 30)
    let sess = s.chats.find(x => x.id === id)
    const now = new Date().toISOString()
    if (!sess) { sess = { id, createdAt: now }; s.chats.push(sess) }
    sess.messages = messages; sess.title = title; sess.updatedAt = now
    s.chats.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    saveState(s)
    return json(res, 200, { ok: true, id, count: messages.length })
  }
  if (method === 'POST' && sub === '/chat/delete') {
    const body = await readBody(req)
    const s = loadState()
    s.chats = (s.chats || []).filter(x => x.id !== body.id)
    saveState(s)
    return json(res, 200, { ok: true })
  }
  if (method === 'POST' && sub === '/chat/clear') {
    const s = loadState()
    s.chats = []
    saveState(s)
    return json(res, 200, { ok: true })
  }
  if (method === 'POST' && sub === '/chat') {
    const body = await readBody(req)
    try {
      const r = await callChat(ctx, body)
      return json(res, 200, r)
    } catch (err) {
      return json(res, 200, { text: '', error: err.message })
    }
  }
  return json(res, 404, { error: 'not found', sub })
}

export function apply(ctx, config) {
  // Cordis passes the plugin row's config as the second argument. Do not read
  // ctx.config: that property requires an `inject` entry we do not declare,
  // and accessing it threw when the bundle was mounted in a real DSH profile.
  const data = resolveDataDir(config || {})
  const dataDir = data.dir
  setDataDir(dataDir)
  try { ensureUserDir() } catch (e) { /* ignore */ }
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_ROOT,
    // DSH 0.3.0 起：未声明 auth 的 webServer 路由默认按 "required" 处理（要 DSH 自己的登录凭据），
    // 外部/本机 fetch 会 401。这里显式声明 anonymous（仅本机 loopback 监听可达）。
    auth: 'anonymous',
    handler: async (req, res, peer) => {
      try {
        if (peer) {
          // 0.3.0：有 peer 说明经过了 DSH 的 webserver/authorize（owner 会话）
          await route(ctx, req, res, dataDir)
          return
        }
        // 兼容旧版：仍用 connection.requestRejection 做准入检查
        const conn = ctx.get('connection')
        if (typeof conn?.requestRejection === 'function') {
          const rejection = conn.requestRejection({ headers: req.headers })
          if (rejection) { json(res, rejection, { error: 'unauthorized' }); return }
        }
        await route(ctx, req, res, dataDir)
      } catch (err) {
        if (res.headersSent) { try { res.end() } catch { /* ignore */ } return }
        json(res, err.status || 500, { error: err.message })
      }
    },
  }), 'study-workbench: /study-workbench routes')
}

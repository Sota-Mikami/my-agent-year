#!/usr/bin/env node
// my-agent-year — counts your year with AI agents, on your own machine.
//
// What it reads : Claude Code and Codex logs. They contain your prompts; only token counts, timestamps, session ids and
//                 folder paths are kept. Your login, commit, PR and daily contribution counts through your own `gh`;
//                 your git email (to find your own commits) and added-line counts from git.
// What it sends : your own `gh` asks GitHub for the counts. Nothing else goes out. It prints the numbers, then opens
//                 a page with them after the "#" of the URL. Browsers never send that part to a server.
// Untrusted input: every log is treated as data someone else may have written. Only whole numbers and real dates get
//                 through. git runs with hooks, signature programs, embedded bare repos, .mailmap and network access off,
//                 and programs inside node_modules are never picked up as git or gh.
// Dependencies  : none. This one file is the whole program.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { execFile, spawn } from 'node:child_process'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'

export const VERSION = '1.0.0'
const YEAR = '2026' // this edition covers one year, whenever it is run
const SITE = 'https://my-agent-year.pages.dev', ISSUES = 'https://github.com/Sota-Mikami/my-agent-year/issues'
const TOKENS = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']
const CACHE = ['inputTokens', 'outputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens']
const pad = n => String(n).padStart(2, '0')
const localDay = t => { if (!(t instanceof Date) && typeof t !== 'string' && typeof t !== 'number') return null; const d = new Date(t); return isNaN(d) ? null : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const add = (map, k, v) => map.set(k, (map.get(k) || 0) + v)
const real = p => { try { return fs.realpathSync(p) } catch { return null } }
const readJson = p => { try { const s = fs.statSync(p); return !s.isFile() || s.size > 1 << 28 ? null : JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return null } }
const list = x => (Array.isArray(x) ? x.filter(y => y && typeof y === 'object') : [])
const count = (x, max = 1e13) => (Number.isFinite(x) && x > 0 && x <= max ? x : 0)
const next = d => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1); return localDay(x) }
const isDay = d => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && localDay(d + 'T12:00:00') === d
const plain = s => String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?') // nothing from a log or a folder name may steer the terminal
// npx puts the current folder's node_modules/.bin first in PATH, so a cloned repository could supply its own "git".
// GIT_* could point git at another repository.
function cleanEnv(more = {}) {
  const e = {}; for (const [k, v] of Object.entries(process.env)) if (!/^(path|git_.*|gh_host|gh_repo)$/i.test(k)) e[k] = v
  return { ...e, PATH: (process.env.PATH || '').split(path.delimiter).filter(p => path.isAbsolute(p) && !/[\\/]node_modules([\\/]|$)/.test(p)).join(path.delimiter), ...more }
}
const run = (cmd, args, { keep, env, timeout = 30000, failed } = {}) => new Promise(res =>
  execFile(cmd, args, { maxBuffer: 1 << 28, timeout, windowsHide: true, cwd: os.homedir(), env: cleanEnv(env) }, (e, out) => { if (e) failed?.(e.code); res(e && !(keep && out) ? null : out) }))
// Calls fn with each line of a regular file. A line over 64 MB, or one fn cannot read, is skipped.
// Returns false when the file is there but could not be read to the end: the total is then only a lower bound.
const gone = e => e?.code === 'ENOENT' || e?.code === 'ENOTDIR'
async function eachLine(file, each, read) {
  const fn = b => { try { each(b) } catch {} }
  try {
    if (!fs.statSync(file).isFile()) return true
    let rest = [], size = 0
    for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
      read?.(chunk.length); let s = 0, i
      while ((i = chunk.indexOf(10, s)) >= 0) {
        const b = chunk.subarray(s, i); s = i + 1
        if (size + b.length < 1 << 26) fn(size ? Buffer.concat([...rest, b]) : b)
        rest = []; size = 0
      }
      if (s < chunk.length) { size += chunk.length - s; if (size < 1 << 26) rest.push(chunk.subarray(s)); else rest = [] }
    }
    if (size && size < 1 << 26) fn(Buffer.concat(rest))
    return true
  } catch (e) { return gone(e) }
}
async function pool(items, n, fn) {
  const out = []; let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]) } }))
  return out
}
const cores = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)))

// ---------- Claude Code ----------
// People keep one folder per account (CLAUDE_CONFIG_DIR=~/.claude-work and so on), so every sibling is looked at.
function siblings(dir, name) { try { return fs.readdirSync(dir).filter(f => f === name || (f.startsWith(name) && /[-_.]/.test(f[name.length]))).sort().map(f => path.join(dir, f)) } catch { return [] } }
const tidy = (dirs, marks) => [...new Set(dirs.map(d => real(d)).filter(Boolean))].filter(d => marks.some(m => fs.existsSync(path.join(d, m))))
const split = v => (v || '').split(',').map(x => x.trim()).filter(Boolean)
export function codexDirs(home, env, extra = []) { return tidy([...siblings(home, '.codex'), ...split(env.CODEX_HOME), ...extra], ['sessions', 'archived_sessions']) }
export function claudeDirs(home = os.homedir(), env = process.env, extra = []) {
  const orca = path.join(home, 'Library/Application Support/orca/claude-profiles')
  let more = []
  try { more = fs.readdirSync(orca).map(d => path.join(orca, d, 'home')) } catch {}
  return tidy([...siblings(home, '.claude'), ...siblings(path.join(home, '.config'), 'claude'), ...split(env.CLAUDE_CONFIG_DIR), ...more, ...extra], ['projects', 'stats-cache.json', 'history.jsonl'])
}
function jsonlFiles(dir, since, out = [], end = /\.jsonl$/) {
  let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }) } catch (e) { if (!gone(e)) out.bad = true; return out }
  for (const e of es) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) jsonlFiles(p, since, out, end)
    else if (end.test(e.name)) { try { const s = fs.statSync(p); if (s.isFile() && s.mtimeMs >= since) out.push([p, s.size, s.mtimeMs]) } catch (e) { if (!gone(e)) out.bad = true } }
  }
  return out
}
// Reads one log. Only lines that carry a token count are parsed; message text is never kept.
async function readLog(file, read) {
  const rows = new Map(); let cwd = null, raw = 0
  const ok = await eachLine(file, b => {
    if (!b.includes('"usage"')) return
    let r; try { r = JSON.parse(b.toString('utf8')) } catch { return }
    const u = r?.message?.usage; if (!u || !r.timestamp) return
    cwd ??= typeof r.cwd === 'string' ? r.cwd : null
    const n = TOKENS.map(k => count(u[k])), id = `${r.message.id}|${r.requestId}`
    raw += n[0] + n[1] + n[2] + n[3]; const old = rows.get(id)
    if (!old || n[1] > old[3]) rows.set(id, [id, localDay(r.timestamp), typeof r.sessionId === 'string' ? r.sessionId : '', n[1], n[0] + n[1] + n[2] + n[3], n[2]])
  }, read)
  return { rows: [...rows.values()], cwd, raw, ok }
}
if (!isMainThread && workerData?.myAgentYear) {
  const rows = [], cwds = new Set(); let raw = 0, bad = 0
  for (const f of workerData.files) { const r = await readLog(f, n => parentPort.postMessage({ tick: n })); for (const x of r.rows) rows.push(x); raw += r.raw; if (!r.ok) bad++; if (r.cwd) cwds.add(r.cwd) }
  parentPort.postMessage({ rows, cwds: [...cwds], raw, once: rows.reduce((s, x) => s + x[4], 0), bad })
}
async function readLogs(files, tick) {
  if (!files.length) return { rows: [], cwds: [], raw: 0, once: 0, bad: 0 }
  const n = Math.min(cores, files.length), lots = Array.from({ length: n }, () => ({ size: 0, files: [] }))
  for (const [f, s] of files.sort((a, b) => b[1] - a[1])) { const l = lots.reduce((a, b) => (b.size < a.size ? b : a)); l.files.push(f); l.size += s }
  const parts = await Promise.all(lots.map(l => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { myAgentYear: 1, files: l.files } })
    w.on('message', m => (m.tick ? tick?.(m.tick) : res(m))); w.on('error', rej)
  })))
  const sum = k => parts.reduce((s, p) => s + p[k], 0)
  return { rows: parts.flatMap(p => p.rows), cwds: parts.flatMap(p => p.cwds), raw: sum('raw'), once: sum('once'), bad: sum('bad') }
}
// stats-cache.json keeps daily totals after the logs are deleted. Older versions count only input + output per day,
// so their days are scaled by each model's own ratio; the sum then equals the file's total.
export function cacheDays(c) {
  const days = new Map()
  const full = count(c?.dailyModelTokensVersion) >= 5
  for (const d of list(c?.dailyModelTokens)) for (const [m, w] of Object.entries(d.tokensByModel || {})) {
    const u = c.modelUsage?.[m], v = count(w); if (!u || !v || !isDay(d.date)) continue
    const [i, o, r] = CACHE.map(k => count(u[k])), all = CACHE.reduce((s, k) => s + count(u[k]), 0), io = i + o, base = full ? all : io
    if (!base) continue
    const x = days.get(d.date) || { total: 0, out: 0, read: 0 }
    x.total += v * (full ? 1 : all / io); x.out += v * (o / base); x.read += v * (r / base); days.set(d.date, x)
  }
  return days
}
// Two sources, never mixed for one day: logs where Claude Code still has all of them, its daily totals before that.
// The daily totals use UTC days and, up to at least 2.1.300, add a response once per log line it was written on
// (2 to 3 times over). So they are divided by the same ratio, measured in this person's remaining logs.
async function claude(year, home, env, extra, tick) {
  const since = +new Date(year, 0, 1), inYear = d => isDay(d) && d.startsWith(year + '-')
  const groups = new Map(), sessions = new Map(), folders = new Set(), asked = new Map(), told = new Map(), ran = new Map(), histories = new Set(), caches = new Set(), copied = new Set(); let bad = 0
  // A folder copied to start a second account carries the first one's days with it: count an identical day once.
  const fresh = (...k) => { const s = JSON.stringify(k); return !copied.has(s) && !!copied.add(s) }
  const met = (id, d) => { if (id && !(sessions.get(id) <= d)) sessions.set(id, d) } // a session belongs to its first day
  for (const dir of claudeDirs(home, env, extra)) {
    const pj = real(path.join(dir, 'projects')) || dir
    const g = groups.get(pj) || { dir: pj, days: new Map(), ses: new Map(), msg: new Map(), spans: [], logs: new Map() }; groups.set(pj, g)
    const cp = real(path.join(dir, 'stats-cache.json'))
    if (cp && !caches.has(cp)) {
      caches.add(cp); const c = readJson(cp), from = c?.firstSessionDate || cp, all = cacheDays(c), span = [...all.keys(), ...list(c?.dailyActivity).map(a => a.date)].filter(isDay).sort()
      if (!c) bad++
      if (span.length) g.spans.push([span[0], span.at(-1)])
      for (const [d, v] of all) if (inYear(d) && fresh(from, d, v.total) && v.total > (g.days.get(d)?.total || 0)) g.days.set(d, v)
      for (const a of list(c?.dailyActivity)) if (inYear(a.date) && fresh(from, a.date, a.messageCount, a.sessionCount, 'n')) { add(g.msg, a.date, count(a.messageCount)); g.ses.set(a.date, Math.max(g.ses.get(a.date) || 0, Math.round(count(a.sessionCount, 1e5)))) }
    }
    const hp = real(path.join(dir, 'history.jsonl'))
    if (hp && !histories.has(hp)) {
      histories.add(hp)
      const ok = await eachLine(hp, l => {
        let r; try { r = JSON.parse(l.toString('utf8')) } catch { return }
        const d = r?.timestamp ? localDay(r.timestamp) : null; if (!inYear(d)) return
        met(r.sessionId, d); if (r.project) folders.add(r.project)
        if (fresh(r.sessionId, r.timestamp, r.pastedContents ? 1 : 0, 'h')) add(asked, d, 1)
      })
      if (!ok) bad++
    }
  }
  const files = [], owner = new Map()
  for (const g of groups.values()) {
    const l = jsonlFiles(g.dir, 0); if (l.bad) bad++
    // Claude Code deletes conversations by age, so every one used since the oldest one left is still here.
    const old = Math.min(...l.filter(f => path.dirname(path.dirname(f[0])) === g.dir).map(f => f[2])); g.whole = Number.isFinite(old) ? localDay(old) : '9999'
    for (const f of l) if (f[2] >= since) { files.push(f); owner.set(f[0], g) }
  }
  tick?.(0, files.reduce((s, f) => s + f[1], 0)); const best = new Map(); let raw = 0, once = 0
  for (const g of groups.values()) {
    const got = await readLogs(files.filter(f => owner.get(f[0]) === g).map(f => [f[0], f[1]]), tick)
    for (const r of got.rows) { const o = best.get(r[0]); if (!o || r[3] > o[0][3]) best.set(r[0], [r, o ? o[1] : g]) }
    got.cwds.forEach(c => folders.add(c)); raw += got.raw; once += got.once; bad += got.bad
  }
  const over = once ? Math.max(1, raw / once) : 1; let guess = 0
  for (const [[, d, s, out, total, cached], g] of best.values()) {
    if (!inYear(d)) continue
    const x = g.logs.get(d) || { total: 0, out: 0, read: 0, ses: new Set() }; x.total += total; x.out += out; x.read += cached; x.ses.add(s); g.logs.set(d, x); met(s, d); add(ran, d, 1)
  }
  const tok = new Map(), kept = new Map(); let total = 0, out = 0, cached = 0
  for (const g of groups.values()) {
    const n0 = [...g.ses.values()].reduce((a, b) => a + b, 0), last = g.spans.map(x => x[1]).sort().at(-1) || '', first = g.spans.map(x => x[0]).sort()[0] || ''
    const here = new Set([...g.logs].filter(([d]) => d <= next(last)).flatMap(([, x]) => [...x.ses])), logDays = [...g.logs.keys()].sort()
    if (n0 && here.size >= n0 && logDays[0] <= next(first)) g.whole = year + '-01-01' // nothing has been deleted yet
    const sum = (m, k = 1) => [...m].filter(([d]) => d >= g.whole).reduce((s, [, x]) => s + x.total / k, 0)
    if (sum(g.logs) * 2 < sum(g.days, over)) g.whole = '9999' // logs went missing in some other way
    const totals = d => d < g.whole && g.spans.some(([a, b]) => d >= a && d <= b), use = (d, x, k) => { if (!x.total) return; add(tok, d, x.total / k); total += x.total / k; out += x.out / k; cached += x.read / k }
    for (const [d, x] of g.logs) if (!totals(d)) use(d, x, 1)
    for (const [d, x] of g.days) if (totals(d)) { use(d, x, over); guess += x.total / over }
    for (const [d, v] of g.ses) if (totals(d)) add(kept, d, v)
    for (const [d, v] of g.msg) if (totals(d)) add(told, d, v)
  }
  const seen = new Map(); for (const d of sessions.values()) add(seen, d, 1)
  let n = 0; for (const d of new Set([...seen.keys(), ...kept.keys()])) n += Math.max(seen.get(d) || 0, kept.get(d) || 0)
  return { found: groups.size > 0 && (total > 0 || n > 0), bad, over, guess: Math.round(guess), tokens: total ? Math.round(total) : null, output: total ? Math.round(out) : null, read: total ? Math.round(cached) : null, sessions: n || null, days: [...tok.keys()], level: firstOf(asked, told, ran), folders, places: [...groups.values()].filter(g => g.days.size || g.ses.size || g.logs.size).map(g => (path.basename(g.dir) === 'projects' ? path.dirname(g.dir) : g.dir)) }
}

// ---------- Codex ----------
async function sqliteRows(db, sql) {
  try {
    const warn = process.emitWarning; process.emitWarning = () => {}
    const { DatabaseSync } = await import('node:sqlite'); process.emitWarning = warn
    const c = new DatabaseSync(db, { readOnly: true }); try { return c.prepare(sql).all() } finally { c.close() }
  } catch {}
  const o = await run('sqlite3', ['-init', os.devNull, '-readonly', '-json', db, sql]); if (o === null) return null
  try { return JSON.parse(o || '[]') } catch { return null }
}
async function codexList(year, dir) {
  const a = Math.floor(+new Date(year, 0, 1) / 1000), b = Math.floor(+new Date(+year + 1, 0, 1) / 1000)
  const db = fs.readdirSync(dir).map(f => [f, +(/^state_(\d+)\.sqlite$/.exec(f)?.[1] || 0)]).filter(x => x[1]).sort((x, y) => y[1] - x[1])[0]
  let rows = db && await sqliteRows(path.join(dir, db[0]), `select id, created_at t, tokens_used n, cwd, source s from threads where created_at >= ${a} and created_at < ${b} and tokens_used > 0`)
  rows = rows && list(rows).map(r => ({ id: r.id, day: localDay(r.t * 1000), n: count(Number(r.n)), cwd: r.cwd, sub: String(r.s).startsWith('{"subagent') })).filter(r => r.n && isDay(r.day))
  if (!rows?.length) {
    // The database keeps every total. Without it only the logs are left, and Codex compresses and deletes the older ones:
    // then the total is unknown, not small.
    const unread = !!db && !rows; rows = []; rows.unread = unread; const end = /\.jsonl(\.zst)?$/
    for (const [f] of ['sessions', 'archived_sessions'].flatMap(d => jsonlFiles(path.join(dir, d), 0, [], end))) {
      const [, day, id, zst] = /rollout-(\d{4}-\d\d-\d\d)T[\d-]{8}-(.+)\.jsonl(\.zst)?$/.exec(f) || []; if (!isDay(day) || !day.startsWith(year + '-')) continue
      if (zst) { rows.unread = true; (rows.days ??= []).push(day); continue }
      let n = 0, meta = {}
      const ok = await eachLine(f, l => {
        if (!l.includes('total_token_usage') && !l.includes('session_meta')) return
        try { const p = JSON.parse(l.toString('utf8')); if (p.type === 'session_meta') meta = p.payload || {}; else n = count(p.payload?.info?.total_token_usage?.total_tokens) || n } catch {}
      })
      if (!ok) rows.unread = true
      if (n) rows.push({ id, day, n, cwd: meta.cwd, sub: typeof meta.source === 'object' })
    }
  }
  return rows
}
async function codex(year, home, env, extra) {
  const all = new Map(), places = [], act = new Map(), asked = new Map(), once = new Set(); let unread = false, bad = 0
  for (const dir of codexDirs(home, env, extra)) {
    // Conversations are listed on the day they began; the prompt history also shows the later days they were used.
    if (!await eachLine(path.join(dir, 'history.jsonl'), b => {
      const r = JSON.parse(b.toString('utf8')), d = Number.isFinite(r?.ts) ? localDay(r.ts * 1000) : null, k = `${r?.session_id}|${r?.ts}`
      if (isDay(d) && d.startsWith(year + '-') && !once.has(k)) { once.add(k); add(asked, d, 1) }
    })) bad++
    const l = await codexList(year, dir).catch(() => Object.assign([], { unread: true })); if (l.unread) unread = true; if (l.length) places.push(dir); for (const d of l.days || []) add(act, d, 1); for (const r of l) if (!(all.get(r.id)?.n >= r.n)) all.set(r.id, r)
  }
  const got = [...all.values()]; got.forEach(r => add(act, r.day, 1)); const level = firstOf(asked, act)
  if (!got.length) return { found: false, unread, bad, tokens: null, sessions: null, days: [], level, folders: new Set(), places }
  return { found: true, unread, bad, tokens: unread ? null : got.reduce((s, r) => s + r.n, 0), sessions: unread ? null : got.filter(r => !r.sub).length, days: got.map(r => r.day), level, folders: new Set(got.map(r => r.cwd).filter(Boolean)), places }
}

// ---------- GitHub (through your own gh; the token stays inside gh) ----------
async function github(year) {
  let why = null
  const gh = a => run('gh', ['api', '--hostname', 'github.com', ...a], { keep: true, failed: c => { why = c === 'ENOENT' ? 'missing' : c === 4 ? 'login' : 'error' } }), none = () => ({ found: false, why: why || 'error', commits: null, prs: null, merged: null, act: new Map() })
  const q = `query{viewer{login contributionsCollection(from:"${year}-01-01T00:00:00Z",to:"${year}-12-31T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}a:search(query:"author:@me is:pr created:${year}-01-01..${year}-12-31",type:ISSUE){issueCount} b:search(query:"author:@me is:pr is:merged created:${year}-01-01..${year}-12-31",type:ISSUE){issueCount}}`
  let d; try { d = JSON.parse(await gh(['graphql', '-f', 'query=' + q])).data } catch { return none() }
  if (!d?.viewer) return none()
  const c = await gh(['-X', 'GET', 'search/commits', '-f', `q=author:${d.viewer.login} author-date:${year}-01-01..${year}-12-31`, '-f', 'per_page=1', '-q', '.total_count'])
  const act = new Map(); for (const w of list(d.viewer.contributionsCollection?.contributionCalendar?.weeks)) for (const x of list(w.contributionDays)) if (isDay(x.date) && count(x.contributionCount)) act.set(x.date, x.contributionCount)
  const commits = /^\d+\s*$/.test(c || '') ? +c : null, prs = d.a?.issueCount ?? null, part = commits === null || prs === null || !d.viewer.contributionsCollection?.contributionCalendar
  return { found: true, why: part ? 'part' : null, login: d.viewer.login, commits, prs, merged: d.b?.issueCount ?? null, act }
}

// ---------- git (only folders you used an agent in, plus --repos) ----------
const CODE = /\.(tsx?|jsx?|mjs|cjs|mts|cts|py|swift|css|scss|sass|less|sh|bash|zsh|sql|go|rs|rb|vue|svelte|astro|kts?|java|c|h|cc|cpp|hpp|cs|php|dart|ex|exs|scala|lua|r|zig|tf|m|mm)$/i
const SKIP = /(^|\/)(node_modules|dist|build|out|\.next|vendor|generated|Pods|target|coverage)\/|\.min\./
// The same two rules for git itself, so it does not spend time comparing files that are not counted (lock files, data, images).
const PATHS = [...'ts tsx js jsx mjs cjs mts cts py swift css scss sass less sh bash zsh sql go rs rb vue svelte astro kt kts java c h cc cpp hpp cs php dart ex exs scala lua r zig tf m mm'.split(' ').map(x => `:(top,icase)*.${x}`), ...'node_modules dist build out .next vendor generated Pods target coverage'.split(' ').map(x => `:(top,exclude,glob)**/${x}/**`)]
const HUGE = 50000 // a commit that adds more lines than this is a copied-in project, not a day's work
export function countAdded(numstat) {
  let n = 0
  for (const l of numstat.split('\n')) { const f = l.split('\t'); if (f.length > 2 && f[0] !== '-' && CODE.test(f[2]) && !SKIP.test(f[2])) n += +f[0] || 0 }
  return n
}
function subRepos(dir, depth = 3, out = []) {
  if (fs.existsSync(path.join(dir, '.git'))) out.push(dir)
  if (depth) { let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }) } catch {} for (const e of es) if (e.isDirectory() && !/^(\.|node_modules$)/.test(e.name)) subRepos(path.join(dir, e.name), depth - 1, out) }
  return out
}
// A repository's own config can name programs to run. Everything here only reads, so all of that is switched off.
const SAFE = ['log.showSignature=false', 'safe.bareRepository=explicit', 'core.quotePath=false', 'core.fsmonitor=false', `core.hooksPath=${os.devNull}`].flatMap(x => ['-c', x])
const GITENV = { GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1' }
// A worktree whose repository was deleted leaves a .git file that points nowhere. That is gone, not unreadable.
function hasGit(d) { try { const p = path.join(d, '.git'); if (fs.statSync(p).isDirectory()) return true; const to = /^gitdir: (.+)/.exec(fs.readFileSync(p, 'utf8'))?.[1]; return !!to && fs.existsSync(path.resolve(d, to.trim())) } catch { return false } }
async function git(year, folders, extra, login, budget, tick) {
  let missed = 0; const end = Date.now() + budget, g = async (d, a) => { const left = end - Date.now(); return left > 0 ? run('git', ['-C', d, ...SAFE, ...a], { env: GITENV, timeout: Math.min(30000, left) }) : null }, repos = new Map()
  const cands = [...new Set([...folders, ...extra.flatMap(d => subRepos(path.resolve(d)))])].filter(d => typeof d === 'string' && path.isAbsolute(d) && !d.startsWith('\\\\') && fs.existsSync(d))
  await pool(cands, cores, async d => { const r = (await g(d, ['rev-parse', '--path-format=absolute', '--git-common-dir']))?.trim(); if (r) repos.set(real(r) || r, d); else if (hasGit(d)) missed++ })
  const seen = new Set(), act = new Map(), jobs = []; let partial = false
  await pool([...repos], cores, async ([common, d]) => {
    // In a shallow clone the oldest commit shows the whole project as added, so its lines are left out.
    let edge = new Set(); try { edge = new Set(fs.readFileSync(path.join(common, 'shallow'), 'utf8').split('\n')) } catch {}
    const mail = (await g(d, ['config', 'user.email']))?.trim(), who = [mail && `<${mail}>`, login && `<${login}@users.noreply.github.com>`, login && `+${login}@users.noreply.github.com>`].filter(Boolean)
    if (!who.length) return
    // Default branch only (as GitHub counts), so squashed branches and stashes are not counted twice.
    const def = (await g(d, ['symbolic-ref', '-q', 'refs/remotes/origin/HEAD']))?.trim(), names = def ? [def, def.replace('refs/remotes/origin/', 'refs/heads/')] : ['refs/heads/main', 'refs/heads/master']
    let revs = (await pool(names, 2, n => g(d, ['rev-parse', '-q', '--verify', n + '^{commit}']))).map(x => x?.trim()).filter(Boolean)
    if (!revs.length) revs = [(await g(d, ['rev-parse', '-q', '--verify', 'HEAD^{commit}']))?.trim()].filter(Boolean)
    if (!revs.length) return
    const o = await g(d, ['log', '--no-mailmap', '--no-merges', '-i', '-F', ...who.map(w => `--author=${w}`), `--since=${year}-01-01T00:00:00`, `--until=${year}-12-31T23:59:59`, '--format=%H %at', ...new Set(revs), '--'])
    if (o === null) { missed++; return }
    const mine = []
    for (const l of o.split('\n')) { const [, h, t] = /^([0-9a-f]{40,64}) (\d+)$/.exec(l) || []; if (!h || seen.has(h)) continue; const day = localDay(t * 1000); if (!day.startsWith(year + '-')) continue; seen.add(h); add(act, day, 1); if (edge.has(h)) partial = true; else mine.push(h) }
    for (let i = 0; i < mine.length; i += 50) jobs.push([d, mine.slice(i, i + 50)])
  })
  tick?.(0, jobs.length); let lines = 0, huge = 0
  await pool(jobs, cores, async ([d, hs]) => {
    const o = await g(d, ['show', '--numstat', '--format=%x00', '--no-renames', '--no-ext-diff', '--no-textconv', ...hs, '--', ...PATHS])
    if (o === null) partial = true; else for (const c of o.split('\0')) { const n = countAdded(c); if (n > HUGE) huge++; else lines += n }
    tick?.(1)
  })
  return { repos: repos.size, commits: seen.size || null, lines: lines || null, huge, missed, partial: partial || missed > 0 || Date.now() > end, act }
}

// ---------- Put together ----------
// Each day becomes one of five levels per side. Exact daily counts never leave the machine.
export function levels(...maps) {
  const out = new Map()
  for (const m of maps) { const v = [...m.values()].filter(x => x > 0).sort((a, b) => a - b); if (!v.length) continue
    const cut = [.35, .65, .88].map(p => v[Math.floor(v.length * p)]); for (const [d, x] of m) if (x > 0) out.set(d, Math.max(out.get(d) || 0, 1 + cut.filter(c => x > c).length)) }
  return out
}
// Every source counts something different, so a day's level comes from one of them: the first that saw that day.
// Adding them up would make the months whose logs remain look busier.
function firstOf(...maps) { const out = new Map(); for (const m of maps) for (const [d, x] of levels(m)) if (!out.has(d)) out.set(d, x); return out }
export function yearDays(year) { const o = []; for (let d = new Date(+year, 0, 1); d.getFullYear() === +year; d.setDate(d.getDate() + 1)) o.push(localDay(d)); return o }
// Which totals are only a lower bound, because something could not be read: 1 tokens, 2 sessions, 4 commits, 8 lines, 16 days
const least = (cl, cx, gh, gt) => (cl.bad || cx.unread ? 1 | 2 | 16 : 0) | (cx.bad ? 16 : 0) | (gt.missed || (gh.found && gh.commits === null) ? 4 : 0) | (gt.partial ? 8 : 0)
export function pack(year, cl, cx, gh, gt, today = localDay(Date.now())) {
  // GitHub misses commits that were never pushed or use another email; git misses repositories that are not on this machine.
  // Take whichever saw more, never the sum.
  const days = yearDays(year), G = levels(gt.act.size > gh.act.size ? gt.act : gh.act), A = new Map(cl.level); for (const [d, x] of cx.level) A.set(d, Math.max(A.get(d) || 0, x))
  let best = 0, now = 0; for (const d of days) { now = A.get(d) ? now + 1 : 0; best = Math.max(best, now) }
  const tok = [...new Set([...cl.days, ...cx.days])].filter(isDay).sort()
  // Last gate: whatever was read above, only a whole number in range leaves this function.
  const n = x => (Number.isSafeInteger(x) && x >= 0 && x <= 1e15 ? x : null)
  return { v: 1, y: +year, tc: n(cl.tokens), tx: n(cx.tokens), to: n(cl.output), tr: n(cl.read), sc: n(cl.sessions), sx: n(cx.sessions), cm: n(Math.max(gh.commits || 0, gt.commits || 0) || gh.commits), ln: n(gt.lines), lo: least(cl, cx, gh, gt), pr: n(gh.prs), pm: n(gh.merged),
    ad: days.filter(d => A.get(d)).length || null, sk: best || null, td: tok.length || null, tf: tok[0] || null, tt: tok.at(-1) || null,
    g: days.map(d => (d > today ? 'z' : String.fromCharCode(97 + (G.get(d) || 0) * 5 + (A.get(d) || 0)))).join('') }
}
// The page gets only what it draws. The rest is printed here and stays here.
export const forPage = ({ to, tr, sk, pm, tf, tt, ...d }) => d
export const encode = o => Buffer.from(JSON.stringify(o)).toString('base64url')

export async function collect({ year, repos = [], claudeDir = [], codexDir = [], lines = true, home = os.homedir(), env = process.env, budget = 90000, say = () => {} }) {
  const [cl, cx, gh] = await Promise.all([claude(year, home, env, claudeDir, say('Claude Code')), codex(year, home, env, codexDir), github(year)])
  const gt = lines ? await git(year, new Set([...cl.folders, ...cx.folders]), repos, gh.login, budget, say('git')) : { repos: 0, commits: null, lines: null, huge: 0, missed: 0, partial: false, act: new Map() }
  return { data: pack(year, cl, cx, gh, gt), found: { claude: cl.found, codex: cx.found, github: gh.found, why: gh.why, unread: cx.unread, bad: cl.bad + cx.bad, missed: gt.missed, over: cl.over, guess: cl.guess, huge: gt.huge, repos: gt.repos, login: gh.login, places: [...cl.places, ...cx.places] } }
}

// Half steps, so it moves smoothly: ━━━━╸────
export function bar(p, size, color) {
  const k = Math.round(Math.max(0, Math.min(1, p)) * size * 2), full = '━'.repeat(k >> 1) + (k % 2 ? '╸' : ''), rest = '─'.repeat(size - full.length)
  return color ? `\x1b[38;5;202m${full}\x1b[0m\x1b[2m${rest}\x1b[0m` : full + rest
}
const HELP = `my-agent-year ${VERSION} - counts ${YEAR}
  --repos <dir>     Also count git repositories under this folder (repeatable)
  --claude-dir <dir>  Also count this Claude Code folder (repeatable; ~/.claude* is found by itself)
  --codex-dir <dir>   Also count this Codex folder (repeatable; ~/.codex* is found by itself)
  --no-lines        Skip counting added lines (faster)
  --json            Print the numbers as JSON and stop
  --site <url>      For development: http://localhost:<port> only
  --help`
async function main() {
  const a = process.argv.slice(2), val = k => a.flatMap((x, i) => (x === k && a[i + 1] ? [a[i + 1]] : []))
  if (a.includes('--help')) return console.log(HELP)
  const year = YEAR
  const site = val('--site')[0] || SITE; if (site !== SITE && !/^http:\/\/localhost:\d{2,5}\/?$/.test(site)) throw new Error('--site can only be http://localhost:<port>')
  const ja = /^ja/i.test(process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale), t = (j, e) => (ja ? j : e)
  const tty = process.stderr.isTTY && process.env.TERM !== 'dumb'
  // One bar for the whole wait: reading the logs, then git. It is redrawn on a timer, and the mark in front keeps moving, so it never looks stuck.
  const steps = { 'Claude Code': [0, .7, t('記録を読んでいます', 'Reading your logs')], git: [.7, 1, t('追加した行を数えています', 'Counting lines added')] }; let step = steps['Claude Code'], n = 0, all = 0, at = 0, beat = 0
  const show = () => {
    const to = step[0] + (all ? Math.min(1, n / all) : 0) * (step[1] - step[0]); at = Math.max(at, at + (to - at) * .35)
    const w = Math.max(...Object.values(steps).map(s => [...s[2]].reduce((n, c) => n + (c > '\u2e7f' ? 2 : 1), 0))), size = Math.max(8, Math.min(32, (process.stderr.columns || 80) - w - 6))
    process.stderr.write(`\r\x1b[K${'⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'[beat++ % 10]} ${bar(at, size, !process.env.NO_COLOR)}  ${step[2]}`)
  }, timer = tty && setInterval(show, 100)
  const say = name => (x, total) => { if (total === undefined) n += x; else { step = steps[name]; n = 0; all = total } }
  if (tty) show()
  const { data: d, found } = await collect({ year, repos: val('--repos'), claudeDir: val('--claude-dir'), codexDir: val('--codex-dir'), lines: !a.includes('--no-lines'), say })
  if (tty) { clearInterval(timer); process.stderr.write('\r\x1b[K') }
  if (a.includes('--json')) return console.log(JSON.stringify(d))
  if (!found.claude && !found.codex && !found.github && !d.cm) { console.error(t('数えられる記録が見つかりませんでした。', 'No records to count were found.')); process.exitCode = 1; return }
  const f = n => (n === null ? t('不明', 'unknown') : n.toLocaleString('en-US')), more = b => (d.lo & b ? t(' 以上', ' or more') : ''), wide = k => [...k].reduce((n, c) => n + (c > '\u2e7f' ? 2 : 1), 0), row = (k, v) => console.log('  ' + k + ' '.repeat(Math.max(1, t(20, 24) - wide(k))) + v)
  console.log(t(`\n${year}年の数字（ページに渡すのは、* の付いた数字と、日ごとの多い少ない0〜4だけです）\n`, `\n${year} in numbers (only the ones marked *, plus a 0-4 level per day, go to the page)\n`))
  row(t('トークン *', 'Tokens *'), `Claude Code ${f(d.tc)} / Codex ${f(d.tx)}${found.bad ? more(1) : ''}`)
  if (d.to) row(t('  うち出力', '  Output'), `Claude Code ${f(d.to)}`); if (d.tr) row(t('  うちキャッシュ', '  Cache reads'), `Claude Code ${f(d.tr)}`)
  if (d.td) row(t('  記録のある日 *', '  Days with records *'), `${d.td}${t('日', d.td > 1 ? ' days' : ' day')} (${d.tf} - ${d.tt})`)
  row(t('セッション *', 'Sessions *'), `Claude Code ${f(d.sc)} / Codex ${f(d.sx)}${found.bad ? more(2) : ''}`)
  row(t('コミット *', 'Commits *'), f(d.cm) + (d.cm === null ? '' : more(4))); row(t('追加した行 *', 'Lines added *'), f(d.ln) + (d.ln === null ? '' : more(8))); row(t('PR *', 'PRs *'), f(d.pr) + (d.pm === null ? '' : ` (${t('マージ', 'merged')} ${f(d.pm)})`))
  row(t('AI を使った日 *', 'Days with AI *'), `${f(d.ad)}${d.ad === null ? '' : more(16)} (${t('最長の連続', 'longest streak')} ${f(d.sk)})`)
  // Folder names and the login are never passed to the page. They are shown only to a person at a terminal: when an AI
  // agent runs this, its provider would receive them.
  const agent = Object.keys(process.env).some(k => /^(CLAUDECODE|CODEX_(CI|SANDBOX|THREAD).*|CURSOR_AGENT|GEMINI_CLI|OPENCODE|AI_AGENT)$/.test(k))
  const person = process.stdin.isTTY && process.stdout.isTTY && !agent
  if (person) console.log(`\n  ${t('数えた場所', 'Counted from')}: ${[...found.places.map(p => plain(p.replace(os.homedir(), '~'))), found.login && `GitHub @${plain(found.login)}${t('（gh で使用中のアカウント）', ' (the active gh account)')}`].filter(Boolean).join(', ')}`)
  const note = (j, e) => console.log('\n  ' + t(j, e))
  if (found.unread) note('Codex の集計（SQLite）を読めないため、Codex の数字は不明です。Node.js 22.13 以上で実行するか、sqlite3 を入れると数えられます。', 'Codex numbers are unknown: its database (SQLite) could not be read. Use Node.js 22.13 or later, or install sqlite3.')
  if (found.bad) note(`読めない記録が${found.bad}件ありました。「以上」の付いた数字は、実際より少ない可能性があります。`, `${found.bad} log file${found.bad > 1 ? 's' : ''} could not be read, so numbers marked "or more" may be low.`)
  if (found.missed) note(`読めない git の repo が${found.missed}件ありました。コミットと追加した行は、実際より少ない可能性があります。`, `${found.missed} git repositor${found.missed > 1 ? 'ies' : 'y'} could not be read, so commits and lines may be low.`)
  if (found.why === 'missing') note('GitHub の CLI（gh）を入れてログインすると、PR と、GitHub 上のコミットも数えられます。', 'Install the GitHub CLI (gh) and sign in to count PRs and commits on GitHub.')
  if (found.why === 'login') note('「gh auth login」でログインすると、PR と、GitHub 上のコミットも数えられます。', 'Run "gh auth login" to count PRs and commits on GitHub.')
  if (found.why === 'error') note('GitHub から数字を取れませんでした（通信か、回数の制限）。少し待って、もう一度実行してください。', 'GitHub did not answer (network or rate limit). Wait a moment and run this again.')
  if (found.why === 'part') note('GitHub の数字の一部を取れませんでした（回数の制限など）。少し待って、もう一度実行してください。', 'GitHub left some numbers out (rate limit, for example). Wait a moment and run this again.')
  if (found.guess) note(`トークンのうち ${f(found.guess)} は見積もりです。会話の記録が消えた日は Claude Code の日ごとの集計を使い、同じ応答を重ねて数えた分を引いています${found.over > 1 ? `（÷${found.over.toFixed(1)}）` : '。重なりを測れる記録が無いため、多めに出ている可能性があります'}。`, `${f(found.guess)} of the tokens are an estimate. For days whose logs are gone, it uses Claude Code's own daily totals${found.over > 1 ? `, divided by ${found.over.toFixed(1)} because they count the same response more than once` : '. They may be high: they count the same response more than once, and no logs are left to measure by how much'}.`)
  if (found.huge) note(`1回で${HUGE.toLocaleString('en-US')}行を超えるコミット${found.huge}件は、追加した行に入れていません。`, `Left out of lines added: ${found.huge} commit${found.huge > 1 ? 's' : ''} that add more than ${HUGE.toLocaleString('en-US')} lines at once.`)
  if (d.tr * 2 > d.tc + d.tx) note('トークンの多くは、キャッシュの読み込みです。', 'Most of these tokens are cache reads.')
  note(`数字がおかしい時：${ISSUES}（数字や、下の URL は貼らなくて大丈夫です）`, `Something looks wrong? ${ISSUES} (no need to paste your numbers or the link below)`)
  const url = new URL(site); url.hash = 'd=' + encode(forPage(d))
  if (!person) return console.log(`\n${t('この URL を開くと、Recap が見られます', 'Open this URL to see your recap')}:\n${url.href}`)
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  await new Promise(r => rl.question(t(`\nEnter で ${url.host} を開きます（やめる時は Ctrl+C）`, `\nPress Enter to open ${url.host} (Ctrl+C to stop) `), r)); rl.close()
  const [cmd, args] = process.platform === 'darwin' ? ['/usr/bin/open', [url.href]] : process.platform === 'win32' ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', url.href]] : ['xdg-open', [url.href]]
  const ok = await new Promise(r => { const c = spawn(cmd, args, { stdio: 'ignore', detached: true, cwd: os.homedir(), env: cleanEnv() }); c.on('error', () => r(false)).on('exit', n => r(n === 0)); setTimeout(() => { c.unref(); r(true) }, 3000).unref() })
  if (!ok) console.log(`${t('ブラウザを開けませんでした。この URL を開いてください', 'Could not open a browser. Open this URL')}:\n${url.href}`)
}
if (isMainThread && process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) main().catch(e => { console.error(plain(e.message)); process.exitCode = 1 })

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { encode, pack } from '../cli/my-agent-year.mjs'
// 画像に書かれた文字を記録する、にせの canvas
let put = []
const em = (s, num) => [...String(s)].reduce((a, c) => a + (c > '\x7e' ? 1 : num ? (/[.,]/.test(c) ? .3 : .64) : .56), 0), size = f => +/(\d+(?:\.\d+)?)px/.exec(f)?.[1] || 10
const ctx = () => ({ font: '', textBaseline: 'alphabetic', measureText(s) { return { width: em(s, /Bricolage/.test(this.font)) * size(this.font) } }, fillText(s, x, y) { const z = size(this.font), mid = this.textBaseline === 'middle'; put.push({ s: String(s), l: x, r: x + this.measureText(s).width, t: y - z * (mid ? .36 : .72), b: y + (mid ? z * .36 : /Bricolage/.test(this.font) && /,/.test(s) ? z * .08 : 0), a: this.globalAlpha }) }, ...Object.fromEntries(['fillRect', 'beginPath', 'fill', 'moveTo', 'lineTo'].map(k => [k, () => {}])) })
const win = {}, box = vm.createContext({ window: win, atob, btoa, TextDecoder, Uint8Array })
for (const f of ['recap', 'text', 'ring']) vm.runInContext(fs.readFileSync(new URL(`../web/${f}.js`, import.meta.url), 'utf8'), box)
const R = win.Recap, none = { tokens: null, output: null, sessions: null, days: [], act: new Map(), level: new Map(), commits: null, prs: null, merged: null, lines: null }
const ok = pack('2026', { ...none, tokens: 5, sessions: 2, days: ['2026-01-02'], level: new Map([['2026-01-02', 3]]) }, none, { ...none, found: false }, none, '2026-12-28')
test('スクリプトの出力をページが読める', () => { const d = R.parse('#d=' + encode(ok)); assert.equal(d.tokens, 5); assert.equal(d.g.length, 365); assert.equal(d.g[364], null); assert.equal(d.pr, null) })
test('細工した値は全部捨てる', () => {
  for (const x of [{ tc: '<img src=x>' }, { tc: -1 }, { tc: 1.5 }, { tc: 1e16 }, { tc: {} }, { ad: 400 }, { tf: '<script>' }, { g: 'a' }, { g: '<'.repeat(365) }, { y: '2026' }, { y: 1e9 }, { v: 2 }, { pr: 1, pm: 2 }]) assert.equal(R.parse('#d=' + encode({ ...ok, ...x })), null, JSON.stringify(x).slice(0, 40))
  for (const s of ['', '#', '#d=', '#d=!!', '#d=' + 'a'.repeat(5000), '#d=e30', '#d=bnVsbA', '#x=1']) assert.equal(R.parse(s), null, s.slice(0, 20))
})
test('知らない項目は取り込まない', () => { const d = R.parse('#d=' + encode({ ...ok, evil: 'x', __proto__: { a: 1 } })); assert.equal(d.evil, undefined); assert.equal(R.parse(d.raw).tokens, 5); assert.ok(!atob(d.raw.slice(3).replace(/-/g, '+').replace(/_/g, '/')).includes('evil')) })
test('大きい数字の単位', () => { const f = (n, l) => R.big(n, l).join(''); assert.equal(f(73512345678, 'ja'), '735億'); assert.equal(f(73512345678, 'en'), '73.5B'); assert.equal(f(999999, 'en'), '1M'); assert.equal(f(99999999, 'ja'), '1億'); assert.equal(f(214000, 'ja'), '21.4万'); assert.equal(f(99999, 'en'), '99,999'); assert.equal(f(0, 'ja'), '0') })
const year = f => ({ y: 2026, g: Array.from({ length: 365 }, (_, i) => (i > 361 ? null : [0, f(i) ? 2 : 0])) })
const G = win.Ring, shapes = Object.keys(G.SHAPES), base = { shape: 'wide', hero: null, color: 'shu', light: false, name: '', off: [], blur: false }
const some = x => R.finish({ y: 2026, tc: 9000, tx: null, sc: 101, sx: null, cm: 202, ln: 303, lo: 0, pr: 1, pm: 0, ad: 44, sk: 3, td: null, g: year(i => i % 3).g, ...x }), texts = (d, L, o, t = 1) => { put = []; G.card(ctx(), { L, T: win.Text[L], d, ...base, ...o }, t); return put.map(x => x.s) }
const huge = some({ tc: 73512345678, sc: 4321, cm: 12345, ln: 3456789, pr: 678, ad: 321, td: 200, lo: 8 })
test('ほかの数字は、どの形でも同じ順に並び、小さくても隠さない', () => {
  for (const shape of shapes) for (const [hero, want] of [['tokens', '101,202,303,1,44'], ['days', '9,000,101,202,303,1'], ['prs', '9,000,101,202,303,44']]) {
    const t = texts(some(), 'ja', { shape, hero }), mine = { tokens: '9,000', days: '44', prs: '1' }[hero], nums = ['9,000', '101', '202', '303', '1', '44'].filter(n => n !== mine), at = t.indexOf(mine === '1' ? 'PR' : mine)
    assert.equal(t.slice(at + 1).filter(x => nums.includes(x)).join(), want, shape + hero)
  }
})
test('主役の初期値はトークン。記録のある日が半分に届かない時だけ、AI を使った日にする', () => {
  assert.equal(R.lead(some(), {}), 'tokens'); assert.equal(R.lead(some({ td: 22 }), {}), 'tokens'); assert.equal(R.lead(some({ td: 21 }), {}), 'days'); assert.equal(R.lead(some({ td: 21 }), { hero: 'tokens' }), 'tokens'); assert.equal(R.lead(some({ tc: null }), { hero: 'tokens' }), 'sessions')
})
test('文字どうしが重ならず、画像の外にも出ない', () => {
  const hit = new Set()
  for (const shape of shapes) for (const L of ['ja', 'en']) for (const d of [huge, some(), some({ tc: 1234567890123456 % 1e15, cm: 99999, ln: 99999, sc: 99999, pr: 99999 })]) for (const hero of R.KEYS) for (const name of ['', '山田 太郎', 'W'.repeat(24)]) {
    texts(d, L, { shape, hero, name }); const [w, h] = G.SHAPES[shape], q = put.filter(x => x.s.trim())
    for (const a of q) if (!(a.l >= -1 && a.r <= w + 1 && a.t >= 0 && a.b <= h)) hit.add(`${shape} ${L} 外: ${a.s}`)
    for (let i = 0; i < q.length; i++) for (let k = i + 1; k < q.length; k++) { const a = q[i], b = q[k]; if (!(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b + 2 <= b.t || b.b + 2 <= a.t)) hit.add(`${shape} ${L} ${hero} 重なり: ${a.s} / ${b.s}`) }
  }
  assert.deepEqual([...hit], [])
})
test('外した数字は、画像のどこにも出ない', () => { for (const shape of shapes) for (const t0 of [0, .5, 1]) { const t = texts(some(), 'ja', { shape, off: ['sessions', 'lines'] }, t0).join('|'); assert.ok(!/101|303|セッション|追加した行/.test(t), shape); assert.ok(/202/.test(t)) } })
test('分からない数字は「0」と描かず、欄ごと出さない。0 は 0 と描く', () => { for (const shape of shapes) { const t = texts(some({ cm: null, pr: 0 }), 'ja', { shape }); assert.ok(!t.includes('コミット')); assert.equal(t[t.indexOf('PR') - 1], '0') } })
test('名前と URL が、どの形にも出る。補足の文字は載せない', () => { for (const shape of shapes) { const t = texts(some({ g: year(i => i % 3).g.map(v => v && [1, v[1]]) }), 'ja', { shape, name: 'NAME' }); for (const s of ['NAME', G.SITE]) assert.ok(t.includes(s), shape + s); for (const s of ['GitHub', 'AI Agent']) assert.ok(!t.includes(s), shape + s) } })
test('数字が1つも無くても、行が一部だけでも、うるう年でも描ける', () => {
  const none = some({ tc: null, sc: null, cm: null, ln: null, pr: null, ad: null }), leap = some({ y: 2024, g: Array.from({ length: 366 }, () => [1, 2]) })
  for (const color of Object.keys(G.COLORS)) for (const light of [false, true]) for (const shape of shapes) for (const L of ['ja', 'en']) for (const d of [none, huge, leap]) for (const t of texts(d, L, { color, light, shape, hero: 'lines', blur: true })) assert.ok(!/undefined|null|NaN/.test(t), t)
  assert.ok(texts(huge, 'ja', { hero: 'lines' }).includes('万行以上を追加')); assert.ok(texts(huge, 'en', { hero: 'lines' }).includes('million+ lines added')); assert.ok(texts(huge, 'en').includes('3.5M+')); assert.ok(texts(some({ lo: 8 }), 'en', { hero: 'lines' }).includes('or more lines added')); assert.ok(texts(leap, 'en').includes('2024'))
})
test('日本語と英語の言葉が、同じ項目を持つ', () => { const f = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? f(v, p + k + '.') : [p + k])).sort(); assert.deepEqual(f(win.Text.ja), f(win.Text.en)); for (const k of ['how', 'keep', 'facts', 'h1']) assert.equal(win.Text.ja[k].length, win.Text.en[k].length, k) })
test('週ごとの表示からは、休んだ日が分からない', () => {
  const g = R.blur(year(i => i !== 100).g, 2026), off = 4; for (let i = 1; i < 361; i++) if ((i + off) % 7) assert.deepEqual([...g[i]], [...g[i - 1]], String(i)); assert.equal(g[364], null)
})
test('ありえない日付と、連続が日数を超える数字を捨てる', () => { for (const x of [{ tf: '2026-02-31' }, { tt: '2025-03-01' }, { ad: 3, sk: 9 }]) assert.equal(R.parse('#d=' + encode({ ...ok, ...x })), null, JSON.stringify(x)) })

test('読めない物があった数字には、画像でも「以上」を付ける', () => {
  const d = some({ lo: 1 | 2 | 16, tc: 1e9 }); assert.equal(R.lead(d), 'days'); assert.ok(texts(d, 'ja', { hero: 'tokens' }).join('|').includes('億以上のトークン')); assert.ok(texts(d, 'en', { hero: 'tokens' }).join('|').includes('billion+ tokens')); assert.ok(texts(d, 'ja', { hero: 'days' }).join('|').includes('日以上'))
  for (const lo of [-1, 32, 1.5, '1']) assert.equal(R.parse('#d=' + encode({ ...ok, lo })), null)
})
test('どの色・どの地でも、文字が読める明るさの差がある', () => {
  const lum = s => { const [r, g, b] = [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b }, gap = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
  for (const k of Object.keys(G.COLORS)) {
    for (const light of [false, true]) { const P = G.theme(k, light); assert.ok(gap(P.ink, P.paper) >= 7, k); assert.ok(gap(P.sub, P.paper) >= 4.5, k + light); assert.ok(gap(P.hero, P.paper) >= 3, k + light) }
    const A = G.around(k); for (const g of [A.paper, A.desk]) for (const t of [A.ink, A.sub, A.pri]) assert.ok(gap(t, g) >= 4.5, k + t + g)
    assert.ok(gap(A.pri, '#0c0c0c') >= 4.5, k)
  }
})

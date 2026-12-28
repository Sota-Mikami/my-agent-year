// 数字の検査と単位。画像は ring.js が描く。通信はしない。
(() => {
  const INT = ['tc', 'tx', 'to', 'tr', 'sc', 'sx', 'cm', 'ln', 'pr', 'pm', 'ad', 'sk', 'td'], DAY = /^20\d\d-\d\d-\d\d$/
  const dayCount = y => (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365)
  // URL から来た物は信用しない。決めた形の数字だけを取り出し、外れた物があれば全部捨てる
  function parse(hash) {
    try {
      const m = /^#d=([\w-]{1,4000})$/.exec(hash); if (!m) return null
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))
      if (o.v !== 1 || !Number.isInteger(o.y) || o.y < 2020 || o.y > 2099) return null
      const lo = o.lo ?? 0; if (!Number.isInteger(lo) || lo < 0 || lo > 31) return null
      const d = { y: o.y, lo }
      for (const k of INT) { const v = o[k] ?? null; if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1e15)) return null; d[k] = v }
      if (d.ad > 366 || d.sk > 366 || d.td > 366 || d.pm > d.pr) return null
      for (const k of ['tf', 'tt']) { const v = o[k] ?? null; if (v !== null && !(DAY.test(v) && v.startsWith(o.y + '-') && new Date(v + 'T00:00:00Z').toISOString().startsWith(v))) return null; d[k] = v }
      if (d.sk > d.ad || d.to > d.tc || d.tr > d.tc) return null
      if (typeof o.g !== 'string' || o.g.length !== dayCount(o.y) || !/^[a-yz]+$/.test(o.g)) return null
      d.g = [...o.g].map(c => (c === 'z' ? null : [Math.floor((c.charCodeAt(0) - 97) / 5), (c.charCodeAt(0) - 97) % 5]))
      // 残すのは検査した項目だけ。知らない項目は、このタブの中にも残さない
      const keep = { v: 1, y: d.y, lo, g: o.g }; for (const k of [...INT, 'tf', 'tt']) keep[k] = d[k]
      d.raw = '#d=' + btoa(JSON.stringify(keep)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      return finish(d)
    } catch { return null }
  }
  const finish = d => { d.tokens = d.tc === null && d.tx === null ? null : (d.tc || 0) + (d.tx || 0); d.sessions = d.sc === null && d.sx === null ? null : (d.sc || 0) + (d.sx || 0); return d }
  // 休んだ日が分からないように、7日ごとに同じ濃さにそろえる
  function blur(g, y) {
    const off = new Date(y, 0, 1).getDay(), out = g.slice(), sum = {}; g.forEach((v, i) => { if (!v) return; const k = Math.floor((i + off) / 7), s = (sum[k] ??= [0, 0, 0]); s[0] += v[0]; s[1] += v[1]; s[2]++ })
    return out.map((v, i) => { if (!v) return v; const s = sum[Math.floor((i + off) / 7)]; return [Math.ceil(s[0] / s[2]), Math.ceil(s[1] / s[2])] })
  }
  // 大きい数字を「数字」と「単位」に分ける
  function big(n, L) {
    if (n === null) return null
    const u = L === 'ja' ? [[1e12, '兆'], [1e8, '億'], [1e4, '万']] : [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
    if (n < 1e5) return [n.toLocaleString('en-US'), '']
    for (let i = 0; i < u.length; i++) if (n >= u[i][0]) {
      const x = n / u[i][0], s = x >= 100 ? Math.round(x) : Math.round(x * 10) / 10, lim = L === 'ja' ? 10000 : 1000
      if (s >= lim && i) return ['1', u[i - 1][1]]
      return [s.toLocaleString('en-US'), u[i][1]]
    }
    return [n.toLocaleString('en-US'), '']
  }
  // 人と見比べられるように、同じ数字をいつも同じ順に並べる。解釈や評価の言葉は載せない
  const KEYS = ['tokens', 'sessions', 'commits', 'lines', 'prs', 'days'], value = (d, k) => ({ tokens: d.tokens, sessions: d.sessions, commits: d.cm, lines: d.ln, prs: d.pr, days: d.ad })[k]
  // 読めない物があって、実際はもっと多いかもしれない数字（「以上」を付ける）
  const BIT = { tokens: 1, sessions: 2, commits: 4, lines: 8, days: 16 }, atLeast = (d, k) => !!(d.lo & BIT[k])
  const heroes = d => KEYS.filter(k => value(d, k))
  // 主役の初期値はトークン。読めない記録がある時と、記録のある日が AI を使った日の半分に届かない時は、トークンの合計が実際よりずっと小さいので、日数にする
  function lead(d, o = {}) {
    const h = heroes(d); if (h.includes(o.hero)) return o.hero
    return d.tokens && d.ad && (atLeast(d, 'tokens') || (d.td && d.td * 2 < d.ad)) ? 'days' : h[0] || KEYS.find(k => value(d, k) !== null)
  }
  window.Recap = { atLeast, blur, parse, finish, big, KEYS, dayCount, heroes, lead, value }
})()

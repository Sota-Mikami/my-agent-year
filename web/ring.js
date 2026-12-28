// 1周の円と、共有する画像（横長・正方形・縦長）を描く。通信はしない
(() => {
  const R = window.Recap, TAU = Math.PI * 2, SITE = 'my-agent-year.pages.dev'
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), seg = (t, a, b) => clamp((t - a) / (b - a)), lerp = (a, b, t) => a + (b - a) * t
  const io = t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), out = t => 1 - (1 - t) ** 4, back = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
  // 主役の色：[明るい地, 暗い地]。並び順は画面の順で、最初の白が最初の色
  const COLORS = { sumi: ['#141414', '#f5f5f3'], shu: ['#de3208', '#ff5226'], ai: ['#1f45f5', '#6a8bff'], mori: ['#00805a', '#2fd093'], momo: ['#d81b66', '#ff6aa3'] }
  // 選んだ色に染まる地と文字：[明るい地, 暗い地] のそれぞれに、地・文字・薄い文字。白（sumi）だけは白黒のまま
  const GROUND = {
    shu: [['#ffe9df', '#2a0d05', '#86594b'], ['#240a05', '#fff0e8', '#c99c8d']], ai: [['#e4eaff', '#0a1238', '#56618f'], ['#080f33', '#edf1ff', '#97a3d0']],
    mori: [['#dcf5e9', '#04241a', '#47705f'], ['#04211a', '#e9fff5', '#86b3a2']], momo: [['#ffe4ef', '#33091f', '#8a5069'], ['#2a0820', '#ffeef6', '#c895b0']],
    sumi: [['#ffffff', '#141414', '#6a6a6a'], ['#0c0c0c', '#f5f5f3', '#a6a6a3']]
  }
  const DARK = { ink: '#f5f5f3', sub: '#a6a6a3', paper: '#0c0c0c' }
  const theme = (k, light) => { const i = light ? 0 : 1, [paper, ink, sub] = GROUND[k][i]; return { paper, ink, sub, hero: COLORS[k][i] } }
  // 画像の周りの画面の色。画像を明るい地にしても、画面は暗いまま
  const lift = (s, t) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(s.slice(i, i + 2), 16), 255, t)).toString(16).padStart(2, '0')).join('')
  const around = k => { const P = theme(k); return { paper: P.paper, ink: P.ink, sub: P.sub, pri: P.hero, desk: lift(P.paper, .058), line: lift(P.paper, .13), edge: lift(P.paper, .31) } }
  const SHAPES = { wide: [1200, 675], square: [1080, 1080], tall: [1080, 1920] }
  // 活動の段階（0〜4）ごとの、線の長さと濃さ
  const LEN = [0, .18, .40, .68, 1], TONE = [0, .64, .78, .90, 1]

  // 年ごとの角度。月の境目を少し空ける
  const GAP = .011, years = new Map()
  function cal(y) {
    if (years.has(y)) return years.get(y)
    const days = R.dayCount(y), month = Array.from({ length: days }, (_, i) => new Date(y, 0, 1 + i).getMonth()), step = (TAU - GAP * 12) / days
    const o = { days, month, step, first: Array.from({ length: 12 }, (_, m) => month.indexOf(m)), ang: i => -Math.PI / 2 + GAP * (month[clamp(Math.floor(i), 0, days - 1)] + .5) + (i + .5) * step }
    years.set(y, o); return o
  }

  // ---- 文字
  const JP = (w, z) => `${w} ${z}px "Seed","Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif`, NUM = (w, z) => `${w} ${z}px "Bricolage",sans-serif`
  function draw(c, s, x, y, font, al, tr) {
    c.font = font; c.letterSpacing = tr + 'px'; const w = c.measureText(s).width - tr
    c.fillText(s, al === 'right' ? x - w : al === 'center' ? x - w / 2 : x, y); c.letterSpacing = '0px'; return w
  }
  const text = (c, s, x, y, w, z, al = 'left', tr = 0) => draw(c, s, x, y, JP(w, z), al, tr * z), num = (c, s, x, y, w, z, al = 'left', tr = -.022) => draw(c, s, x, y, NUM(w, z), al, tr * z)
  const numW = (c, s, w, z) => { c.font = NUM(w, z); c.letterSpacing = -.022 * z + 'px'; const m = c.measureText(s).width + .022 * z; c.letterSpacing = '0px'; return m }
  const fit = (c, s, w, z, max) => { c.font = JP(w, z); const m = c.measureText(s).width; return m > max ? z * max / m : z }

  // ---- 円。外側が AI Agent、内側が GitHub
  // q：y（年）g（日ごと）cx cy R、upto（ここまで引く）soft（伸びる幅）al gl（線の長さ）rot mid span（一部だけ描く）hot pri（触れた日）mon mz month（月）
  function dial(c, q, P = DARK) {
    const Y = cal(q.y), Rb = q.R * .7, gap = q.R * .012, al = q.al ?? q.R - Rb - gap, gl = q.gl ?? q.R * .125, hw = Y.step * .29, up = q.upto ?? Y.days + 30, rot = q.rot || 0, sp = q.span || Y.days
    const bar = (a, r1, r2, col, op) => {
      const w1 = Math.max(.32, r1 * hw), w2 = Math.max(.32, r2 * hw), cs = Math.cos(a), sn = Math.sin(a); c.globalAlpha = op; c.fillStyle = col; c.beginPath()
      c.moveTo(q.cx + cs * r1 - sn * w1, q.cy + sn * r1 + cs * w1); c.lineTo(q.cx + cs * r2 - sn * w2, q.cy + sn * r2 + cs * w2); c.lineTo(q.cx + cs * r2 + sn * w2, q.cy + sn * r2 - cs * w2); c.lineTo(q.cx + cs * r1 + sn * w1, q.cy + sn * r1 - cs * w1); c.fill()
    }
    for (let i = 0; i < Y.days; i++) {
      if (sp < Y.days && Math.abs(((i - q.mid) % Y.days + Y.days * 1.5) % Y.days - Y.days / 2) > sp) continue
      const v = q.g[i], a = Y.ang(i) + rot, k = clamp((up - i) / (q.soft || 1)), e = k < 1 ? back(k) : 1, on = v && k > 0, me = q.hot === i, dim = q.hot != null && !me ? .34 : 1
      if (!on || !v[1]) bar(a, Rb + gap, Rb + gap + Math.max(1, q.R * .006), me ? q.pri : P.ink, me ? 1 : (on ? .42 : .2) * dim)
      else bar(a, Rb + gap, Rb + gap + al * LEN[v[1]] * e, me ? q.pri : P.ink, me ? 1 : TONE[v[1]] * dim)
      if (on && v[0]) bar(a, Rb - gap, Rb - gap - gl * LEN[v[0]] * e, P.ink, (.22 + .2 * TONE[v[0]]) * dim)
    }
    c.globalAlpha = 1
    if (q.mon) {
      const r = Rb - gap - gl - q.mz * 1.1; c.fillStyle = P.sub; c.textBaseline = 'middle'; c.globalAlpha = q.mon
      for (const m of [0, 3, 6, 9]) { const a = Y.ang(Y.first[m] + 14) + rot, s = q.month(m); num(c, s, q.cx + Math.cos(a) * r, q.cy + Math.sin(a) * r, 600, s.length > 2 ? q.mz * .84 : q.mz, 'center', 0) }
      c.textBaseline = 'alphabetic'; c.globalAlpha = 1
    }
  }
  // 数字を足し上げて見せる。t=1 で本当の値
  function rising(n, t, L) {
    const [a, u] = R.big(n, L); if (t >= 1) return [a, u]
    const d = (a.split('.')[1] || '').length; return [(parseFloat(a.replace(/,/g, '')) * out(t)).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), u]
  }
  // ---- 共有する画像。寸法は x, y（文字の下端）, 大きさ, 最大の幅
  const SPEC = {
    wide: { ring: [852, 338, 312], month: 22, title: [56, 76, 30], hero: [50, 314, 248, 430], unit: [56, 374, 48, 430], stat: [56, 454, 38, 20], grid: [150, 80, 3], url: [56, 634, 30, 'left'], year: 62 },
    square: { ring: [540, 490, 380], month: 26, title: [56, 86, 34], hero: [540, 532, 200, 268], unit: [540, 586, 40, 250], stat: [56, 932, 48, 24], grid: [200, 0, 5], url: [56, 1040, 36, 'left'] },
    tall: { ring: [540, 690, 440], month: 32, title: [84, 206, 48], hero: [74, 1386, 290, 880], unit: [84, 1464, 64, 880], stat: [84, 1568, 58, 30], grid: [310, 112, 3], url: [84, 1814, 48, 'left'], year: 100 }
  }
  // o：d（数字）L T shape hero color light（明るい地） name off blur、t（0〜1。1で完成）
  function card(c, o, t = 1) {
    const S = SPEC[o.shape], { d, L, T } = o, P = theme(o.color, o.light), sq = o.shape === 'square', [w, h] = SHAPES[o.shape], g = o.blur ? R.blur(d.g, d.y) : d.g, off = o.off || [], k = R.lead(d, o), days = cal(d.y).days, [cx, cy, rad] = S.ring
    c.fillStyle = P.paper; c.fillRect(0, 0, w, h)
    dial(c, { y: d.y, g, cx, cy, R: rad, upto: days * io(seg(t, 0, .52)) + (t >= .52 ? 30 : 0), soft: 14, mon: seg(t, .3, .5), mz: S.month, month: T.month }, P)
    c.fillStyle = P.ink; text(c, T.title, S.title[0], S.title[1], 700, S.title[2], 'left', -.02)
    // 主役の数字
    if (k) {
      const v = R.value(d, k), plus = R.atLeast(d, k), [full] = R.big(v, L), [n, u] = rising(v, seg(t, .3, .8), L); let [x, y, z, max] = S.hero; const m = numW(c, full, 800, z); if (m > max) z *= max / m
      if (full.includes(',')) y -= z * .09; c.globalAlpha = seg(t, .28, .36); c.fillStyle = P.hero; num(c, n, x, y, 800, z, sq ? 'center' : 'left')
      const s = T.unit(k, u, full, plus); c.fillStyle = P.ink; text(c, s, S.unit[0], S.unit[1], 700, fit(c, s, 700, S.unit[2], S.unit[3]), sq ? 'center' : 'left', -.015); c.globalAlpha = 1
    }
    // 円の中の年と名前
    c.globalAlpha = seg(t, .4, .6)
    if (sq) {
      c.fillStyle = P.ink; const m = num(c, d.y + '', 1024, 86, 800, 38, 'right'); if (o.name) text(c, o.name, 1024 - m - 20, 86, 700, fit(c, o.name, 700, 30, 360), 'right')
    } else {
      const Y = cy + S.year * (o.name ? .5 : .35)
      if (o.name) { c.fillStyle = P.ink; text(c, o.name, cx, Y, 700, fit(c, o.name, 700, S.year * .66, rad * .68), 'center'); c.fillStyle = P.sub; num(c, d.y + '', cx, Y - S.year * .78, 700, S.year * .4, 'center', 0) } else { c.fillStyle = P.ink; num(c, d.y + '', cx, Y, 800, S.year, 'center') }
    }
    // ほかの数字。いつも同じ順に並べる
    R.KEYS.filter(x => x !== k && R.value(d, x) !== null && !off.includes(x)).forEach((x, i) => {
      const [sx, sy, z, lz] = S.stat, [dx, dy, col] = S.grid, e = out(seg(t, .56 + i * .06, .8 + i * .06)), X = sx + (i % col) * dx, Y = sy + Math.floor(i / col) * dy + (1 - e) * z * .3, [n, u0] = R.big(R.value(d, x), L), u = u0 + (R.atLeast(d, x) ? T.plus : ''), latin = /^[\x20-\x7e]*$/.test(u)
      c.globalAlpha = e; c.fillStyle = P.ink; let q = z; const full = numW(c, n + (latin ? u : ''), 700, z) + (latin ? 0 : u.length * z * .62 + z * .06); if (full > dx - 22) q = z * (dx - 22) / full
      const m = num(c, latin ? n + u : n, X, Y, 700, q); if (!latin) text(c, u, X + m + q * .06, Y, 700, q * .62)
      c.fillStyle = P.sub; text(c, T.label[x], X, Y + lz * 1.45, 400, fit(c, T.label[x], 400, lz, dx - 8))
    })
    c.globalAlpha = 1; c.fillStyle = P.sub; text(c, SITE, S.url[0], S.url[1], 400, S.url[2], S.url[3])
  }
  window.Ring = { SHAPES, SPEC, COLORS, DARK, theme, around, SITE, cal, dial, card, rising, text, num, numW, fit, NUM, clamp, seg, lerp, io, out, back, TAU }
})()

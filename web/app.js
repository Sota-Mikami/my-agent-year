(() => {
  const R = window.Recap, G = window.Ring, { clamp, seg, lerp, io, out, back, TAU } = G
  const VER = '1.0.0', PKG = `my-agent-year@${VER}`, CMD = `cd ~ && npx ${PKG}`, URL_ = 'https://my-agent-year.pages.dev', SRC = 'https://github.com/Sota-Mikami/my-agent-year', BUG = SRC + '/issues/new/choose'
  const root = document.getElementById('app'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches, narrow = matchMedia('(max-width:860px)'), PASTE = /mac/i.test(navigator.platform) ? '⌘V' : 'Ctrl+V'
  let L = /^ja/i.test(navigator.language) ? 'ja' : 'en', T = window.Text[L], data = null, mine = null, demo = false, bad = false

  // ---- 部品
  const h = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v) } e.append(...kids.flat(2).filter(x => x !== null && x !== undefined && x !== false)); return e }
  const link = (href, cls, ...kids) => h('a', { href, class: cls, target: '_blank', rel: 'noopener noreferrer' }, ...kids)
  let ends = [] // 画面を替える時に止める物
  const every = fn => { let id, on = true; const f = t => { if (!on) return; fn(t); id = requestAnimationFrame(f) }; id = requestAnimationFrame(f); const stop = () => { on = false; cancelAnimationFrame(id) }; ends.push(stop); return stop }
  const timed = fn => { let t0 = null; return every(t => fn((t - (t0 ??= t)) / 1000)) }
  const watch = (t, type, fn) => { t.addEventListener(type, fn); ends.push(() => t.removeEventListener(type, fn)) }
  const observe = (o, e) => { o.observe(e); ends.push(() => o.disconnect()) }
  const canvas = (cv, w, H) => { const k = Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), Q = Math.round(H * k); if (cv.width !== W || cv.height !== Q) { cv.width = W; cv.height = Q } const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); return c }
  const say = document.body.appendChild(h('div', { class: 'toast', role: 'status' })); let sayT
  const toast = s => { say.textContent = s; say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 4200) }
  const copy = async s => { try { await navigator.clipboard.writeText(s); return true } catch { return false } }
  const lang = () => h('button', { class: 'link', lang: L === 'ja' ? 'en' : 'ja', onclick: () => { L = L === 'ja' ? 'en' : 'ja'; T = window.Text[L]; draw(true) } }, T.lang)
  const cap = s => s[0].toUpperCase() + s.slice(1)
  const pressed = (list, on) => list.forEach(([k, b]) => b.setAttribute('aria-pressed', String(on(k))))

  // ---- 見本の人。全員が架空
  const YEAR = 2026, DAYS = G.cal(YEAR).days
  function person(seed, name, n, shape) {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    const g = Array.from({ length: DAYS }, (_, i) => { const p = shape(i, new Date(YEAR, 0, 1 + i).getDay() % 6 === 0), ai = r() < p; return [r() < (ai ? .72 : .1) * (p ? 1 : 0) ? clamp(1 + Math.floor(r() * 4 * (.5 + p / 2)), 1, 4) : 0, ai ? clamp(1 + Math.floor(r() * 4 * (.45 + p * .75)), 1, 4) : 0] })
    return { ...R.finish({ y: YEAR, tc: n[0], tx: null, to: null, tr: null, sc: n[1], sx: null, cm: n[2], ln: n[3], lo: 0, pr: n[4], pm: null, ad: g.filter(x => x[1]).length, sk: null, td: null, g }), who: name }
  }
  const bell = (i, mid, w) => Math.exp(-(((i - mid) / w) ** 2))
  const PEOPLE = {
    main: person(97, '', [21600000000, 2880, 4120, 902000, 530], i => .5 + .45 * Math.sin(i / 21)),
    hero: person(11, '', [1240000000, 412, 640, 48200, 57], (i, off) => (off ? .22 : .45) + .42 * Math.sin(Math.PI * clamp((i - 30) / 330)) ** 2 + (i > 300 ? .12 : 0)),
    four: [
      person(5, 'aoi', [9820000000, 1310, 2204, 310400, 288], (i, off) => (off ? .05 : .82)),
      person(23, 'ren', [86000000, 71, 40, 6200, 3], (i, off) => (i < 276 ? 0 : off ? .55 : .14)),
      person(131, 'yui', [5210000000, 790, 1043, 132000, 96], i => .12 + .8 * bell(i, 90, 38) + .75 * bell(i, 290, 30)),
      person(71, 'mio', [760000000, 220, 318, 21900, 12], (i, off) => (i > 190 && i < 250 ? 0 : off ? .85 : .12))
    ]
  }

  // ---- 円の上に触れた日
  const dayAt = (y, x, dy) => { const a = ((Math.atan2(dy, x) + Math.PI / 2) % TAU + TAU) % TAU, Y = G.cal(y); let b = 0; for (let i = 0, v = 9; i < Y.days; i++) { const d = Math.abs(Y.ang(i) + Math.PI / 2 - a); if (d < v) { v = d; b = i } } return b }
  const pips = (c, x, y, n, z) => { for (let i = 0; i < 4; i++) { c.globalAlpha = i < n ? 1 : .16; c.fillStyle = G.DARK.ink; c.fillRect(x + i * z * .42, y - z * .8, z * .2, z * .86) } c.globalAlpha = 1 }

  // ---- 最初の画面の円。画面いっぱいまで大きく描く
  function heroRing(box, body, d) {
    const cv = box.querySelector('canvas'), t0 = performance.now(), LEN = [0, .26, .48, .74, 1], P = G.DARK, pri = G.COLORS.shu[1], step = TAU / DAYS; let hot = null, dirty = true, seen = true, q
    const place = () => {
      const w = box.clientWidth, H = box.clientHeight; dirty = true
      if (w <= 1000) { const u = Math.min(w, 620), r = u * .46, al = u * .2; box.style.setProperty('--ring', (r + al) * 2 + 24 + 'px'); q = { w, H: box.clientHeight, cx: w * (w < 621 ? .56 : .5), cy: body.offsetTop + body.offsetHeight + 20 + r + al, r, al, gl: u * .13 }; return }
      const u = Math.min(H, w / 1.55, (w * .775 - body.offsetLeft - 480) / .515); q = { w, H, cx: w * .775, cy: H * .55, r: u * .35, al: u * .165, gl: u * .11 }
    }
    place(); const ro = new ResizeObserver(place); observe(ro, box); ro.observe(body); observe(new IntersectionObserver(([e]) => { seen = e.isIntersecting }), box)
    box.addEventListener('pointermove', e => { const b = box.getBoundingClientRect(), x = e.clientX - b.left - q.cx, y = e.clientY - b.top - q.cy, m = Math.hypot(x, y), n = m > q.r - q.gl * 1.3 && m < q.r + q.al * 1.15 && !e.target.closest('button,a') ? Math.floor(((Math.atan2(y, x) + Math.PI / 2 + TAU * 3) % TAU) / TAU * DAYS) : null; if (n !== hot) { hot = n; dirty = true } })
    box.addEventListener('pointerleave', () => { hot = null; dirty = true })
    every(now => {
      const t = calm ? 9 : (now - t0) / 1000; if (!seen || (!dirty && t > 4)) return; dirty = t < 4
      const c = canvas(cv, q.w, q.H), lw = Math.max(.7, q.r * step * .6), gap = lw * .5 + 1, up = (DAYS + 11) * io(seg(t, .1, 2.6)), H = t > 2.7 ? hot : null; c.clearRect(0, 0, q.w, q.H); c.lineWidth = lw
      const line = (cs, sn, a, b, col, al) => { c.strokeStyle = col; c.globalAlpha = al; c.beginPath(); c.moveTo(q.cx + cs * a, q.cy + sn * a); c.lineTo(q.cx + cs * b, q.cy + sn * b); c.stroke() }
      for (let i = 0; i < DAYS; i++) {
        const v = d.g[i], a = -Math.PI / 2 + (i + .5) * step, cs = Math.cos(a), sn = Math.sin(a), k = clamp((up - i) / 10), e = k < 1 ? back(k) : 1, me = H === i, dim = H !== null && !me ? .28 : 1
        if (k <= 0 || !v[1]) line(cs, sn, q.r + gap, q.r + gap + Math.max(1.5, q.al * .025), me ? pri : P.ink, me ? 1 : (k > 0 ? .45 : .22) * dim); else line(cs, sn, q.r + gap, q.r + gap + q.al * LEN[v[1]] * e, me ? pri : P.ink, dim)
        if (k > 0 && v[0]) line(cs, sn, q.r - gap, q.r - gap - q.gl * LEN[v[0]] * e, P.gh, dim)
      }
      c.globalAlpha = 1; c.fillStyle = P.ink
      if (H === null) { c.font = `900 ${q.r * .37}px "Archivo",sans-serif`; c.textAlign = 'center'; c.fillText(YEAR, q.cx, q.cy + q.r * .13); c.textAlign = 'left' }
      else { const z = Math.max(13, q.r * .055); G.text(c, T.md(new Date(YEAR, 0, 1 + H)), q.cx, q.cy - z * .3, 800, q.r * .19, 'center'); [[T.ag, d.g[H][1]], [T.gh, d.g[H][0]]].forEach(([s, n], i) => { const y = q.cy + z * (1.7 + i * 1.7); c.fillStyle = P.ink; G.text(c, s, q.cx - z * 3.1, y, 700, z); pips(c, q.cx + z * 2.1, y, n, z) }) }
    })
  }
  // ---- 来年の空の円。なぞると線が伸びる
  function nextRing(box, y) {
    const cv = box.querySelector('canvas'), Y = G.cal(y), v = new Float32Array(Y.days), to = new Float32Array(Y.days); let last = null, seen = false, busy = true, w0 = 0
    observe(new IntersectionObserver(([e]) => { seen = e.isIntersecting }), box)
    box.addEventListener('pointermove', e => {
      const b = box.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, m = Math.hypot(x, dy) / (b.width / 2); if (m < .5 || m > 1.04) { last = null; return }
      const d = dayAt(y, x, dy), a = last !== null && Math.abs(d - last) < 40 ? last : d; for (let i = Math.min(a, d); i <= Math.max(a, d); i++) for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < Y.days) to[i + k] = Math.max(to[i + k], (.45 + .55 * Math.abs(Math.sin((i + k) * 1.7) * Math.cos((i + k) * .31))) * (1 - Math.abs(k) * .28))
      last = d; busy = true
    }); box.addEventListener('pointerleave', () => { last = null })
    every(() => {
      const w = box.clientWidth; if (!seen || !w || (!busy && w === w0)) return; w0 = w; busy = false
      const c = canvas(cv, w, w), x = w / 2, r = x - 2, rb = r * .7, gap = r * .012, al = r - rb - gap; c.clearRect(0, 0, w, w); c.lineWidth = rb * Y.step * .58
      for (let i = 0; i < Y.days; i++) { const e = to[i] - v[i]; if (Math.abs(e) > .002) { v[i] += e * .16; busy = true } const a = Y.ang(i), cs = Math.cos(a), sn = Math.sin(a), p = rb + gap, s = p + Math.max(r * .007, al * v[i]); c.strokeStyle = v[i] > .02 ? G.COLORS.shu[1] : '#5e5e5c'; c.beginPath(); c.moveTo(x + cs * p, x + sn * p); c.lineTo(x + cs * s, x + sn * s); c.stroke() }
      c.fillStyle = G.DARK.ink; c.font = `900 ${w * .13}px "Archivo",sans-serif`; c.textAlign = 'center'; c.fillText(y, x, x + w * .047); c.textAlign = 'left'
    })
  }

  // ---- 画像を canvas に描く
  const paint = (cv, o, t = 1, k = 0) => { const [w, H] = G.SHAPES[o.shape], s = k || Math.max(200, cv.clientWidth || w) * Math.min(2, devicePixelRatio || 1) / w, W = Math.round(w * s), Q = Math.round(H * s); if (cv.width !== W || cv.height !== Q) { cv.width = W; cv.height = Q } const c = cv.getContext('2d'); c.setTransform(s, 0, 0, s, 0, 0); G.card(c, { L, T, ...o }, t) }
  // 主役の数字の一覧
  function picks(o, change) {
    const box = h('div', { class: 'pick', role: 'group', 'aria-label': T.big }), list = R.heroes(o.d).map(k => [k, h('button', { 'data-hero': k, onclick: e => { o.hero = k; box.sync(); if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: e.currentTarget.offsetLeft - box.offsetLeft - 60, behavior: calm ? 'auto' : 'smooth' }); change('hero') } }, h('span', {}, cap(T.label[k])), h('b', {}, R.big(R.value(o.d, k), L).join('') + (R.atLeast(o.d, k) ? T.plus : '')))])
    box.append(...list.map(x => x[1])); box.sync = () => { pressed(list, k => k === R.lead(o.d, o)); for (const [k, b] of list) b.classList.toggle('off', !!o.off?.includes(k) && k !== R.lead(o.d, o)) }; box.sync(); return box
  }
  // 画面を、選んだ色に染める
  const dye = (e, k) => { for (const [n, v] of Object.entries(G.around(k))) e.style.setProperty('--' + n, v) }
  // 色と背景
  function swatches(o, change) {
    const list = Object.keys(G.COLORS).map(k => [k, h('button', { 'data-color': k, onclick: () => { o.color = k; sync(); change('color') } }, h('i'))]), inv = h('button', { class: 'inv', 'data-light': '', onclick: () => { o.light = !o.light; sync(); change('color') } }, h('i'))
    const sync = () => { pressed(list, k => k === o.color); for (const [k, b] of list) { const n = [].concat(T.colors[k]); b.firstChild.style.background = G.COLORS[k][o.light ? 0 : 1]; b.title = n[o.light ? 1 : 0] || n[0]; b.setAttribute('aria-label', b.title) } inv.firstChild.style.background = `linear-gradient(135deg, ${G.theme(o.color).paper} 50%, ${G.theme(o.color, true).paper} 50%)`; inv.title = o.light ? T.toBlack : T.toWhite; inv.setAttribute('aria-label', inv.title) }
    sync(); return h('div', { class: 'sw', role: 'group', 'aria-label': T.color }, list.map(x => x[1]), inv)
  }

  // ---- 最初のページ
  function landing() {
    const play = () => { data = PEOPLE.main; demo = true; Object.assign(tried, fresh()); film() }
    const send = async () => { if (navigator.share) { try { await navigator.share({ title: T.brand, text: CMD, url: URL_ }) } catch {} return } toast(await copy(`${CMD}\n${URL_}`) ? T.sent : T.nosend) }
    const cmd = () => { const a = h('span', {}, T.copy), code = h('code', {}, CMD), b = h('button', { class: 'cmd', 'aria-label': T.copyCmd, onclick: async () => { if (!await copy(CMD)) { getSelection().selectAllChildren(code); return toast(T.nocopy) } a.textContent = T.copied; toast(T.copied); setTimeout(() => (a.textContent = T.copy), 2600) } }, code, a); return b }
    const start = () => (touch ? [h('div', { class: 'two' }, h('button', { class: 'btn p', onclick: play }, T.see), h('button', { class: 'btn s', onclick: send }, T.send))] : [cmd(), h('p', { class: 'fine' }, T.fine)])
    const source = link(SRC, 'src', T.src), body = h('div', { class: 'say' }, bad && h('p', { class: 'bad', role: 'alert' }, T.bad), h('h1', {}, T.h1.map(x => h('span', {}, x))), h('p', { class: 'lead' }, touch && narrow.matches ? T.leadS : T.lead.map(x => h('span', {}, x))), h('div', { class: 'act' }, start(), !touch && source))
    const hero = h('div', { class: 'hero' }, h('canvas', { role: 'img', 'aria-label': T.ringAlt }), body)
    const o = { d: PEOPLE.main, shape: 'wide', hero: 'tokens', color: 'sumi' }, big = h('canvas', { width: 1200, height: 675, role: 'img', 'aria-label': T.sampleAlt }); let stop
    const pk = picks(o, () => { stop?.(); if (calm) return paint(big, o); stop = timed(s => { const t = .5 + s / 2.6; paint(big, o, Math.min(1, t)); if (t >= 1) stop() }) }), sw = swatches(o, () => { dye(make, o.color); paint(big, o) }), make = h('section', { class: 'make' }, h('h2', {}, T.h2a), h('p', { class: 'desc' }, T.p2a), h('div', { class: 'in' }, h('div', { class: 'shot' }, big), h('div', {}, pk, sw)))
    const mini = ['tall', 'square', 'wide'].map(shape => h('canvas', { class: shape, 'aria-hidden': 'true' })), four = PEOPLE.four.map(() => h('canvas', { width: 1200, height: 675, role: 'img', 'aria-label': T.sampleAlt })), heads = ['tokens', 'days', 'commits', 'sessions']
    const redraw = () => { paint(big, o); mini.forEach(c => paint(c, { ...o, hero: 'tokens', color: 'sumi', light: false, shape: c.className })); four.forEach((c, i) => paint(c, { d: PEOPLE.four[i], shape: 'wide', hero: heads[i], color: ['shu', 'ai', 'mori', 'momo'][i], name: PEOPLE.four[i].who })) }
    const sum = ['tokens', 'sessions', 'commits', 'lines', 'prs'].map(k => h('div', {}, h('span', {}, cap(T.label[k])), h('span', {}, R.big(R.value(o.d, k), L).join(''))))
    const how = [h('code', {}, CMD), h('div', { class: 'sum' }, sum), h('div', { class: 'mini' }, mini)], ring = h('div', { class: 'dial' }, h('canvas', { role: 'img', 'aria-label': T.nextAlt })), ask = h('button', { class: 'link on', onclick: async () => toast(await copy(T.prompt(PKG)) ? T.copied : T.nocopy) }, T.askB)
    root.replaceChildren(h('main', { class: 'lp' }, h('header', { class: mine ? 'top tight' : 'top' }, h('b', {}, T.brand), h('div', {}, mine && h('button', { class: 'link', 'data-mine': '', onclick: home }, T.back), !touch && h('button', { class: 'link', onclick: play }, T.play), lang())), hero, touch && h('div', { class: 'under' }, h('p', { class: 'fine' }, T.finePc), source),
      make,
      h('section', {}, h('h2', {}, T.h2b), h('div', { class: 'three' }, T.how.map(([a, b], i) => h('div', {}, h('div', { class: 'pic' }, how[i]), h('h3', {}, a), h('p', {}, b)))), h('details', {}, h('summary', {}, T.ask), h('p', {}, T.prompt(PKG)), h('p', {}, T.askN), ask)),
      h('section', { class: 'join' }, h('h2', {}, T.h2c), h('p', { class: 'desc' }, T.p2c), h('div', { class: 'four' }, four.map(c => h('div', { class: 'shot' }, c)))),
      h('section', { class: 'join' }, h('h2', {}, T.h2d), h('div', { class: 'three' }, T.keep.map(([a, b]) => h('div', {}, h('h3', {}, a), h('p', {}, b)))), h('details', {}, h('summary', {}, T.more), h('ul', {}, T.facts.map(x => h('li', {}, x))))),
      h('section', { class: 'next' }, h('h2', {}, T.next(YEAR + 1)), h('p', { class: 'desc' }, T.drag), ring, h('div', { class: 'act' }, start())),
      h('footer', {}, h('span', {}, T.legal), h('span', {}, link(BUG, '', T.bug), ' ', link(SRC, '', 'GitHub')))))
    dye(make, o.color); document.body.className = ''; heroRing(hero, body, PEOPLE.hero); nextRing(ring, YEAR + 1); redraw(); watch(window, 'resize', redraw)
  }

  // ---- 再生：1月1日から線をたどり、引いて1周になり、そのまま共有する画像に入る
  // 待たせないために、全部で約8秒。脇役の数字は最後の画像にも出るので短く、主役だけ長く見せる
  const RIDE = 3, PULL = .8, EACH = .5, HERO = 1.3
  function film() {
    clear(); const d = data, opt = choice(), Y = G.cal(d.y), P = G.theme(opt.color), cv = h('canvas', { 'aria-hidden': 'true' }), left = h('i'), done = () => { clear(); share(true) }; if (calm) return share()
    root.replaceChildren(h('div', { class: 'film' }, cv, h('div', { class: 'left', 'aria-hidden': 'true' }, left), h('button', { class: 'link', onclick: done }, T.bye))); dye(root.firstChild, opt.color); document.body.className = 'full'; watch(window, 'keydown', e => { if (e.key === 'Escape') done() })
    let n = 0; const sum = d.g.map(v => (n += v && v[1] ? 1 : 0)), lead = R.lead(d), keys = [...['days', 'sessions', 'commits', 'lines', 'prs', 'tokens'].filter(k => k !== lead && R.value(d, k)), lead].filter(Boolean), t1 = RIDE, t2 = t1 + PULL, minor = Math.max(0, keys.length - 1), t3 = t2 + minor * EACH + (keys.length ? HERO : 0), t4 = t3 + .7
    const frame = t => {
      const w = innerWidth, H = innerHeight, m = w < 700, c = canvas(cv, w, H); c.fillStyle = P.paper; c.fillRect(0, 0, w, H)
      const r1 = Math.max(w * (m ? 2.3 : 1.45), H * 1.3), r2 = Math.min(w * .5 - (m ? 14 : 40), H * .43), p = clamp(t / t1), day = clamp(Y.days * (p < .1 ? p * p * 5 : p > .9 ? 1 - (1 - p) ** 2 * 5 : .05 + (p - .1) * 1.125), 0, Y.days), i = Math.min(Y.days - 1, Math.floor(day)), z = io(seg(t, t1 - .1, t2)), r = Math.exp(lerp(Math.log(r1), Math.log(r2), z)), top = lerp(H * (m ? .56 : .63), H * .5 - r2 * .7, z), al = H * (m ? .2 : .27), gl = H * .085, into = io(seg(t, t3, t4))
      const q = { y: d.y, g: d.g, cx: w / 2, cy: top + r * .7, R: r, rot: lerp(-Y.ang(Math.min(Y.days - 1, day)) - Math.PI / 2, -TAU, z), upto: day + (t > t1 ? 30 : 0), soft: t > t1 ? 1 : 2.4, mid: day, span: z > 0 ? Y.days : w / (r * .7 * Y.step) * .62 + 8, al: lerp(al, r * .288, z), gl: lerp(gl, r * .125, z), month: T.month }
      if (into) { const b = cardBox(), s = b.w / G.SHAPES[b.shape][0], [x, y, R2] = G.SPEC[b.shape].ring; q.cx = lerp(q.cx, b.x + x * s, into); q.cy = lerp(q.cy, b.y + y * s, into); q.R = lerp(q.R, R2 * s, into); q.al = q.R * .288; q.gl = q.R * .125; q.mz = G.SPEC[b.shape].month * s; q.mon = seg(into, .7, 1) }
      G.dial(c, q, P)
      const a = seg(t, .1, .5) * (1 - seg(t, t1 - .1, t1 + .35))
      if (a > 0) { // 今いる月と、AI を使った日の数
        const mz = m ? 96 : Math.min(150, H * .17), s = T.month(Y.month[i]), y = top - al - (m ? 34 : H * .055), z2 = mz * .5, y2 = top + gl + (m ? 92 : H * .125); c.globalAlpha = a; c.fillStyle = P.ink
        const W = G.numW(c, s, 800, mz), u = T.mon ? mz * .42 : 0, x = w / 2 - (W + u) / 2; G.num(c, s, x, y, 800, mz); if (u) G.text(c, T.mon, x + W + 6, y, 700, u)
        const W2 = G.numW(c, sum[i] + '', 800, z2), u2 = T.day ? z2 * .5 : 0, x2 = w / 2 - (W2 + u2) / 2; G.num(c, sum[i] + '', x2, y2, 800, z2); if (u2) G.text(c, T.day, x2 + W2 + 4, y2, 700, z2 * .48); c.fillStyle = P.sub; G.text(c, T.label.days, w / 2, y2 + (m ? 28 : 34), 400, m ? 14 : 16, 'center'); c.globalAlpha = 1
      }
      if (keys.length && t > t2 - .2 && into < 1) { // 数字を1つずつ。最後が主役
        const j = clamp(Math.floor((t - t2) / EACH), 0, minor), k = keys[j], last = j === minor, tt = (t - t2 - j * EACH) / (last ? HERO : EACH), plus = R.atLeast(d, k), [full] = R.big(R.value(d, k), L), [s, u] = G.rising(R.value(d, k), seg(tt, 0, last ? .6 : .5), L), max = r2 * .84
        let nz = r2 * .36; const W = G.numW(c, full, 800, nz); if (W > max) nz *= max / W
        const y = H / 2 + nz * .22 + (1 - out(seg(tt, 0, .3))) * 14, word = T.unit(k, u, full, plus); c.globalAlpha = clamp(seg(tt, 0, .16) * (last ? 1 - into * 1.6 : 1 - seg(tt, .86, 1))); c.fillStyle = last ? P.hero : P.ink; G.num(c, s, w / 2, y, 800, nz, 'center'); c.fillStyle = P.ink; G.text(c, word, w / 2, y + r2 * .16, 700, G.fit(c, word, 700, r2 * .092, max), 'center'); c.globalAlpha = 1
      }
    }
    timed(t => { frame(Math.min(t, t4)); left.style.transform = `scaleX(${Math.min(1, t / t4)})`; if (t >= t4) done() })
  }

  // ---- 共有する画面
  let sideH = 330
  const cardBox = () => { const m = narrow.matches, shape = m ? 'tall' : 'wide', b = m ? { y: 52, w: innerWidth, h: innerHeight - 52 - sideH } : { y: 40, w: innerWidth - 356, h: innerHeight - 40 }, [w, H] = G.SHAPES[shape], p = m ? 14 : 48, k = Math.min((b.w - p * 2) / w, (b.h - p * 2) / H); return { shape, w: w * k, x: (b.w - w * k) / 2, y: b.y + (b.h - H * k) / 2 } }
  // 選んだ色や名前。見本で試した物は、自分の画像に持ち込まない
  const fresh = () => ({ shape: null, hero: null, color: 'sumi', light: false, name: '', off: [], blur: false, made: '' }), own = fresh(), tried = fresh(), choice = () => (demo ? tried : own)
  function share(enter) {
    const o = choice(), d = data; o.d = d; o.shape ||= narrow.matches ? 'tall' : 'wide'
    const cv = h('canvas', { role: 'img', 'aria-label': T.imgAlt }), card = h('div', { class: 'card' }, cv), stage = h('div', { class: 'stage' }, h('header', { class: 'top tight' }, h('button', { class: 'logo', title: T.top, onclick: top }, T.brand), h('div', {}, h('button', { class: 'link', onclick: film }, T.again), lang())), card)
    let stop = null, busy = false; const still = () => { stop?.(); stop = null; paint(cv, o) }, play = from => { stop?.(); if (calm) return still(); stop = timed(s => { const t = from + s / 3; paint(cv, o, Math.min(1, t)); if (t >= 1) { stop(); stop = null } }) }
    const layout = () => { const m = narrow.matches, b = stage.getBoundingClientRect(), [w, H] = G.SHAPES[o.shape], p = m ? 14 : 48, up = m ? 52 : 40, k = Math.max(.05, Math.min((b.width - p * 2) / w, (b.height - up - p * 2) / H)); card.style.width = w * k + 'px'; card.style.height = H * k + 'px'; card.style.marginTop = up + 'px' }
    const change = why => { dye(page, o.color); if (why === 'hero') { sync(); play(.52) } else still() }
    const pk = picks(o, change), sw = swatches(o, change)
    const shapes = Object.keys(G.SHAPES).map(k => { const i = h('i'); i.style.aspectRatio = G.SHAPES[k].join('/'); return [k, h('button', { 'data-shape': k, onclick: () => { o.shape = k; sync(); layout(); still() } }, i, T.shapes[k])] })
    const input = (k, label, ph, max) => { const e = h('input', { type: 'text', maxlength: max, placeholder: ph, 'aria-label': label, autocomplete: 'off', 'data-word': k, oninput: () => { o[k] = e.value.trim(); if (k === 'name') still() } }); e.value = o[k]; return e }
    // ほかの設定：載せる数字・週ごとの平均・今年出した物（投稿文だけ）
    const shows = R.KEYS.filter(k => R.value(d, k) !== null).map(k => [k, h('button', { 'data-show': k, onclick: () => { o.off = o.off.includes(k) ? o.off.filter(x => x !== k) : [...o.off, k]; sync(); still() } }, cap(T.label[k]))]), days = [[false, T.day1], [true, T.week]].map(([v, s]) => [v, h('button', { 'data-blur': String(v), onclick: () => { o.blur = v; sync(); still() } }, s)])
    const sync = () => { pk.sync(); pressed(shapes, k => k === o.shape); pressed(shows, k => k === R.lead(d, o) || !o.off.includes(k)); for (const [k, b] of shows) b.disabled = k === R.lead(d, o); pressed(days, v => v === o.blur) }
    const g = (t, e) => h('div', { class: 'g' }, h('h3', {}, t), e), more = h('details', {}, h('summary', {}, T.opts), g(T.show, h('div', { class: 'chips', role: 'group', 'aria-label': T.show }, shows.map(x => x[1]))), g(T.daily, h('div', { class: 'chips', role: 'group', 'aria-label': T.daily }, days.map(x => x[1]))), !demo && g(T.made, input('made', T.made, T.madeP, 80)))

    const file = ext => `my-agent-year-${d.y}-${o.shape}.${ext}`, save = (b, n) => { const a = h('a', { href: URL.createObjectURL(b), download: n }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
    const blob = () => new Promise((ok, no) => { stop?.(); stop = null; const e = document.createElement('canvas'); paint(e, o, 1, 2); e.toBlob(b => (b ? ok(b) : no(new Error('toBlob'))), 'image/png') })
    const dlg = h('dialog', { onclose: () => dlg.replaceChildren() }), show = (title, text, ...acts) => { dlg.replaceChildren(h('h2', {}, title), h('p', {}, text), h('div', {}, acts, h('button', { class: 'btn s', onclick: () => dlg.close() }, T.close))); dlg.showModal() }
    const saveImage = async () => { save(await blob(), file('png')); toast(T.saved) }, post = () => T.text(d.y, o.made)
    const canShare = touch && navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] })
    const send = async () => {
      if (canShare) { try { await navigator.share({ files: [new File([await blob()], file('png'), { type: 'image/png' })], text: `${post()}\n${URL_}` }) } catch (e) { if (e.name !== 'AbortError') toast(T.nofile) } return }
      const x = `https://x.com/intent/post?text=${encodeURIComponent(post())}&url=${encodeURIComponent(URL_)}`, open = cls => link(x, 'btn ' + cls, T.open)
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]) } catch { return show(T.fail, T.failP, h('button', { class: 'btn p', onclick: saveImage }, T.save), open('s')) }
      show(T.done, [T.doneP[0], h('kbd', {}, PASTE), T.doneP[1]], open('p'))
    }
    // 動画：1コマ目は完成した画像（一覧で最初に見える絵になる）。そのあと1年を引き、最後に止める
    const HOLD = .4, DRAW = 3, END = 1.6, vb = h('button', { class: 'btn s', onclick: () => {
      const type = window.MediaRecorder && ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), e = document.createElement('canvas'); if (!type || !e.captureStream || busy) return busy || toast(T.novideo)
      busy = vb.disabled = true; const q = { ...o }, at = s => paint(e, q, s < HOLD ? 1 : Math.min(1, (s - HOLD) / DRAW), 1); at(0); const st = e.captureStream(30), rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = []; let end
      const reset = () => { end?.(); st.getTracks().forEach(t => t.stop()); busy = vb.disabled = false; vb.classList.remove('busy'); vb.textContent = T.video }
      rec.ondataavailable = x => x.data.size && parts.push(x.data); rec.onerror = () => { reset(); toast(T.novideo) }; rec.onstop = () => { reset(); if (!page.isConnected) return toast(T.vstop); if (parts.length) { save(new Blob(parts, { type }), file(type.includes('mp4') ? 'mp4' : 'webm')); toast(T.vsaved) } }
      const bar = h('i'); vb.classList.add('busy'); vb.replaceChildren(bar, h('span', {}, T.busy))
      ends.push(() => rec.state !== 'inactive' && rec.stop()); rec.start(); end = timed(s => { at(s); bar.style.transform = `scaleX(${Math.min(1, s / (HOLD + DRAW + END))})`; if (s > HOLD + DRAW + END && rec.state !== 'inactive') { end(); rec.stop() } })
    } }, T.video)
    const acts = demo ? [h('p', { class: 'fine' }, T.demo), h('button', { class: 'btn p', onclick: home }, T.mine)] : [h('button', { class: 'btn p', 'data-send': '', onclick: send }, canShare ? T.share : T.post), h('button', { class: 'btn s', 'data-save': '', onclick: saveImage }, T.save), vb]
    const side = h('div', { class: 'side' }, R.heroes(d).length > 1 && g(T.big, pk), g(T.color, sw), g(T.shape, h('div', { class: 'sh', role: 'group', 'aria-label': T.shape }, shapes.map(x => x[1]))), g(T.name, input('name', T.name, T.nameP, 24)), more, h('div', { class: 'acts' }, acts)), page = h('main', { class: 'share' }, stage, side, dlg)
    dye(page, o.color); root.replaceChildren(page); document.body.className = 'full'; sync(); if (!more.open) sideH = side.offsetHeight; layout()
    if (enter && !calm) play(.54); else still(); observe(new ResizeObserver(() => { layout(); if (!stop) still() }), stage)
  }

  // ---- 画面の切り替え
  const clear = () => { const e = ends; ends = []; e.forEach(f => f()) }
  const go = d => { data = d; demo = false; bad = false; draw(true); scrollTo(0, 0) }
  const top = () => go(null), home = () => go(mine) // トップページへ／自分の結果へ（無ければトップページ）
  function draw(still) { clear(); document.documentElement.lang = L; if (!data) landing(); else if (still) share(); else film() }
  // 数字は読んだ直後にアドレス欄から消す。再読み込みに備えて、このタブの中にだけ残す
  function read() {
    const raw = location.hash
    if (raw) {
      const d = R.parse(raw); bad = !d; data = d; mine = d || mine; demo = false; Object.assign(own, { hero: null, off: [], name: '', made: '', blur: false })
      try { if (d) sessionStorage.setItem('r', d.raw) } catch {}
      history.replaceState(null, '', location.pathname)
    } else { try { data = mine = R.parse(sessionStorage.getItem('r') || '') } catch {} }
  }
  addEventListener('hashchange', () => { if (location.hash) { read(); draw() } })
  // 書体が読めなくても、2秒で先に進む
  const fonts = Promise.all(['400 20px Seed', '700 20px Seed', '800 20px Seed', '700 20px Bricolage', '800 20px Bricolage', '900 20px Archivo'].map(f => document.fonts.load(f, '0Aあ'))).catch(() => {})
  read(); Promise.race([fonts, new Promise(r => setTimeout(r, 2000))]).then(() => draw(!location.hash && performance.getEntriesByType('navigation')[0]?.type === 'reload'))
})()

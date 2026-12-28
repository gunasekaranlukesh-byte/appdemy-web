/* Appdemy video lesson player — shared by every lesson page in /lessons.
   A lesson page: <div id="app"></div>, loads this file, pushes its scenes into S, then calls bootLesson(meta).
   Languages: en (English), ta (Tamil), tl (Tanglish: Tamil with English subject words, like a classroom teacher).
   Voice: recorded natural teacher voice from /api/tts (ElevenLabs/Gemini, saved per line), device voice as fallback. */

const $ = (s) => document.querySelector(s)
const NS = 'http://www.w3.org/2000/svg'
const S = []
let svg, ov, cap, META = {}
let lang = 'en', voiceOn = true, si = 0, ki = 0, playing = false, token = 0, started = false, timers = []
let right = 0, acts = 0

/* ---------- text ---------- */
const T = (en, ta, tl) => ({ en, ta, tl })
const txl = (o, l) => (o && typeof o === 'object' && 'en' in o ? o[l] ?? (l === 'tl' ? o.ta : undefined) ?? o.en : o)
const tx = (o) => txl(o, lang)
const ttsLang = (l) => (l === 'en' ? 'en' : 'ta')
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const UI = {
  en: { yourTurn: 'Your turn!', correct: 'Correct!', tryAgain: 'Not quite. Try again.', done: 'Lesson complete! Well done!', score: (r, a) => `Lesson complete! You got ${r} of ${a} right on the first try.`, again: 'Watch again', start: '▶ Start the lesson', startP: "An interactive video lesson. It stops when it's your turn.", right: 'answered right first time', acts: 'activities done', already: 'You already did that one!', natOn: 'Natural teacher voice is on.', natRec: (a, b) => `Natural teacher voice is being recorded: ${a} of ${b} lines ready. Using the device voice until then.`, login: 'Log in to Appdemy for the natural teacher voice. Using the device voice for now.', noVoice: 'No voice found on this device. Captions are shown instead.', back: '← Back to Appdemy', press: 'Press Start. Turn your sound on.' },
  ta: { yourTurn: 'உங்கள் முறை!', correct: 'சரி!', tryAgain: 'மீண்டும் முயற்சி செய்யுங்கள்.', done: 'பாடம் நிறைவு! அருமை!', score: (r, a) => `பாடம் நிறைவு! ${a} செயல்பாடுகளில் ${r} முதல் முயற்சியிலேயே சரி.`, again: 'மீண்டும் பார்', start: '▶ பாடத்தைத் தொடங்கு', startP: 'ஊடாடும் வீடியோ பாடம். உங்கள் முறை வரும்போது நிற்கும்.', right: 'முதல் முயற்சியில் சரி', acts: 'செயல்பாடுகள் முடிந்தன', already: 'இது ஏற்கனவே முடிந்தது!', natOn: 'இயல்பான ஆசிரியர் குரல் இயக்கத்தில் உள்ளது.', natRec: (a, b) => `இயல்பான ஆசிரியர் குரல் பதிவாகிறது: ${a} / ${b} வரிகள் தயார். அதுவரை சாதனக் குரல்.`, login: 'இயல்பான குரலுக்கு Appdemy-இல் உள்நுழையவும். இப்போது சாதனக் குரல்.', noVoice: 'இந்தச் சாதனத்தில் தமிழ்க் குரல் இல்லை; உரை மட்டும் காட்டப்படுகிறது.', back: '← Appdemy-க்குத் திரும்பு', press: 'தொடங்கு என்பதை அழுத்துங்கள். ஒலியை இயக்குங்கள்.' },
  tl: { yourTurn: 'Your turn!', correct: 'Super! Correct!', tryAgain: 'கொஞ்சம் தப்பு. இன்னொரு தடவை try பண்ணுங்க.', done: 'Lesson முடிஞ்சது! Super!', score: (r, a) => `Lesson முடிஞ்சது! ${a} activities-ல ${r} first try-லயே correct.`, again: 'திரும்ப பாருங்க', start: '▶ Lesson-ஐ start பண்ணுங்க', startP: 'Interactive video lesson. உங்க turn வரும்போது நிக்கும்.', right: 'first try-லயே correct', acts: 'activities முடிஞ்சது', already: 'இது already பண்ணியாச்சு!', natOn: 'Natural teacher voice on-ல இருக்கு.', natRec: (a, b) => `Natural teacher voice record ஆகுது: ${b}-ல ${a} lines ready. அதுவரைக்கும் device voice.`, login: 'Natural voice-க்கு Appdemy-ல login பண்ணுங்க. இப்போ device voice.', noVoice: 'இந்த device-ல voice இல்ல. Captions மட்டும் காட்டுது.', back: '← Appdemy-க்கு back', press: 'Start அழுத்துங்க. Sound on பண்ணுங்க.' },
}
const U = () => UI[lang]

/* ---------- small helpers for scenes ---------- */
function h(tag, a = {}, parent = svg) {
  const e = document.createElementNS(NS, tag)
  for (const k in a) k === 'text' ? (e.textContent = a[k]) : e.setAttribute(k, a[k])
  parent.appendChild(e); return e
}
function clear() { svg.innerHTML = ''; ov.innerHTML = ''; $('#turn')?.remove() }
function later(fn, ms) { const id = setTimeout(fn, ms); timers.push(id) }
function stopTimers() { timers.forEach(clearTimeout); timers = [] }
function div(cls, html, style = '') { const d = document.createElement('div'); d.className = cls + (lang !== 'en' ? ' ta' : ''); d.innerHTML = html; d.style.cssText = style; ov.appendChild(d); return d }
function hint(text) { cap.innerHTML = `<span class="hint">${esc(text)}</span>` }
const C = { cob: '#2346ff', ver: '#ff4b33', ink: '#121424', soft: '#eaf0ff', ok: '#14a35a', gold: '#f2b632', mut: '#8a90ad' }
function label(x, y, s, size = 20, fill = C.ink, w = 500, anchor = 'middle', parent = svg) { return h('text', { x, y, 'font-size': size, 'font-weight': w, fill, 'text-anchor': anchor, 'font-family': 'Lexend, Noto Sans Tamil, sans-serif', text: s }, parent) }
function grid(o) {
  const g = h('g')
  for (let i = 0; i <= o.nx; i++) h('line', { x1: o.ox + i * o.u, y1: o.oy, x2: o.ox + i * o.u, y2: o.oy - o.ny * o.u, stroke: '#dfe4f5', 'stroke-width': 1.5 }, g)
  for (let j = 0; j <= o.ny; j++) h('line', { x1: o.ox, y1: o.oy - j * o.u, x2: o.ox + o.nx * o.u, y2: o.oy - j * o.u, stroke: '#dfe4f5', 'stroke-width': 1.5 }, g)
  h('line', { x1: o.ox, y1: o.oy, x2: o.ox + o.nx * o.u + 18, y2: o.oy, stroke: C.ink, 'stroke-width': 3 }, g)
  h('line', { x1: o.ox, y1: o.oy, x2: o.ox, y2: o.oy - o.ny * o.u - 18, stroke: C.ink, 'stroke-width': 3 }, g)
  for (let i = 1; i <= o.nx; i++) label(o.ox + i * o.u, o.oy + 26, String(i), 17, C.mut)
  for (let j = 1; j <= o.ny; j++) label(o.ox - 18, o.oy - j * o.u + 6, String(j), 17, C.mut)
  label(o.ox + o.nx * o.u + 30, o.oy + 6, 'x', 20, C.ink, 700); label(o.ox, o.oy - o.ny * o.u - 26, 'y', 20, C.ink, 700)
  return (x, y) => [o.ox + x * o.u, o.oy - y * o.u]
}
function drawLine(d, color, ms = 900, width = 4) {
  const p = h('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 })
  p.style.transition = `stroke-dashoffset ${ms}ms ease-in-out`
  requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = 0 }))
  return p
}
function dot(x, y, color, r = 10, txt) {
  const c = h('circle', { cx: x, cy: y, r, fill: color, style: 'animation:pop .35s ease-out;transform-box:fill-box;transform-origin:center' })
  if (txt) label(x + 14, y - 14, txt, 18, color, 700, 'start')
  return c
}
/** Move an SVG element smoothly (CSS transform). */
function move(el, x, y, ms = 800, ease = 'ease-in-out') { el.style.transition = `transform ${ms}ms ${ease}`; el.style.transform = `translate(${x}px, ${y}px)` }
function rotate(el, deg, ms = 400, origin = 'center') { el.style.transformBox = 'fill-box'; el.style.transformOrigin = origin; el.style.transition = `transform ${ms}ms ease-in-out`; el.style.transform = `rotate(${deg}deg)` }
function turn(on) { $('#turn')?.remove(); if (on) { const d = document.createElement('div'); d.id = 'turn'; d.textContent = U().yourTurn; $('#stage').appendChild(d) } }
function button(label_, onClick, style = '') { const b = document.createElement('button'); b.className = 'actbtn' + (lang !== 'en' ? ' ta' : ''); b.textContent = label_; b.style.cssText = style; b.onclick = onClick; ov.appendChild(b); return b }

/* ---------- voice ---------- */
let voices = []
const loadVoices = () => { try { voices = speechSynthesis.getVoices() } catch (e) { voices = [] } }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices }
function pickVoice() {
  if (lang !== 'en') return voices.find((v) => /^ta/i.test(v.lang)) || (lang === 'tl' ? voices.find((v) => /en[-_]IN/i.test(v.lang)) : undefined)
  return voices.find((v) => /en[-_]IN/i.test(v.lang)) || voices.find((v) => /en[-_]GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang))
}
function spoken(s, l = lang) {
  if (l === 'ta') return s.replace(/×/g, ' பெருக்கல் ').replace(/≠/g, ' சமம் அல்ல ').replace(/[{}]/g, ' ')
  if (l === 'tl') return s.replace(/×/g, ' into ').replace(/≠/g, ' equal இல்ல ').replace(/[{}]/g, ' ')
  return s.replace(/n\(([AB]) × ([AB])\)/g, 'n of $1 cross $2').replace(/n\(([AB])\)/g, 'n of $1').replace(/×/g, ' cross ').replace(/≠/g, ' is not equal to ').replace(/[{}]/g, ' ')
}
const player = new Audio(); player.preload = 'auto'
/* iPad/iPhone only let a page play audio after a tap has "unlocked" it. Web Audio stays unlocked for the
   whole session once resumed inside a tap, so recorded lines play reliably even when they arrive later. */
let actx = null, curSrc = null
function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)()
    if (actx.state !== 'running') actx.resume()
    const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource()
    src.buffer = b; src.connect(actx.destination); src.start(0)
  } catch (e) { actx = null }
  try { player.src = SILENT; player.play().catch(() => {}) } catch (e) {}
}
function playBuffer(ab, fin, fallback) {
  if (!actx) return fallback()
  if (actx.state !== 'running') { try { actx.resume() } catch (e) {} } // iPad can pause audio after a notification or lock
  actx.decodeAudioData(ab.slice(0), (buf) => {
    try {
      if (curSrc) { try { curSrc.onended = null; curSrc.stop() } catch (e) {} }
      const src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination)
      src.onended = fin; curSrc = src; src.start(0)
      later(fin, buf.duration * 1000 + 1500)
    } catch (e) { fallback() }
  }, () => fallback())
}
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='
let natural = false, naturalNext = null
const prep = { en: null, ta: null, tl: null }
const audioCache = new Map()
function authToken() {
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k)) { const v = JSON.parse(localStorage.getItem(k)); return v?.access_token || v?.currentSession?.access_token || null } } } catch (e) {}
  return null
}
function fetchVoice(text, l = lang) {
  const key = l + '|' + text
  if (audioCache.has(key)) return audioCache.get(key)
  if (!natural) return Promise.resolve(null)
  const tok = authToken()
  const get = () => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000)
    return fetch('/api/tts', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ text: spoken(text, l), lang: ttsLang(l) }) })
      .then((r) => { clearTimeout(t); if (r.status !== 200) throw new Error(r.status); return r.arrayBuffer() })
  }
  const p = get().catch(() => new Promise((r) => setTimeout(r, 800)).then(get)) // one retry for a flaky network
    .then((ab) => ({ ab, url: URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' })) }))
    .catch(() => { audioCache.delete(key); return null })
  audioCache.set(key, p); return p
}
function allLines(l) {
  const u = UI[l]
  const out = [u.correct, u.tryAgain, u.done]
  S.forEach((sc) => sc.steps.forEach((st) => {
    if (st.say) out.push(txl(st.say, l)); if (st.hint) out.push(txl(st.hint, l))
    if (st.quiz) { out.push(txl(st.quiz.q, l)); out.push(u.correct + ' ' + txl(st.quiz.ex, l)) }
    if (st.extra) st.extra.forEach((e) => out.push(txl(e, l)))
  }))
  return out.map((t) => spoken(t, l))
}
const prepRuns = {}
function prepare(l = lang) { if (!prepRuns[l]) prepRuns[l] = prepareRun(l).finally(() => { prepRuns[l] = null }); return prepRuns[l] }
async function prepareRun(l) {
  const tok = authToken()
  try {
    const r = await fetch('/api/tts/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ lang: ttsLang(l), texts: allLines(l) }) })
    const d = await r.json(); prep[l] = d
    if (l === lang) { const ok = d.total > 0 && d.ready === d.total; if (!started || (si === 0 && ki === 0)) natural = ok; else if (ok !== natural) naturalNext = ok; voiceNote() }
  } catch (e) { voiceNote() }
}
function prefetch() {
  let s = si, k = ki, n = 0
  while (n < 3) { k++; if (!S[s].steps[k]) { s++; k = 0; if (!S[s]) break }
    const st = S[s].steps[k]; const t = st.say ? tx(st.say) : st.quiz ? tx(st.quiz.q) : null
    if (t) fetchVoice(t); n++ }
}
function speakDevice(plain, res) {
  const fallback = () => later(res, Math.max(1600, plain.length * 62))
  const v = pickVoice()
  if (!('speechSynthesis' in window) || !v) { fallback(); return }
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(spoken(plain))
    u.voice = v; u.lang = v.lang; u.rate = lang === 'en' ? 0.95 : 0.9
    let done = false; const fin = () => { if (!done) { done = true; res() } }
    u.onend = fin; u.onerror = fin
    later(fin, plain.length * 110 + 4000)
    speechSynthesis.speak(u)
  } catch (e) { fallback() }
}
function speak(text) {
  const plain = String(text), my = token
  return new Promise((res) => {
    if (!voiceOn) { later(res, Math.max(1600, plain.length * 62)); return }
    fetchVoice(plain).then((rec) => {
      if (my !== token) return res()
      if (!rec) return speakDevice(plain, res)
      let done = false; const fin = () => { if (!done) { done = true; player.onended = null; res() } }
      const viaAudioTag = () => {
        player.onended = fin; player.onerror = () => speakDevice(plain, fin)
        player.src = rec.url; player.currentTime = 0
        const pr = player.play(); if (pr && pr.catch) pr.catch(() => speakDevice(plain, fin))
        later(fin, plain.length * 140 + 8000)
      }
      playBuffer(rec.ab, fin, viaAudioTag)
    })
    prefetch()
  })
}
function hush() { try { speechSynthesis.cancel() } catch (e) {} try { player.pause() } catch (e) {} try { if (curSrc) { curSrc.onended = null; curSrc.stop(); curSrc = null } } catch (e) {} }
function voiceNote() {
  const pg = prep[lang], u = U()
  $('#vnote').textContent = !voiceOn ? '' : natural ? u.natOn : pg && pg.total ? u.natRec(pg.ready, pg.total) : !authToken() ? u.login : !pickVoice() ? u.noVoice : ''
}

/* ---------- engine ---------- */
function chapters() {
  $('#chap').innerHTML = S.map((s, i) => `<button data-i="${i}" class="${i === si ? 'on' : ''}" aria-label="${esc(tx(s.name))}"><i><b style="width:${i < si ? 100 : i === si ? Math.round((ki / s.steps.length) * 100) : 0}%"></b></i><span class="${lang !== 'en' ? 'ta' : ''}">${esc(tx(s.name))}</span></button>`).join('')
  $('#chap').querySelectorAll('button').forEach((b) => (b.onclick = () => { if (started) goScene(+b.dataset.i) }))
}
function setCap(text, h_) { cap.innerHTML = `<span>${esc(text)}</span>` + (h_ ? ` <span class="hint">${esc(h_)}</span>` : ''); cap.classList.toggle('ta', lang !== 'en') }
function goScene(i) {
  if (naturalNext !== null) { natural = naturalNext; naturalNext = null; voiceNote() }
  token++; stopTimers(); hush(); si = Math.max(0, Math.min(S.length - 1, i)); ki = 0; clear(); S[si].draw(); playing = true; $('#play').textContent = '⏸'; runStep()
}
function nextStep() { ki++; runStep() }
function runStep() {
  const my = ++token; chapters(); turn(false)
  const st = S[si].steps[ki]
  if (!st) { if (si < S.length - 1) goScene(si + 1); return }
  if (st.end) return finish()
  if (st.act) st.act()
  if (st.quiz) return quiz(st.quiz, my)
  setCap(tx(st.say))
  if (st.wait) {
    let firstTry = true
    const ctx = {
      ok() { if (my !== token) return; turn(false); acts++; if (firstTry) right++; score(); setCap(U().correct); speak(U().correct).then(() => { if (my === token) later(nextStep, 300) }) },
      miss() { if (my !== token) return; firstTry = false; setCap(tx(st.say), tx(st.hint)); $('#stage').classList.remove('shake'); void $('#stage').offsetWidth; $('#stage').classList.add('shake'); if (st.hint) speak(tx(st.hint)) },
      my,
    }
    st.wait(ctx); later(() => my === token && turn(true), 200)
    speak(tx(st.say))
    return
  }
  narrate(my)
}
function narrate(my) {
  const st = S[si].steps[ki]
  speak(tx(st.say)).then(() => { if (my === token && playing) later(() => my === token && playing && nextStep(), st.hold || 700) })
}
function quiz(q, my) {
  turn(true); setCap(tx(q.q))
  const box = div('card quiz', `<div class="q">${esc(tx(q.q))}</div><div class="o">${q.o.map((o, i) => `<button data-i="${i}">${String.fromCharCode(65 + i)}. ${esc(tx(o))}</button>`).join('')}</div>`)
  speak(tx(q.q))
  let first = true
  box.querySelectorAll('button').forEach((b) => (b.onclick = () => {
    const i = +b.dataset.i
    if (i === q.a) {
      b.classList.add('right'); box.querySelectorAll('button').forEach((x) => (x.disabled = true)); turn(false); acts++; if (first) right++; score()
      box.insertAdjacentHTML('beforeend', `<div class="ex">✓ ${esc(tx(q.ex))}</div>`)
      setCap(tx(q.ex)); speak(U().correct + ' ' + tx(q.ex)).then(() => { if (my === token) later(nextStep, 900) })
    } else { first = false; b.classList.add('wrong'); b.disabled = true; setCap(tx(q.q), U().tryAgain); speak(U().tryAgain) }
  }))
}
function finish() {
  playing = false; $('#play').textContent = '↻'; chapters()
  const msg = U().score(right, acts)
  ov.innerHTML = ''
  div('card', `<div class="big">${esc(msg)}</div>${META.next ? `<div class="mid" style="margin-top:1.6cqw">${esc(tx(META.next))}</div>` : ''}<div style="margin-top:2cqw;display:flex;gap:1.2cqw;flex-wrap:wrap"><button id="again" style="font:inherit;font-size:2.4cqw;font-weight:700;border:0;border-radius:99px;padding:1.3cqw 3cqw;background:#ff4b33;color:#fff;cursor:pointer">↻ ${esc(U().again)}</button></div>`, 'left:12%;right:12%;top:20%')
  $('#again').onclick = () => { right = 0; acts = 0; score(); goScene(0) }
  setCap(msg); speak(U().done)
}
function score() { $('#sc-r').textContent = right; $('#sc-t').textContent = acts }

function renderShell() {
  const u = U()
  $('#app').innerHTML = `<div class="wrap">
<a class="back" href="javascript:history.back()">${esc(u.back)}</a>
<header>
 <div class="t"><h1 id="ttl"></h1><p id="sub"></p></div>
 <div class="tog" role="group" aria-label="Language"><button id="l-en">English</button><button id="l-ta" class="ta">தமிழ்</button><button id="l-tl" class="tl">Tanglish</button></div>
 <div class="tog" role="group" aria-label="Voice"><button id="v-on" class="on">Voice on</button><button id="v-off">Voice off</button></div>
</header>
<div class="player">
 <div id="stage">
  <svg id="svg" viewBox="0 0 800 450" aria-label="Lesson animation"></svg>
  <div id="ov"></div>
  <div id="start"><div class="in"><h2 id="st-h"></h2><p id="st-p"></p><button id="go"></button></div></div>
 </div>
 <div id="cap" aria-live="polite"></div>
 <div class="bar">
  <button id="prev" aria-label="Previous scene">⏮</button>
  <button id="play" class="main" aria-label="Play or pause">▶</button>
  <button id="next" aria-label="Next scene">⏭</button>
  <div class="chap" id="chap"></div>
 </div>
</div>
<div class="score"><div><b id="sc-r">0</b><span id="sc-l"></span></div><div><b id="sc-t">0</b><span id="sc-l2"></span></div></div>
<p class="note" id="vnote"></p>
</div>`
  svg = $('#svg'); ov = $('#ov'); cap = $('#cap')
}
function applyLangText() {
  const u = U(), taCls = lang !== 'en'
  for (const l of ['en', 'ta', 'tl']) $('#l-' + l).classList.toggle('on', l === lang)
  $('#ttl').textContent = tx(META.title); $('#ttl').classList.toggle('ta', taCls)
  $('#sub').textContent = tx(META.sub)
  $('#sc-l').textContent = u.right; $('#sc-l2').textContent = u.acts
  if ($('#st-h')) { $('#st-h').textContent = tx(META.startTitle); $('#st-p').textContent = u.startP; $('#go').textContent = u.start; $('#start').classList.toggle('ta', taCls) }
  if (!started) setCap(u.press)
  document.title = tx(META.title)
}
async function setLang(l) {
  lang = l; natural = false; naturalNext = null
  applyLangText(); voiceNote(); chapters()
  if (started) { token++; stopTimers(); hush(); unlockAudio() }
  const p = prepare(l)
  if (started) {
    await Promise.race([p, new Promise((r) => setTimeout(r, 4000))])
    const d = prep[l]; natural = !!(d && d.total > 0 && d.ready === d.total); naturalNext = null; voiceNote()
    if (lang === l) goScene(si)
  }
}

/** Called by each lesson page after it has pushed its scenes into S. */
function bootLesson(meta) {
  META = meta
  try { const saved = localStorage.getItem('appdemy-lesson-lang'); if (['en', 'ta', 'tl'].includes(saved)) lang = saved } catch (e) {}
  renderShell(); applyLangText(); chapters(); prepare()
  $('#go').onclick = () => { unlockAudio(); started = true; $('#start').remove(); loadVoices(); voiceNote(); prepare(); goScene(0) }
  $('#play').onclick = () => {
    if (!started) return $('#go').click()
    if ($('#play').textContent === '↻') { right = 0; acts = 0; score(); return goScene(0) }
    const st = S[si].steps[ki]
    if (playing) { playing = false; token++; stopTimers(); hush(); $('#play').textContent = '▶' }
    else { playing = true; $('#play').textContent = '⏸'; if (st && !st.wait && !st.quiz) narrate(++token); else if (st) { const k = ki; clear(); S[si].draw(); for (let j = 0; j < k; j++) S[si].steps[j].act?.(); runStep() } }
  }
  $('#prev').onclick = () => started && goScene(ki > 1 ? si : si - 1)
  $('#next').onclick = () => started && goScene(si + 1)
  for (const l of ['en', 'ta', 'tl']) $('#l-' + l).onclick = () => { if (started) unlockAudio(); try { localStorage.setItem('appdemy-lesson-lang', l) } catch (e) {} setLang(l) }
  $('#v-on').onclick = () => { voiceOn = true; $('#v-on').classList.add('on'); $('#v-off').classList.remove('on'); voiceNote() }
  $('#v-off').onclick = () => { voiceOn = false; hush(); $('#v-off').classList.add('on'); $('#v-on').classList.remove('on'); voiceNote() }
  document.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') $('#next').click(); if (e.key === 'ArrowLeft') $('#prev').click() })
}

// Validates Appdemy chapter JSON files. Usage: node validate.mjs <file.json> [...more]
import fs from 'fs'
const TYPES = ['intro','concept','keypoints','formula','example','check','truefalse','flashcards','realworld','tip','summary']
const bi = (o, k, where, errs) => { for (const l of ['en','ta']) { const v = o?.[`${k}_${l}`]; if (typeof v !== 'string' || !v.trim()) errs.push(`${where}: missing ${k}_${l}`) } }
const pair = (o, where, errs) => { if (typeof o?.en !== 'string' || !o.en.trim() || typeof o?.ta !== 'string' || !o.ta.trim()) errs.push(`${where}: needs {en, ta}`) }
const hasTamil = (s) => /[஀-௿]/.test(s || '')
let total = 0
for (const file of process.argv.slice(2)) {
  const errs = []
  let d
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { console.log(`✗ ${file}: invalid JSON — ${e.message}`); total++; continue }
  if (!['maths','science','social','english','tamil'].includes(d.subject)) errs.push('subject must be maths|science|…')
  if (!Number.isInteger(d.number) || d.number < 1) errs.push('number must be a positive integer')
  bi(d, 'title', 'chapter', errs); bi(d, 'description', 'chapter', errs)
  if (typeof d.ai_context !== 'string' || d.ai_context.length < 1000) errs.push('ai_context must be ≥ 1000 chars')
  if (!hasTamil(d.title_ta)) errs.push('title_ta has no Tamil script')
  if (/\\\(|\\\[|\\frac|\$\$/.test(JSON.stringify(d))) errs.push('LaTeX found — use plain Unicode')
  if (!Array.isArray(d.lessons) || d.lessons.length < 3 || d.lessons.length > 6) errs.push('lessons: need 3–6')
  ;(d.lessons || []).forEach((L, li) => {
    const w = `lesson ${li + 1}`
    if (L.number !== li + 1) errs.push(`${w}: number should be ${li + 1}`)
    bi(L, 'title', w, errs)
    if (!Number.isInteger(L.minutes) || L.minutes < 3 || L.minutes > 20) errs.push(`${w}: minutes 3–20`)
    if (!Array.isArray(L.blocks) || L.blocks.length < 6) { errs.push(`${w}: need ≥ 6 blocks`); return }
    if (!L.blocks.some((b) => b.type === 'check')) errs.push(`${w}: needs a "check" block`)
    if (L.blocks[L.blocks.length - 1]?.type !== 'summary') errs.push(`${w}: last block must be "summary"`)
    L.blocks.forEach((b, bi_) => {
      const bw = `${w} block ${bi_ + 1} (${b.type})`
      if (!TYPES.includes(b.type)) return errs.push(`${bw}: unknown type`)
      if (['intro','realworld','tip'].includes(b.type)) bi(b, 'text', bw, errs)
      if (b.type === 'concept') { bi(b, 'heading', bw, errs); bi(b, 'text', bw, errs) }
      if (['keypoints','summary'].includes(b.type)) { if (!Array.isArray(b.items) || b.items.length < 2) errs.push(`${bw}: items ≥ 2`); (b.items || []).forEach((it, i) => pair(it, `${bw} item ${i + 1}`, errs)) }
      if (b.type === 'formula') { bi(b, 'label', bw, errs); bi(b, 'note', bw, errs); if (!b.formula) errs.push(`${bw}: formula`) }
      if (b.type === 'example') { bi(b, 'problem', bw, errs); bi(b, 'answer', bw, errs); if (!Array.isArray(b.steps) || b.steps.length < 1) errs.push(`${bw}: steps`); (b.steps || []).forEach((s, i) => pair(s, `${bw} step ${i + 1}`, errs)) }
      if (b.type === 'check') { bi(b, 'question', bw, errs); bi(b, 'explanation', bw, errs); if (!Array.isArray(b.options) || b.options.length !== 4) errs.push(`${bw}: exactly 4 options`); (b.options || []).forEach((o, i) => pair(o, `${bw} option ${i + 1}`, errs)); if (!(b.correct >= 0 && b.correct <= 3)) errs.push(`${bw}: correct 0–3`) }
      if (b.type === 'truefalse') { bi(b, 'statement', bw, errs); bi(b, 'explanation', bw, errs); if (typeof b.answer !== 'boolean') errs.push(`${bw}: answer boolean`) }
      if (b.type === 'flashcards') { if (!Array.isArray(b.cards) || b.cards.length < 2) errs.push(`${bw}: cards ≥ 2`); (b.cards || []).forEach((c, i) => { bi(c, 'front', `${bw} card ${i + 1}`, errs); bi(c, 'back', `${bw} card ${i + 1}`, errs) }) }
    })
  })
  if (!Array.isArray(d.questions) || d.questions.length !== 10) errs.push('questions: exactly 10')
  const pos = new Set()
  ;(d.questions || []).forEach((q, i) => {
    const w = `question ${i + 1}`
    bi(q, 'question', w, errs); bi(q, 'explanation', w, errs)
    for (const l of ['en','ta']) if (!Array.isArray(q[`options_${l}`]) || q[`options_${l}`].length !== 4 || q[`options_${l}`].some((o) => typeof o !== 'string' || !o.trim())) errs.push(`${w}: options_${l} must be 4 non-empty strings`)
    if (!(q.correct >= 0 && q.correct <= 3)) errs.push(`${w}: correct 0–3`); else pos.add(q.correct)
    if (![1,2,3].includes(q.difficulty)) errs.push(`${w}: difficulty 1|2|3`)
  })
  if (pos.size < 3) errs.push('quiz: vary the correct-answer positions (use at least 3 different positions)')
  const blocks = (d.lessons || []).reduce((n, L) => n + (L.blocks?.length || 0), 0)
  if (errs.length) { console.log(`✗ ${file} — ${errs.length} problem(s):\n  - ${errs.slice(0, 40).join('\n  - ')}`); total += errs.length }
  else console.log(`✓ ${file}: ${d.lessons.length} lessons, ${blocks} blocks, ${d.questions.length} questions, ai_context ${d.ai_context.length} chars`)
}
process.exit(total ? 1 : 0)

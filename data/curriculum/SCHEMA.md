# Appdemy chapter file format (one JSON file per chapter)

File path: `class10/<subject>/chNN.json` (NN = 01, 02, …). UTF-8. Valid JSON (no comments, no trailing commas).

Everything a student reads is **bilingual**: every text field has an `_en` (simple Indian English) and `_ta`
(clear Tamil in Tamil script, using the Tamil-medium Samacheer Kalvi textbook terms) version.
Maths/science notation: plain Unicode only — x², √2, π, θ, ≤, ≥, ≠, ×, ÷, →, ⇌, ₂ (H₂O), ° — NO LaTeX, NO markdown tables, NO images.
Inline formatting allowed in text fields: `**bold**`, line breaks `\n`, simple bullet lines starting with `- `.

```json
{
  "subject": "maths" | "science",
  "number": 1,                                  // unit number in the 10th textbook
  "title_en": "Relations and Functions",
  "title_ta": "உறவுகளும் சார்புகளும்",
  "description_en": "1–2 sentence overview",
  "description_ta": "…",
  "ai_context": "TEACHER NOTES (English, 1500–3500 chars): key definitions, all formulas/laws, standard methods, 2–3 solved examples, common mistakes, exam tips. Used by the AI teacher to answer doubts.",
  "lessons": [ LESSON, … ],                     // 3–5 lessons covering the WHOLE unit in textbook order
  "questions": [ QUESTION, … ]                  // exactly 10 chapter quiz questions
}
```

LESSON:
```json
{
  "number": 1,
  "title_en": "…", "title_ta": "…",
  "minutes": 8,                                  // estimated study time 5–15
  "blocks": [ BLOCK, … ]                         // 8–16 blocks; must include ≥1 "check", ≥1 "example" (Maths/Physics/Chemistry numericals) and end with "summary"
}
```

BLOCK types (use a varied mix — this is what makes it interactive):
```json
{ "type": "intro",      "text_en": "Hook with a relatable Tamil Nadu daily-life situation", "text_ta": "…" }
{ "type": "concept",    "heading_en": "…", "heading_ta": "…", "text_en": "Explanation (≤ 120 words)", "text_ta": "…" }
{ "type": "keypoints",  "items": [ { "en": "…", "ta": "…" } ] }                       // 3–6 items
{ "type": "formula",    "label_en": "…", "label_ta": "…", "formula": "a² + b² = c²", "note_en": "what each symbol means", "note_ta": "…" }
{ "type": "example",    "problem_en": "…", "problem_ta": "…",
                         "steps": [ { "en": "Step text", "ta": "…" } ],               // 2–6 steps, revealed one by one
                         "answer_en": "…", "answer_ta": "…" }
{ "type": "check",      "question_en": "…", "question_ta": "…",
                         "options": [ { "en": "…", "ta": "…" } ],                      // exactly 4
                         "correct": 0,                                                 // index 0–3
                         "explanation_en": "why", "explanation_ta": "…" }
{ "type": "truefalse",  "statement_en": "…", "statement_ta": "…", "answer": true, "explanation_en": "…", "explanation_ta": "…" }
{ "type": "flashcards", "cards": [ { "front_en": "term", "front_ta": "…", "back_en": "meaning", "back_ta": "…" } ] }   // 3–8 cards
{ "type": "realworld",  "text_en": "Where we see this in real life (Tamil Nadu context)", "text_ta": "…" }
{ "type": "tip",        "text_en": "Exam tip / common mistake", "text_ta": "…" }
{ "type": "summary",    "items": [ { "en": "…", "ta": "…" } ] }                       // 3–6 items, last block of every lesson
```

QUESTION (chapter quiz, mix of difficulty 1/2/3, cover all lessons):
```json
{ "question_en": "…", "question_ta": "…",
  "options_en": ["…","…","…","…"], "options_ta": ["…","…","…","…"],  // exactly 4, same order
  "correct": 1,                                                       // index 0–3; vary the position!
  "explanation_en": "…", "explanation_ta": "…",
  "difficulty": 1 }
```

Rules
- Follow the **current Tamil Nadu Samacheer Kalvi 10th Standard textbook** unit: same topics, order, definitions, formulas, SI units and methods. Original wording — do not copy textbook paragraphs.
- Be factually exact. Double-check every number, formula and answer; worked-example arithmetic must be correct.
- Age-appropriate, encouraging, simple sentences. Tamil must be natural textbook Tamil (not word-for-word machine style); keep standard technical terms (you may add the English term in brackets once).
- Run `node data/curriculum/validate.mjs <file>` after writing each file and fix every error.

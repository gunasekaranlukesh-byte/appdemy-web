-- ══════════════════════════════════════════════════════════
-- 005 — Interactive bilingual lessons + bilingual quiz options
-- Run AFTER 004. Safe to re-run.
-- ══════════════════════════════════════════════════════════

-- Interactive lesson content: { "blocks": [ … ] } (see data/curriculum/SCHEMA.md)
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS content_json JSONB;
-- One lesson number per chapter, so course imports can upsert safely
CREATE UNIQUE INDEX IF NOT EXISTS idx_lessons_chapter_number ON lessons(chapter_id, number);

-- Tamil quiz options (options_json keeps the English options)
ALTER TABLE questions ADD COLUMN IF NOT EXISTS options_ta JSONB;
-- Where a question came from: 'import:<pack>' for course packs, NULL for hand-made ones
ALTER TABLE questions ADD COLUMN IF NOT EXISTS source TEXT;

SELECT 'Migration 005 applied' AS status;

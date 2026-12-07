-- ══════════════════════════════════════════════════════════
-- 004 — AI teacher settings, Gemini key storage, chapter AI context
-- Run AFTER 003. Safe to re-run.
-- ══════════════════════════════════════════════════════════

-- Notes the AI teacher must teach from (paste textbook summary, key formulas,
-- definitions). The AI answers only from the syllabus + these notes.
ALTER TABLE chapters ADD COLUMN IF NOT EXISTS ai_context TEXT;

-- Which AI answered the doubt
ALTER TABLE doubt_sessions ADD COLUMN IF NOT EXISTS provider TEXT;

-- Non-secret platform settings (readable by signed-in users, editable by admins)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES profiles(id)
);
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "settings_read" ON app_settings;
DROP POLICY IF EXISTS "settings_admin_write" ON app_settings;
CREATE POLICY "settings_read" ON app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings_admin_write" ON app_settings FOR ALL USING (is_admin()) WITH CHECK (is_admin());

INSERT INTO app_settings (key, value) VALUES
  ('ai_teacher', '{"provider":"claude","geminiModel":"gemini-3.8-live","geminiVoice":"Kore","scope":"syllabus","liveDailyFree":3,"liveDailyPaid":30,"liveMinutes":10}')
ON CONFLICT (key) DO NOTHING;

-- Secrets (API keys). RLS on with NO policies = only the server's service role can read/write.
CREATE TABLE IF NOT EXISTS app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES profiles(id)
);
ALTER TABLE app_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_secrets FROM anon, authenticated;

SELECT 'Migration 004 applied' AS status;

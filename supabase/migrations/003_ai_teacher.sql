-- ══════════════════════════════════════════════════════════
-- 003 — AI voice teacher
-- Lets a doubt session be answered by the AI teacher, and lets a
-- student hand an AI conversation over to a human teacher.
-- Run AFTER 002. Safe to re-run.
-- ══════════════════════════════════════════════════════════

-- Who is answering this doubt: the AI teacher or a human teacher
ALTER TABLE doubt_sessions ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'teacher';
DO $$ BEGIN
  ALTER TABLE doubt_sessions ADD CONSTRAINT doubt_sessions_mode_check CHECK (mode IN ('ai', 'teacher'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_doubt_sessions_mode ON doubt_sessions(mode);

-- AI replies have no human sender
ALTER TABLE doubt_messages ALTER COLUMN sender_id DROP NOT NULL;
ALTER TABLE doubt_messages DROP CONSTRAINT IF EXISTS doubt_messages_type_check;
ALTER TABLE doubt_messages ADD CONSTRAINT doubt_messages_type_check CHECK (type IN ('text', 'image', 'voice', 'ai'));
CREATE INDEX IF NOT EXISTS idx_doubt_messages_session ON doubt_messages(session_id, sent_at);

-- AI messages are written by the server (service role). Students may only
-- write their own human messages; nobody can forge an 'ai' message.
DROP POLICY IF EXISTS "messages_send" ON doubt_messages;
CREATE POLICY "messages_send" ON doubt_messages FOR INSERT WITH CHECK (
  sender_id = auth.uid() AND type <> 'ai' AND EXISTS (
    SELECT 1 FROM doubt_sessions ds WHERE ds.id = session_id AND ds.status = 'active'
      AND (ds.student_id = auth.uid() OR ds.teacher_id = auth.uid())
  )
);

-- Teachers can't see AI chats until the student asks for a human
DROP POLICY IF EXISTS "doubts_read" ON doubt_sessions;
CREATE POLICY "doubts_read" ON doubt_sessions FOR SELECT USING (
  auth.uid() = student_id OR auth.uid() = teacher_id
  OR (status = 'queued' AND app_role() IN ('teacher', 'admin', 'super_admin'))
  OR is_admin()
);

-- Once a teacher accepts a handed-over AI doubt they can read the AI history
DROP POLICY IF EXISTS "messages_read" ON doubt_messages;
CREATE POLICY "messages_read" ON doubt_messages FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM doubt_sessions ds WHERE ds.id = session_id
      AND (ds.student_id = auth.uid() OR ds.teacher_id = auth.uid() OR is_admin()
           OR (ds.status = 'queued' AND app_role() IN ('teacher', 'admin', 'super_admin')))
  )
);

SELECT 'Migration 003 applied' AS status;

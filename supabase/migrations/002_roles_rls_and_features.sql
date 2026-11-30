-- ══════════════════════════════════════════════════════════
-- 002 — Role-aware RLS, parent linking, review workflow, storage
-- Run AFTER supabase/schema.sql. Safe to re-run.
-- Supabase Dashboard → SQL Editor → paste → Run
-- ══════════════════════════════════════════════════════════

-- ── Columns the app already uses ─────────────────────────
ALTER TABLE lessons   ADD COLUMN IF NOT EXISTS material_url TEXT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS image_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_payment ON subscriptions(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;

-- ── Role helpers (SECURITY DEFINER avoids RLS recursion on profiles) ──
CREATE OR REPLACE FUNCTION public.app_role() RETURNS user_role
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.is_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(app_role() IN ('admin', 'super_admin', 'content_mgr'), false)
$$;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(app_role() IN ('admin', 'super_admin'), false)
$$;

CREATE OR REPLACE FUNCTION public.can_view_student(sid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() = sid
      OR coalesce(app_role() IN ('teacher', 'admin', 'super_admin'), false)
      OR EXISTS (SELECT 1 FROM parent_student_links l WHERE l.parent_id = auth.uid() AND l.student_id = sid)
$$;

-- ── Profiles ─────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "profiles_select" ON profiles;
DROP POLICY IF EXISTS "profiles_insert_self" ON profiles;
DROP POLICY IF EXISTS "profiles_update_self" ON profiles;
DROP POLICY IF EXISTS "profiles_update_admin" ON profiles;

CREATE POLICY "profiles_select" ON profiles FOR SELECT USING (
  auth.uid() = id OR is_staff() OR (role = 'student' AND can_view_student(id))
);
-- Self sign-up can only pick a public role; admins promote others from /admin/users
CREATE POLICY "profiles_insert_self" ON profiles FOR INSERT WITH CHECK (
  auth.uid() = id AND role IN ('student', 'teacher', 'parent')
);
CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_update_admin" ON profiles FOR UPDATE USING (is_admin());

-- Block users from changing their own role / active flag
CREATE OR REPLACE FUNCTION public.protect_profile_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND NOT is_admin() AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Only admins can change roles';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_profile_role ON profiles;
CREATE TRIGGER trg_protect_profile_role BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_profile_role();

-- ── Curriculum: everyone signed in reads; staff write ────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['standards', 'subjects', 'chapters', 'questions'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_staff_write" ON %I', t, t);
    EXECUTE format('CREATE POLICY "%s_staff_write" ON %I FOR ALL USING (is_staff()) WITH CHECK (is_staff())', t, t);
  END LOOP;
END $$;

-- Students only see published lessons; staff see every status
DROP POLICY IF EXISTS "Public read lessons" ON lessons;
DROP POLICY IF EXISTS "lessons_read" ON lessons;
DROP POLICY IF EXISTS "lessons_staff_write" ON lessons;
CREATE POLICY "lessons_read" ON lessons FOR SELECT TO authenticated USING (status = 'published' OR is_staff());
CREATE POLICY "lessons_staff_write" ON lessons FOR ALL USING (is_staff()) WITH CHECK (is_staff());

-- ── Student activity: owner writes; teachers/parents/admins read ──
DROP POLICY IF EXISTS "Students own progress" ON lesson_progress;
DROP POLICY IF EXISTS "Students own quiz attempts" ON quiz_attempts;
DROP POLICY IF EXISTS "Students own attention" ON attention_sessions;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lesson_progress', 'quiz_attempts', 'attention_sessions', 'streaks'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_owner" ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_viewers" ON %I', t, t);
    EXECUTE format('CREATE POLICY "%s_owner" ON %I FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id)', t, t);
    EXECUTE format('CREATE POLICY "%s_viewers" ON %I FOR SELECT USING (can_view_student(student_id))', t, t);
  END LOOP;
END $$;

ALTER TABLE attention_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "snapshots_owner" ON attention_snapshots;
CREATE POLICY "snapshots_owner" ON attention_snapshots FOR ALL USING (
  EXISTS (SELECT 1 FROM attention_sessions s WHERE s.id = session_id AND can_view_student(s.student_id))
) WITH CHECK (
  EXISTS (SELECT 1 FROM attention_sessions s WHERE s.id = session_id AND s.student_id = auth.uid())
);

-- ── Subscriptions: owner + parents read, admins read all. Writes only via service role (API) ──
DROP POLICY IF EXISTS "Students own subscriptions" ON subscriptions;
DROP POLICY IF EXISTS "subscriptions_read" ON subscriptions;
CREATE POLICY "subscriptions_read" ON subscriptions FOR SELECT USING (
  auth.uid() = student_id OR is_admin()
  OR EXISTS (SELECT 1 FROM parent_student_links l WHERE l.parent_id = auth.uid() AND l.student_id = subscriptions.student_id)
);

-- ── Doubts ───────────────────────────────────────────────
DROP POLICY IF EXISTS "Doubt access" ON doubt_sessions;
DROP POLICY IF EXISTS "doubts_read" ON doubt_sessions;
DROP POLICY IF EXISTS "doubts_create" ON doubt_sessions;
DROP POLICY IF EXISTS "doubts_update" ON doubt_sessions;
CREATE POLICY "doubts_read" ON doubt_sessions FOR SELECT USING (
  auth.uid() = student_id OR auth.uid() = teacher_id
  OR (status = 'queued' AND app_role() IN ('teacher', 'admin', 'super_admin'))
  OR is_admin()
);
CREATE POLICY "doubts_create" ON doubt_sessions FOR INSERT WITH CHECK (auth.uid() = student_id AND status = 'queued');
-- Teachers accept queued doubts; participants resolve / rate
CREATE POLICY "doubts_update" ON doubt_sessions FOR UPDATE USING (
  auth.uid() = student_id OR auth.uid() = teacher_id
  OR (status = 'queued' AND app_role() IN ('teacher', 'admin', 'super_admin'))
);

DROP POLICY IF EXISTS "Doubt messages access" ON doubt_messages;
DROP POLICY IF EXISTS "messages_read" ON doubt_messages;
DROP POLICY IF EXISTS "messages_send" ON doubt_messages;
CREATE POLICY "messages_read" ON doubt_messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM doubt_sessions ds WHERE ds.id = session_id AND (ds.student_id = auth.uid() OR ds.teacher_id = auth.uid() OR is_admin()))
);
CREATE POLICY "messages_send" ON doubt_messages FOR INSERT WITH CHECK (
  sender_id = auth.uid() AND EXISTS (
    SELECT 1 FROM doubt_sessions ds WHERE ds.id = session_id AND ds.status = 'active'
      AND (ds.student_id = auth.uid() OR ds.teacher_id = auth.uid())
  )
);

-- Realtime for chat
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE doubt_messages;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- ── Parent ↔ student links ───────────────────────────────
ALTER TABLE parent_student_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "links_read" ON parent_student_links;
DROP POLICY IF EXISTS "links_delete" ON parent_student_links;
CREATE POLICY "links_read" ON parent_student_links FOR SELECT USING (parent_id = auth.uid() OR student_id = auth.uid() OR is_admin());
CREATE POLICY "links_delete" ON parent_student_links FOR DELETE USING (parent_id = auth.uid() OR is_admin());

-- Parents link a child by the phone number the child signs in with
CREATE OR REPLACE FUNCTION public.link_child_by_phone(child_phone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child uuid;
BEGIN
  IF app_role() <> 'parent' THEN RAISE EXCEPTION 'Only parent accounts can link children'; END IF;
  SELECT id INTO child FROM profiles
   WHERE role = 'student' AND (phone = child_phone OR phone = ltrim(child_phone, '+'))
   LIMIT 1;
  IF child IS NULL THEN RETURN NULL; END IF;
  INSERT INTO parent_student_links (parent_id, student_id, verified_at)
  VALUES (auth.uid(), child, now())
  ON CONFLICT (parent_id, student_id) DO NOTHING;
  RETURN child;
END $$;
GRANT EXECUTE ON FUNCTION public.link_child_by_phone(text) TO authenticated;

-- ── Storage buckets & policies ───────────────────────────
INSERT INTO storage.buckets (id, name, public) VALUES
  ('videos', 'videos', true), ('thumbnails', 'thumbnails', true), ('materials', 'materials', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "content_public_read" ON storage.objects;
DROP POLICY IF EXISTS "content_staff_write" ON storage.objects;
DROP POLICY IF EXISTS "content_staff_update" ON storage.objects;
DROP POLICY IF EXISTS "content_staff_delete" ON storage.objects;
CREATE POLICY "content_public_read" ON storage.objects FOR SELECT USING (bucket_id IN ('videos', 'thumbnails', 'materials'));
CREATE POLICY "content_staff_write" ON storage.objects FOR INSERT WITH CHECK (bucket_id IN ('videos', 'thumbnails', 'materials') AND public.is_staff());
CREATE POLICY "content_staff_update" ON storage.objects FOR UPDATE USING (bucket_id IN ('videos', 'thumbnails', 'materials') AND public.is_staff());
CREATE POLICY "content_staff_delete" ON storage.objects FOR DELETE USING (bucket_id IN ('videos', 'thumbnails', 'materials') AND public.is_staff());

SELECT 'Migration 002 applied' AS status;

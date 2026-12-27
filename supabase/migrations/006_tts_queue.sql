-- 006: free voice queue for lesson narration.
-- Lessons register every line they need; a nightly job records them within the Gemini free allowance.
create table if not exists public.tts_queue (
  path        text primary key,          -- storage path in bucket tts-cache (model/lang/hash.wav)
  lang        text not null check (lang in ('en', 'ta')),
  text        text not null,
  status      text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  attempts    int  not null default 0,
  last_error  text,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists tts_queue_pending_idx on public.tts_queue (status, created_at);

-- Server-only table: RLS on, no policies, so only the service role can read or write it.
alter table public.tts_queue enable row level security;

select 'Migration 006 applied' as result;

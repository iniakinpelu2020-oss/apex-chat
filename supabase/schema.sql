-- Apex Chat · Supabase additive schema
-- Safe to run on the same Supabase project used by pulse-chat (idempotent).
-- Open Supabase Dashboard -> SQL Editor -> New query -> Run.

-- Optional persistent call log table for WebRTC voice/video calls
create table if not exists public.apex_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('voice', 'video')),
  missed boolean not null default false,
  duration_sec integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists apex_calls_caller_idx on public.apex_calls (caller_id, created_at desc);
create index if not exists apex_calls_callee_idx on public.apex_calls (callee_id, created_at desc);

alter table public.apex_calls enable row level security;

drop policy if exists "apex_calls_select_own" on public.apex_calls;
create policy "apex_calls_select_own" on public.apex_calls
  for select to authenticated
  using (caller_id = auth.uid() or callee_id = auth.uid());

drop policy if exists "apex_calls_insert_own" on public.apex_calls;
create policy "apex_calls_insert_own" on public.apex_calls
  for insert to authenticated
  with check (caller_id = auth.uid());

-- Optional bio/about column on profiles
alter table public.profiles add column if not exists about text not null default 'Hey there! I am using Apex Chat.';

-- Enable realtime on apex_calls
do $$ begin alter publication supabase_realtime add table public.apex_calls; exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';

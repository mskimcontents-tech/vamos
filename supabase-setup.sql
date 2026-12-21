-- ¡Vamos! — 사용자별 진도 저장 테이블
-- Supabase 대시보드 → SQL Editor → New query 에 전부 붙여 넣고 Run 을 누르세요.

create table if not exists public.progress (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 각자 자기 진도만 읽고 쓸 수 있게 막아 두는 설정 (꼭 필요해요!)
alter table public.progress enable row level security;

drop policy if exists "read own progress"   on public.progress;
drop policy if exists "insert own progress" on public.progress;
drop policy if exists "update own progress" on public.progress;

create policy "read own progress"   on public.progress for select using (auth.uid() = user_id);
create policy "insert own progress" on public.progress for insert with check (auth.uid() = user_id);
create policy "update own progress" on public.progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 로그인한 사용자가 앱(Data API)에서 이 테이블을 쓸 수 있게 허용 (새 Supabase 프로젝트는 이게 꼭 필요해요)
grant select, insert, update on public.progress to authenticated;

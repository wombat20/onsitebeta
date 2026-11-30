-- 공고(행사)를 마스터 화면에서 그때그때 추가할 수 있게 해요.
--
-- 지금까지: 계정(members)은 공고 하나(event_code)에만 속했고, 공고는 마이그레이션의 seed 로만 만들 수 있었어요.
-- 이제부터:
--   1) events.place            : 면접 장소 (운영자 화면 '마이' 탭)
--   2) public.event_masters    : 마스터가 추가로 맡은 공고 (계정이 속한 공고 = members.event_code 는 그대로 '홈')
--                                행 추가·삭제는 서버 함수(admin-ops · service_role)만 해요
--   3) private.is_member / is_master : 홈 공고 + event_masters 에 있는 공고
--   4) sync_pull               : 공고 이름·기관·면접일·장소를 함께 돌려주고,
--                                그 공고를 맡은 마스터(홈이 다른 공고여도)를 members 에 포함
-- 이전 클라이언트와 그대로 호환돼요 (기존 공고의 접근 범위는 달라지지 않아요).

-- ---------------------------------------------------------------- 1) events.place
alter table public.events add column if not exists place text;

-- ---------------------------------------------------------------- 2) event_masters
create table if not exists public.event_masters (
  event_code text not null references public.events(code) on delete cascade,
  user_id    uuid not null references public.members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_code, user_id)
);
create index if not exists event_masters_user_idx on public.event_masters (user_id);

alter table public.event_masters enable row level security;
revoke all on public.event_masters from public, anon, authenticated;
grant select on public.event_masters to authenticated;

-- ---------------------------------------------------------------- 3) membership helpers
-- Active member of event ev: (home event) or (master with an event_masters row), not disabled, password changed.
create or replace function private.is_member(ev text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.user_id = (select auth.uid())
      and not m.disabled
      and not m.must_change
      and (
        m.event_code = ev
        or (m.kind = 'master' and exists (
              select 1 from public.event_masters em
              where em.event_code = ev and em.user_id = m.user_id))
      )
  );
$$;

-- Active master of event ev.
create or replace function private.is_master(ev text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.user_id = (select auth.uid())
      and m.kind = 'master'
      and not m.disabled
      and not m.must_change
      and (
        m.event_code = ev
        or exists (
              select 1 from public.event_masters em
              where em.event_code = ev and em.user_id = m.user_id)
      )
  );
$$;

revoke all on function private.is_member(text) from public, anon;
revoke all on function private.is_master(text) from public, anon;
grant execute on function private.is_member(text) to authenticated, service_role;
grant execute on function private.is_master(text) to authenticated, service_role;

-- event_masters: 내 행, 그리고 내가 마스터인 공고의 행만 보여요 (쓰기 정책 없음 = 서버 함수만)
drop policy if exists event_masters_select on public.event_masters;
create policy event_masters_select on public.event_masters
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_master(event_code)));

-- ---------------------------------------------------------------- 4) sync_pull
-- SECURITY INVOKER 그대로: 호출한 사용자의 RLS가 적용돼요.
create or replace function public.sync_pull(p_ev text, p_since timestamptz, p_log_after bigint default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'now', now(),
    'event', (select jsonb_build_object('reset_at', e.reset_at, 'title', e.title, 'org', e.org,
                                        'event_date', e.event_date, 'place', e.place)
                from public.events e where e.code = p_ev),
    'roster', (select jsonb_build_object('v', r.v, 'updated_at', r.updated_at) from public.roster r where r.event_code = p_ev),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('no', a.no, 'data', a.data))
                        from public.apps a where a.event_code = p_ev and a.updated_at >= p_since), '[]'::jsonb),
    'conduct', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'data', c.data))
                        from public.conduct c where c.event_code = p_ev and c.updated_at >= p_since), '[]'::jsonb),
    'extra', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data))
                        from public.extra x where x.event_code = p_ev and x.updated_at >= p_since), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(to_jsonb(m)) from public.members m
                          where m.event_code = p_ev
                             or exists (select 1 from public.event_masters em
                                         where em.event_code = p_ev and em.user_id = m.user_id)), '[]'::jsonb),
    'secrets', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'temp_pw', s.temp_pw))
                        from public.op_secrets s where s.event_code = p_ev), '[]'::jsonb),
    'log', case when p_log_after is null then '[]'::jsonb
                else coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'k', l.k, 'at', l.at, 'who', l.who, 'txt', l.txt) order by l.id)
                                 from public.log l where l.event_code = p_ev and l.id > p_log_after), '[]'::jsonb) end
  );
$$;

revoke all on function public.sync_pull(text, timestamptz, bigint) from public, anon;
grant execute on function public.sync_pull(text, timestamptz, bigint) to authenticated;

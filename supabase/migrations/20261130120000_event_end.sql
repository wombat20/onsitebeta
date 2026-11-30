-- 면접이 여러 날에 걸친 공고: 면접 종료일 (event_date = 시작일 · event_end 가 비면 하루짜리)
alter table public.events add column if not exists event_end text;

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
                                        'event_date', e.event_date, 'event_end', e.event_end, 'place', e.place)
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

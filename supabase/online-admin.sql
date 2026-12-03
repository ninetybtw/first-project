-- ArmLexPrep — число «онлайн» только в админке. Выполнить один раз, ПОСЛЕ online.sql:
--   curl -s https://raw.githubusercontent.com/ninetybtw/armlp/main/supabase/online-admin.sql | docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1
--   docker restart supabase-rest
--
-- На сайте счётчика больше нет. Вошедшие пользователи по-прежнему
-- отмечаются через presence_ping() (script.js), а сколько их на сайте,
-- видят только администраторы и модераторы: admin_online_stats() отдаёт
-- число активных за 5 минут, за час и за сутки. Гости не считаются.
-- Публичный online_count() закрыт.

create or replace function public.admin_online_stats()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not (public.is_admin() or public.is_moderator()) then
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object(
    'now', (select count(*) from public.user_presence where last_seen > now() - interval '5 minutes'),
    'hour', (select count(*) from public.user_presence where last_seen > now() - interval '1 hour'),
    'day', (select count(*) from public.user_presence where last_seen > now() - interval '1 day')
  );
end;
$$;

revoke all on function public.admin_online_stats() from public, anon;
grant execute on function public.admin_online_stats() to authenticated;

revoke execute on function public.online_count() from public, anon, authenticated;

notify pgrst, 'reload schema';

update ai_modules set enabled=true where slug in ('data','voice');

create function admin_users() returns table(email text, joined timestamptz, role text, tasks bigint)
language sql stable security definer set search_path=public as $$
  select u.email::text, u.created_at, (select max(role)::text from user_roles r where r.user_id=u.id),
         (select count(*) from ai_tasks t where t.user_id=u.id)
  from auth.users u where is_admin() order by u.created_at desc limit 100 $$;

create function admin_logs() returns table(at timestamptz, email text, module text, status text, error text)
language sql stable security definer set search_path=public as $$
  select t.created_at, u.email::text, t.module, t.status, t.error
  from ai_tasks t join auth.users u on u.id=t.user_id where is_admin() order by t.created_at desc limit 50 $$;

create function admin_stats() returns json language sql stable security definer set search_path=public as $$
  select case when is_admin() then json_build_object(
    'users',(select count(*) from auth.users), 'tasks',(select count(*) from ai_tasks),
    'today',(select count(*) from ai_tasks where created_at > now()-interval '24 hours'),
    'errors',(select count(*) from ai_tasks where status='error')) end $$;

revoke execute on function admin_users(), admin_logs(), admin_stats() from public, anon;
grant execute on function admin_users(), admin_logs(), admin_stats() to authenticated;

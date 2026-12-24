update ai_modules set enabled=true where slug='image';

create table notifications(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade,
  title text not null check (char_length(title)<=100), body text check (char_length(body)<=500), created_at timestamptz default now());
create table notification_reads(user_id uuid references auth.users on delete cascade, notification_id uuid references notifications on delete cascade, primary key(user_id,notification_id));
create table system_settings(key text primary key, value jsonb not null);
insert into system_settings values('maintenance','false');
create table admin_activity_logs(id uuid primary key default gen_random_uuid(), admin_id uuid, action text not null, detail text, created_at timestamptz default now());
create table user_files(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, path text not null, kind text not null, prompt text, created_at timestamptz default now());
create index on user_files(user_id, created_at desc);

alter table notifications enable row level security; alter table notification_reads enable row level security;
alter table system_settings enable row level security; alter table admin_activity_logs enable row level security; alter table user_files enable row level security;
create policy n_read on notifications for select to authenticated using(user_id is null or user_id=auth.uid());
create policy n_admin on notifications for insert to authenticated with check(is_admin());
create policy nr_own on notification_reads for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy s_read on system_settings for select to authenticated using(true);
create policy s_admin on system_settings for update to authenticated using(is_admin()) with check(is_admin());
create policy l_admin on admin_activity_logs for select to authenticated using(is_admin());
create policy f_own on user_files for select to authenticated using(user_id=auth.uid());
create policy f_del on user_files for delete to authenticated using(user_id=auth.uid());

insert into storage.buckets(id,name,public) values('images','images',false) on conflict do nothing;
create policy img_read on storage.objects for select to authenticated using(bucket_id='images' and (storage.foldername(name))[1]=auth.uid()::text);

create function log_change() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into admin_activity_logs(admin_id,action,detail) values(auth.uid(), tg_table_name||' đổi', coalesce(new.slug, new.key)||' = '||coalesce(new.enabled::text,new.value::text)); return new; end $$;
create trigger log_modules after update of enabled on ai_modules for each row execute function log_change();
create trigger log_settings after update on system_settings for each row execute function log_change();

create function admin_set_role(target_email text, new_role app_role) returns void language plpgsql security definer set search_path=public as $$
declare uid uuid;
begin
  if not exists(select 1 from user_roles where user_id=auth.uid() and role='super_admin') then raise exception 'Chỉ Super Admin được đổi quyền'; end if;
  select id into uid from auth.users where email=target_email;
  if uid is null then raise exception 'Không tìm thấy email'; end if;
  if uid=auth.uid() then raise exception 'Không tự đổi quyền của chính mình'; end if;
  delete from user_roles where user_id=uid and role<>'user';
  if new_role<>'user' then insert into user_roles values(uid,new_role); end if;
  insert into admin_activity_logs(admin_id,action,detail) values(auth.uid(),'đổi quyền',target_email||' → '||new_role);
end $$;
revoke execute on function admin_set_role(text,app_role) from public, anon;
grant execute on function admin_set_role(text,app_role) to authenticated;

create type app_role as enum ('user','admin','super_admin');
create table profiles(id uuid primary key references auth.users on delete cascade, display_name text, created_at timestamptz default now());
create table user_roles(user_id uuid references auth.users on delete cascade, role app_role not null, primary key(user_id,role));
create table ai_modules(slug text primary key, name text not null, enabled boolean not null default false, sort int);
create table ai_tasks(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, module text not null references ai_modules, prompt text not null, status text not null default 'pending', error text, created_at timestamptz default now());
create table ai_task_results(task_id uuid primary key references ai_tasks on delete cascade, content text not null);
create index on ai_tasks(user_id, created_at desc);

create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from user_roles where user_id=auth.uid() and role in ('admin','super_admin')) $$;
create function on_new_user() returns trigger language plpgsql security definer set search_path=public as
$$ begin insert into profiles(id) values(new.id); insert into user_roles values(new.id,'user'); return new; end $$;
create trigger new_user after insert on auth.users for each row execute function on_new_user();

alter table profiles enable row level security;
alter table user_roles enable row level security;
alter table ai_modules enable row level security;
alter table ai_tasks enable row level security;
alter table ai_task_results enable row level security;
create policy own_profile on profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own_roles on user_roles for select to authenticated using(user_id=auth.uid());
create policy read_modules on ai_modules for select to authenticated using(true);
create policy admin_modules on ai_modules for update to authenticated using(is_admin()) with check(is_admin());
create policy own_tasks on ai_tasks for select to authenticated using(user_id=auth.uid());
create policy own_results on ai_task_results for select to authenticated using(exists(select 1 from ai_tasks t where t.id=task_id and t.user_id=auth.uid()));

insert into ai_modules(slug,name,enabled,sort) values
('writer','OMNIA WRITER',true,1),('image','OMNIA IMAGE',false,2),('document','OMNIA DOCUMENT',true,3),('translate','OMNIA TRANSLATE',true,4),
('solver','OMNIA SOLVER',true,5),('slides','OMNIA SLIDES',false,6),('coder','OMNIA CODER',true,7),('research','OMNIA RESEARCH',false,8),
('voice','OMNIA VOICE',false,9),('video','OMNIA VIDEO',false,10),('data','OMNIA DATA',false,11),('ideas','OMNIA IDEAS',true,12);

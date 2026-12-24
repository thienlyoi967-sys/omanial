insert into ai_modules(slug,name,enabled,sort) values('creator','OMNIA AI CREATOR',true,13);
create table ai_bots(id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check(char_length(name) between 1 and 60), description text not null default '' check(char_length(description)<=300),
  category text not null default 'Khác' check(char_length(category)<=40), avatar text check(char_length(avatar)<=60000),
  role_task text not null default '' check(char_length(role_task)<=2000), style text not null default '' check(char_length(style)<=300),
  personality text not null default '' check(char_length(personality)<=300), language text not null default 'Tiếng Việt' check(char_length(language)<=40),
  detail text not null default 'Vừa phải' check(char_length(detail)<=40), rules text not null default '' check(char_length(rules)<=2000),
  model text not null default '' check(char_length(model)<=80), use_knowledge boolean not null default true, share_knowledge boolean not null default false,
  use_clock boolean not null default false, visibility text not null default 'private' check(visibility in ('private','public')),
  updated_at timestamptz not null default now());
create table ai_bot_versions(id bigint generated always as identity primary key, bot_id uuid not null references ai_bots on delete cascade, config jsonb not null, created_at timestamptz default now());
create table ai_knowledge(id uuid primary key default gen_random_uuid(), bot_id uuid not null references ai_bots on delete cascade,
  owner_id uuid not null default auth.uid(), name text not null, content text not null check(char_length(content)<=100000), unique(bot_id,name));
alter table ai_bots enable row level security; alter table ai_bot_versions enable row level security; alter table ai_knowledge enable row level security;
create policy bot_own on ai_bots for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy ver_own on ai_bot_versions for select to authenticated using(exists(select 1 from ai_bots b where b.id=bot_id and b.owner_id=auth.uid()));
create policy kn_own on ai_knowledge for all to authenticated using(owner_id=auth.uid())
  with check(owner_id=auth.uid() and exists(select 1 from ai_bots b where b.id=bot_id and b.owner_id=auth.uid()));
create function bot_version() returns trigger language plpgsql security definer set search_path=public as $$
begin if to_jsonb(old)-'updated_at'-'visibility' <> to_jsonb(new)-'updated_at'-'visibility' then
  insert into ai_bot_versions(bot_id,config) values(old.id,to_jsonb(old)); end if; new.updated_at=now(); return new; end $$;
create trigger bot_ver before update on ai_bots for each row execute function bot_version();
create function public_bot(bot uuid) returns table(name text, description text, avatar text) language sql stable security definer set search_path=public as
$$ select b.name,b.description,b.avatar from ai_bots b where b.id=bot and b.visibility='public' $$;
revoke execute on function public_bot(uuid) from public, anon; grant execute on function public_bot(uuid) to authenticated;

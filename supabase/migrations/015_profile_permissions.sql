-- 每會員功能覆寫：{ "allow": ["racing.analyze", ...], "deny": ["sync.hkjc", ...] }
alter table public.profiles
  add column if not exists permissions jsonb not null default '{}'::jsonb;

comment on column public.profiles.permissions is
  'JSON: optional allow/deny arrays of feature ids; admin API (service role) only';

-- 一般使用者不得自行改 permissions（與 plan 相同策略）
create or replace function public.profiles_guard_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.email := old.email;
    new.id := old.id;
    new.created_at := old.created_at;
    new.plan := old.plan;
    new.permissions := coalesce(old.permissions, '{}'::jsonb);
  end if;
  return new;
end;
$$;
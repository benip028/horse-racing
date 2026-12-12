-- 一般會員不得自行修改 plan（僅 service role / SQL Editor 可調整）
create or replace function public.profiles_guard_plan()
returns trigger
language plpgsql
as $$
begin
  if old.plan is distinct from new.plan and auth.uid() is not null then
    new.plan := old.plan;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_plan on public.profiles;

create trigger profiles_guard_plan
  before update on public.profiles
  for each row
  execute function public.profiles_guard_plan();

-- 僅允許使用者更新 display_name（plan 由觸發器鎖定）
create or replace function public.profiles_guard_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.email := old.email;
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_columns on public.profiles;

create trigger profiles_guard_columns
  before update on public.profiles
  for each row
  execute function public.profiles_guard_columns();
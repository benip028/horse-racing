-- 指定管理員信箱（註冊時自動 admin，並升級既有帳戶）
create or replace function public.resolve_member_plan(user_email text)
returns public.member_plan
language sql
immutable
as $$
  select case
    when lower(trim(coalesce(user_email, ''))) = 'benip028@gmail.com' then 'admin'::public.member_plan
    else 'free'::public.member_plan
  end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_plan public.member_plan;
begin
  resolved_plan := public.resolve_member_plan(new.email);

  insert into public.profiles (id, email, display_name, plan)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    resolved_plan
  );
  return new;
end;
$$;

-- 已註冊帳戶：依 auth.users 或 profiles.email 升級
update public.profiles p
set plan = 'admin'
from auth.users u
where p.id = u.id
  and lower(trim(u.email)) = 'benip028@gmail.com';

update public.profiles
set plan = 'admin'
where lower(trim(email)) = 'benip028@gmail.com';
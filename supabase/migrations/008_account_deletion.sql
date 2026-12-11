-- Keep a record when someone deletes their account, then reset the profile
-- so the same login starts onboarding again.

create table if not exists public.deleted_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  phone text,
  email text,
  parent_name text,
  pet_name text,
  reason text not null,
  details text,
  deleted_at timestamptz not null default now()
);

alter table public.deleted_accounts enable row level security;

drop policy if exists "admins_read_deleted_accounts" on public.deleted_accounts;
create policy "admins_read_deleted_accounts"
  on public.deleted_accounts for select to authenticated
  using (public.is_admin());

create or replace function public.delete_own_account(p_reason text, p_details text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_email text;
  v_parent text;
  v_pet text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A delete reason is required';
  end if;

  select phone, email into v_phone, v_email from public.profiles where id = v_uid;
  select name into v_parent from public.parent_details where user_id = v_uid;
  select name into v_pet from public.pets where owner_id = v_uid and is_primary = true limit 1;

  insert into public.deleted_accounts (user_id, phone, email, parent_name, pet_name, reason, details)
  values (v_uid, v_phone, v_email, v_parent, v_pet, trim(p_reason), nullif(trim(coalesce(p_details, '')), ''));

  delete from public.pets where owner_id = v_uid;
  delete from public.parent_details where user_id = v_uid;
  delete from public.discover_preferences where user_id = v_uid;
  delete from public.swipes where swiper_id = v_uid;

  update public.matches
  set unmatched_at = now(), unmatched_by = v_uid
  where unmatched_at is null and (user_a_id = v_uid or user_b_id = v_uid);

  update public.profiles
  set
    neighborhood = null,
    latitude = null,
    longitude = null,
    onboarding_step = 'pet',
    notifications_enabled = true,
    is_verified = false,
    updated_at = now()
  where id = v_uid;
end;
$$;

revoke all on function public.delete_own_account(text, text) from public;
grant execute on function public.delete_own_account(text, text) to authenticated;

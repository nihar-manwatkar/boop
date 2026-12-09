-- Harden RLS so users cannot self-promote, scrape private profile fields,
-- or rewrite match identity columns. Safe to re-run.

-- ─── Profiles: full rows only for self/admin; public card for everyone else ──
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "users_update_own_profile" on public.profiles;
drop policy if exists "admins_update_profiles" on public.profiles;
drop policy if exists "users_insert_own_profile" on public.profiles;

create policy "profiles_select_own_or_admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create or replace function public.profiles_lock_privileged_fields()
returns trigger
language plpgsql
as $$
begin
  if not public.is_admin() then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.is_verified is distinct from old.is_verified
       or new.is_seed is distinct from old.is_seed then
      raise exception 'Privileged profile fields cannot be changed';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_lock_privileged_fields on public.profiles;
create trigger profiles_lock_privileged_fields
  before update on public.profiles
  for each row execute function public.profiles_lock_privileged_fields();

-- Non-admins may update their own row but cannot change role/status/verification.
create policy "users_update_own_profile"
  on public.profiles for update to authenticated
  using (id = auth.uid() and role = 'user')
  with check (id = auth.uid() and role = 'user' and status = 'active');

create policy "admins_update_profiles"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "users_insert_own_profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid() and role = 'user' and status = 'active');

-- Safe public card used when enriching matches / social UI (no phone/email/coords/role).
create or replace view public.profile_public
with (security_invoker = true)
as
select
  id,
  city,
  neighborhood,
  is_verified,
  status,
  onboarding_step
from public.profiles
where status = 'active';

grant select on public.profile_public to authenticated;

-- ─── Matches: participants can update, but identity columns are immutable ──
drop policy if exists "Match update participants" on public.matches;
drop policy if exists "match_update_participants" on public.matches;

create or replace function public.matches_prevent_identity_rewrite()
returns trigger
language plpgsql
as $$
begin
  if new.id is distinct from old.id
     or new.user_a_id is distinct from old.user_a_id
     or new.user_b_id is distinct from old.user_b_id
     or new.pet_a_id is distinct from old.pet_a_id
     or new.pet_b_id is distinct from old.pet_b_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Match identity fields are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists matches_prevent_identity_rewrite on public.matches;
create trigger matches_prevent_identity_rewrite
  before update on public.matches
  for each row execute function public.matches_prevent_identity_rewrite();

create policy "match_update_participants"
  on public.matches for update to authenticated
  using (user_a_id = auth.uid() or user_b_id = auth.uid() or public.is_admin())
  with check (user_a_id = auth.uid() or user_b_id = auth.uid() or public.is_admin());

-- ─── Storage: stop anonymous listing of the pet-photos bucket ───────────────
update storage.buckets
set public = false
where id = 'pet-photos';

drop policy if exists "Anyone can view pet photos" on storage.objects;
drop policy if exists "Authenticated view pet photos" on storage.objects;

create policy "Authenticated view pet photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'pet-photos');

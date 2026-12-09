-- Boop Phase 1 schema: auth profiles, pets, matching, chat, safety, admin, analytics

create extension if not exists "pgcrypto";

-- ─── Enums ───────────────────────────────────────────────
create type public.user_role as enum ('user', 'admin');
create type public.user_status as enum ('active', 'suspended', 'banned');
create type public.pet_size as enum ('small', 'medium', 'large');
create type public.pet_energy as enum ('chill', 'moderate', 'high');
create type public.swipe_action as enum ('pass', 'like', 'superlike', 'save');
create type public.report_status as enum ('open', 'resolved', 'dismissed');
create type public.notification_type as enum (
  'new_like', 'match', 'message', 'nearby', 'profile_viewed', 'daily_picks', 'promo', 'system'
);

-- ─── Profiles (1:1 with auth.users) ───────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text,
  email text,
  role public.user_role not null default 'user',
  status public.user_status not null default 'active',
  city text not null default 'Mumbai',
  neighborhood text,
  latitude double precision,
  longitude double precision,
  notifications_enabled boolean not null default true,
  onboarding_step text not null default 'pet'
    check (onboarding_step in ('pet', 'parent', 'prefs', 'done')),
  is_verified boolean not null default false,
  is_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Pets ────────────────────────────────────────────────
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  breed text not null default 'Mixed Breed',
  age integer not null default 1 check (age >= 0 and age <= 30),
  size public.pet_size not null default 'medium',
  energy public.pet_energy not null default 'moderate',
  bio text not null default '',
  prompts jsonb not null default '[]'::jsonb,
  traits text[] not null default '{}',
  purposes text[] not null default '{}',
  photos text[] not null default '{}',
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pets_owner_idx on public.pets(owner_id);

-- ─── Parent details ──────────────────────────────────────
create table public.parent_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  name text not null,
  age integer not null default 25 check (age >= 18 and age <= 100),
  gender text,
  interests text[] not null default '{}',
  bio text not null default '',
  photo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Discover preferences ─────────────────────────────────
create table public.discover_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  max_distance_km integer not null default 10 check (max_distance_km between 1 and 50),
  min_pet_age integer not null default 0,
  max_pet_age integer not null default 20,
  intents text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Swipes ───────────────────────────────────────────────
-- target_pet_id / target_owner_id are soft refs so seed_catalog pets can be swiped too
create table public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references public.profiles(id) on delete cascade,
  target_pet_id uuid not null,
  target_owner_id uuid not null,
  action public.swipe_action not null,
  created_at timestamptz not null default now(),
  unique (swiper_id, target_pet_id)
);

create index swipes_swiper_idx on public.swipes(swiper_id);
create index swipes_target_owner_idx on public.swipes(target_owner_id);

-- ─── Matches ──────────────────────────────────────────────
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a_id uuid not null references public.profiles(id) on delete cascade,
  user_b_id uuid not null references public.profiles(id) on delete cascade,
  pet_a_id uuid not null references public.pets(id) on delete cascade,
  pet_b_id uuid not null references public.pets(id) on delete cascade,
  unmatched_by uuid references public.profiles(id),
  unmatched_at timestamptz,
  created_at timestamptz not null default now(),
  constraint matches_ordered check (user_a_id < user_b_id),
  unique (user_a_id, user_b_id)
);

create index matches_user_a_idx on public.matches(user_a_id);
create index matches_user_b_idx on public.matches(user_b_id);

-- ─── Messages ─────────────────────────────────────────────
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) > 0 and char_length(text) <= 2000),
  created_at timestamptz not null default now()
);

create index messages_match_idx on public.messages(match_id, created_at);

-- ─── Blocks / Reports ─────────────────────────────────────
create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  reason text not null,
  details text,
  status public.report_status not null default 'open',
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index reports_status_idx on public.reports(status);

-- ─── Notifications ────────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- ─── Analytics events ─────────────────────────────────────
create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  event_name text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index analytics_events_name_idx on public.analytics_events(event_name, created_at desc);

-- ─── Updated_at helper ────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger pets_updated before update on public.pets
  for each row execute function public.set_updated_at();
create trigger parent_details_updated before update on public.parent_details
  for each row execute function public.set_updated_at();
create trigger discover_preferences_updated before update on public.discover_preferences
  for each row execute function public.set_updated_at();

-- ─── Auto-create profile on signup ────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, phone, email)
  values (
    new.id,
    new.phone,
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Mutual match on like ─────────────────────────────────
create or replace function public.process_swipe(
  p_target_pet_id uuid,
  p_action public.swipe_action
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_swiper uuid := auth.uid();
  v_target_owner uuid;
  v_target_pet public.pets%rowtype;
  v_my_pet public.pets%rowtype;
  v_user_a uuid;
  v_user_b uuid;
  v_pet_a uuid;
  v_pet_b uuid;
  v_match_id uuid;
  v_is_match boolean := false;
  v_reciprocal public.swipes%rowtype;
begin
  if v_swiper is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_target_pet from public.pets where id = p_target_pet_id;
  if not found then
    raise exception 'Pet not found';
  end if;

  v_target_owner := v_target_pet.owner_id;
  if v_target_owner = v_swiper then
    raise exception 'Cannot swipe on your own pet';
  end if;

  -- Blocked either way?
  if exists (
    select 1 from public.blocks
    where (blocker_id = v_swiper and blocked_id = v_target_owner)
       or (blocker_id = v_target_owner and blocked_id = v_swiper)
  ) then
    raise exception 'Blocked';
  end if;

  insert into public.swipes (swiper_id, target_pet_id, target_owner_id, action)
  values (v_swiper, p_target_pet_id, v_target_owner, p_action)
  on conflict (swiper_id, target_pet_id) do update set action = excluded.action;

  if p_action in ('like', 'superlike') then
    -- Notify target of like (non-match)
    insert into public.notifications (user_id, type, title, body, data)
    values (
      v_target_owner,
      'new_like',
      'New sniff!',
      'Someone liked your pup',
      jsonb_build_object('from_user_id', v_swiper, 'pet_id', p_target_pet_id)
    );

    select * into v_my_pet
    from public.pets
    where owner_id = v_swiper and is_primary = true
    order by created_at asc
    limit 1;

    if found then
      select * into v_reciprocal
      from public.swipes
      where swiper_id = v_target_owner
        and target_pet_id = v_my_pet.id
        and action in ('like', 'superlike');

      if found then
        v_is_match := true;
        if v_swiper < v_target_owner then
          v_user_a := v_swiper; v_user_b := v_target_owner;
          v_pet_a := v_my_pet.id; v_pet_b := p_target_pet_id;
        else
          v_user_a := v_target_owner; v_user_b := v_swiper;
          v_pet_a := p_target_pet_id; v_pet_b := v_my_pet.id;
        end if;

        insert into public.matches (user_a_id, user_b_id, pet_a_id, pet_b_id)
        values (v_user_a, v_user_b, v_pet_a, v_pet_b)
        on conflict (user_a_id, user_b_id) do update
          set unmatched_by = null, unmatched_at = null
        returning id into v_match_id;

        insert into public.notifications (user_id, type, title, body, data)
        values
          (v_swiper, 'match', 'It''s a Boop!', 'You and another pup matched', jsonb_build_object('match_id', v_match_id)),
          (v_target_owner, 'match', 'It''s a Boop!', 'You and another pup matched', jsonb_build_object('match_id', v_match_id));
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'is_match', v_is_match,
    'match_id', v_match_id
  );
end;
$$;

-- ─── Discover feed RPC ────────────────────────────────────
create or replace function public.get_discover_feed(p_limit integer default 20)
returns table (
  pet_id uuid,
  owner_id uuid,
  name text,
  breed text,
  age integer,
  size public.pet_size,
  energy public.pet_energy,
  bio text,
  traits text[],
  purposes text[],
  photos text[],
  distance_km double precision,
  owner_name text,
  owner_age integer,
  owner_bio text,
  owner_photo text,
  neighborhood text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_max_dist integer := 25;
  v_intents text[];
  v_min_age integer := 0;
  v_max_age integer := 20;
  v_lat double precision;
  v_lng double precision;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select max_distance_km, intents, min_pet_age, max_pet_age
    into v_max_dist, v_intents, v_min_age, v_max_age
  from public.discover_preferences where user_id = v_uid;

  select latitude, longitude into v_lat, v_lng from public.profiles where id = v_uid;

  return query
  select
    p.id,
    p.owner_id,
    p.name,
    p.breed,
    p.age,
    p.size,
    p.energy,
    p.bio,
    p.traits,
    p.purposes,
    p.photos,
    case
      when v_lat is not null and pr.latitude is not null then
        -- Haversine approx in km
        6371 * 2 * asin(sqrt(
          power(sin(radians((pr.latitude - v_lat) / 2)), 2) +
          cos(radians(v_lat)) * cos(radians(pr.latitude)) *
          power(sin(radians((pr.longitude - v_lng) / 2)), 2)
        ))
      else coalesce(
        -- seed distances via hash for demo feel
        (abs(('x' || substr(md5(p.id::text || v_uid::text), 1, 8))::bit(32)::int) % 90) / 10.0 + 0.5,
        5.0
      )
    end as distance_km,
    pd.name,
    pd.age,
    pd.bio,
    pd.photo,
    coalesce(pr.neighborhood, pr.city)
  from public.pets p
  join public.profiles pr on pr.id = p.owner_id
  left join public.parent_details pd on pd.user_id = p.owner_id
  where p.owner_id <> v_uid
    and p.is_primary = true
    and pr.status = 'active'
    and pr.onboarding_step = 'done'
    and not exists (
      select 1 from public.swipes s
      where s.swiper_id = v_uid and s.target_pet_id = p.id
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = v_uid and b.blocked_id = p.owner_id)
         or (b.blocker_id = p.owner_id and b.blocked_id = v_uid)
    )
    and p.age between coalesce(v_min_age, 0) and coalesce(v_max_age, 20)
    and (
      v_intents is null
      or cardinality(v_intents) = 0
      or p.purposes && v_intents
    )
  order by distance_km asc nulls last
  limit greatest(1, least(p_limit, 50));
end;
$$;

-- ─── Admin check helper ───────────────────────────────────
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

-- ─── RLS ──────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.pets enable row level security;
alter table public.parent_details enable row level security;
alter table public.discover_preferences enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.analytics_events enable row level security;

-- Profiles: full rows only for self/admin (public cards come from profile_public view).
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

create trigger profiles_lock_privileged_fields
  before update on public.profiles
  for each row execute function public.profiles_lock_privileged_fields();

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

-- Pets: visible to authenticated; owners manage own
create policy "Pets readable"
  on public.pets for select to authenticated
  using (true);

create policy "Owners manage pets"
  on public.pets for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- Parent details
create policy "Parent details readable"
  on public.parent_details for select to authenticated
  using (true);

create policy "Own parent details"
  on public.parent_details for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- Preferences
create policy "Own preferences"
  on public.discover_preferences for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- Swipes
create policy "Own swipes"
  on public.swipes for select to authenticated
  using (swiper_id = auth.uid() or target_owner_id = auth.uid() or public.is_admin());

create policy "Insert own swipes"
  on public.swipes for insert to authenticated
  with check (swiper_id = auth.uid());

-- Matches
create policy "Match participants"
  on public.matches for select to authenticated
  using (user_a_id = auth.uid() or user_b_id = auth.uid() or public.is_admin());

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

create trigger matches_prevent_identity_rewrite
  before update on public.matches
  for each row execute function public.matches_prevent_identity_rewrite();

create policy "match_update_participants"
  on public.matches for update to authenticated
  using (user_a_id = auth.uid() or user_b_id = auth.uid() or public.is_admin())
  with check (user_a_id = auth.uid() or user_b_id = auth.uid() or public.is_admin());

-- Messages
create policy "Match messages readable"
  on public.messages for select to authenticated
  using (
    public.is_admin() or exists (
      select 1 from public.matches m
      where m.id = match_id
        and m.unmatched_at is null
        and (m.user_a_id = auth.uid() or m.user_b_id = auth.uid())
    )
  );

create policy "Send messages in match"
  on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid() and exists (
      select 1 from public.matches m
      where m.id = match_id
        and m.unmatched_at is null
        and (m.user_a_id = auth.uid() or m.user_b_id = auth.uid())
    )
  );

-- Blocks
create policy "Own blocks"
  on public.blocks for all to authenticated
  using (blocker_id = auth.uid() or public.is_admin())
  with check (blocker_id = auth.uid());

-- Reports
create policy "Own reports insert"
  on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());

create policy "Own or admin reports read"
  on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

create policy "Admin update reports"
  on public.reports for update to authenticated
  using (public.is_admin());

-- Notifications
create policy "Own notifications"
  on public.notifications for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());

-- Analytics: users insert own; admin read all
create policy "Insert analytics"
  on public.analytics_events for insert to authenticated
  with check (user_id is null or user_id = auth.uid());

create policy "Admin read analytics"
  on public.analytics_events for select to authenticated
  using (public.is_admin() or user_id = auth.uid());

-- ─── Storage bucket for photos ────────────────────────────
insert into storage.buckets (id, name, public)
values ('pet-photos', 'pet-photos', false)
on conflict (id) do update set public = excluded.public;

create policy "Authenticated view pet photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'pet-photos');

create policy "Authenticated upload pet photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Owners update own photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Owners delete own photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime for messages + notifications
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.notifications;

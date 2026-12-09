-- Round 2 privacy / authorization hardening.
-- 1) Narrow parent/pet reads to self, matches, or admin
-- 2) Round discover distances and enforce max distance
-- 3) Enforce blocks on messaging and prevent reopening matches

-- ─── Helper: are two users in an active (non-blocked) match? ───────────────
create or replace function public.are_active_match_partners(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matches m
    where m.unmatched_at is null
      and (
        (m.user_a_id = p_a and m.user_b_id = p_b)
        or (m.user_a_id = p_b and m.user_b_id = p_a)
      )
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = p_a and b.blocked_id = p_b)
           or (b.blocker_id = p_b and b.blocked_id = p_a)
      )
  );
$$;

create or replace function public.users_are_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

-- ─── parent_details: no global read ─────────────────────────────────────
drop policy if exists "Parent details readable" on public.parent_details;
drop policy if exists "parent_details_select_limited" on public.parent_details;

create policy "parent_details_select_limited"
  on public.parent_details for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.are_active_match_partners(auth.uid(), user_id)
  );

-- ─── pets: no global read (discover feed is security definer) ───────────
drop policy if exists "Pets readable" on public.pets;
drop policy if exists "pets_select_limited" on public.pets;

create policy "pets_select_limited"
  on public.pets for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_admin()
    or public.are_active_match_partners(auth.uid(), owner_id)
  );

-- ─── Discover feed: bucket distances + enforce max distance ─────────────
drop function if exists public.get_discover_feed(integer);

create function public.get_discover_feed(p_limit integer default 20)
returns table (
  pet_id uuid,
  owner_id uuid,
  name text,
  breed text,
  age integer,
  size public.pet_size,
  energy public.pet_energy,
  training_level text,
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

  v_max_dist := coalesce(nullif(v_max_dist, 0), 25);

  select latitude, longitude into v_lat, v_lng from public.profiles where id = v_uid;

  return query
  with ranked as (
    select
      p.id as pet_id,
      p.owner_id,
      p.name,
      p.breed,
      p.age,
      p.size,
      p.energy,
      p.training_level,
      p.bio,
      p.traits,
      p.purposes,
      p.photos,
      case
        when v_lat is not null and pr.latitude is not null and pr.longitude is not null then
          -- Bucket to whole kilometers so callers cannot triangulate precise homes.
          ceil(
            6371 * 2 * asin(sqrt(
              power(sin(radians((pr.latitude - v_lat) / 2)), 2) +
              cos(radians(v_lat)) * cos(radians(pr.latitude)) *
              power(sin(radians((pr.longitude - v_lng) / 2)), 2)
            ))
          )::double precision
        else coalesce(
          (abs(('x' || substr(md5(p.id::text || v_uid::text), 1, 8))::bit(32)::int) % 90) / 10.0 + 0.5,
          5.0
        )
      end as distance_km,
      case
        when v_lat is not null and pr.latitude is not null and pr.longitude is not null then
          6371 * 2 * asin(sqrt(
            power(sin(radians((pr.latitude - v_lat) / 2)), 2) +
            cos(radians(v_lat)) * cos(radians(pr.latitude)) *
            power(sin(radians((pr.longitude - v_lng) / 2)), 2)
          ))
        else null
      end as raw_distance_km,
      pd.name as owner_name,
      pd.age as owner_age,
      pd.bio as owner_bio,
      pd.photo as owner_photo,
      coalesce(pr.neighborhood, pr.city) as neighborhood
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
      and not public.users_are_blocked(v_uid, p.owner_id)
      and p.age between coalesce(v_min_age, 0) and coalesce(v_max_age, 20)
      and (
        v_intents is null
        or cardinality(v_intents) = 0
        or p.purposes && v_intents
      )
  )
  select
    ranked.pet_id,
    ranked.owner_id,
    ranked.name,
    ranked.breed,
    ranked.age,
    ranked.size,
    ranked.energy,
    ranked.training_level,
    ranked.bio,
    ranked.traits,
    ranked.purposes,
    ranked.photos,
    ranked.distance_km,
    ranked.owner_name,
    ranked.owner_age,
    ranked.owner_bio,
    ranked.owner_photo,
    ranked.neighborhood
  from ranked
  where ranked.raw_distance_km is null
     or ranked.raw_distance_km <= v_max_dist
  order by ranked.distance_km asc nulls last
  limit greatest(1, least(p_limit, 50));
end;
$$;

revoke all on function public.get_discover_feed(integer) from public;
grant execute on function public.get_discover_feed(integer) to authenticated;

-- ─── Messages: block enforcement ────────────────────────────────────────
drop policy if exists "Match messages readable" on public.messages;
drop policy if exists "Send messages in match" on public.messages;
drop policy if exists "messages_select_active_match" on public.messages;
drop policy if exists "messages_insert_active_match" on public.messages;

create policy "messages_select_active_match"
  on public.messages for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.matches m
      where m.id = match_id
        and m.unmatched_at is null
        and (m.user_a_id = auth.uid() or m.user_b_id = auth.uid())
        and not public.users_are_blocked(m.user_a_id, m.user_b_id)
    )
  );

create policy "messages_insert_active_match"
  on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.matches m
      where m.id = match_id
        and m.unmatched_at is null
        and (m.user_a_id = auth.uid() or m.user_b_id = auth.uid())
        and not public.users_are_blocked(m.user_a_id, m.user_b_id)
    )
  );

-- ─── Matches: cannot reopen after unmatch (non-admin) ───────────────────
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

  if not public.is_admin() then
    if old.unmatched_at is not null and new.unmatched_at is null then
      raise exception 'Cannot reopen an unmatched match';
    end if;
    if old.unmatched_by is not null and new.unmatched_by is distinct from old.unmatched_by then
      raise exception 'Cannot change unmatched_by after unmatch';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.are_active_match_partners(uuid, uuid) from public;
grant execute on function public.are_active_match_partners(uuid, uuid) to authenticated;

revoke all on function public.users_are_blocked(uuid, uuid) from public;
grant execute on function public.users_are_blocked(uuid, uuid) to authenticated;

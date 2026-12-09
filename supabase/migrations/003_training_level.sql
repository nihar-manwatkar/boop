-- Training level on pets, and include it in the discover feed.

alter table public.pets
  add column if not exists training_level text not null default 'not-started'
  check (training_level in ('not-started', 'puppy-basics', 'leash-manners', 'good-recall', 'advanced'));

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
    p.training_level,
    p.bio,
    p.traits,
    p.purposes,
    p.photos,
    case
      when v_lat is not null and pr.latitude is not null then
        6371 * 2 * asin(sqrt(
          power(sin(radians((pr.latitude - v_lat) / 2)), 2) +
          cos(radians(v_lat)) * cos(radians(pr.latitude)) *
          power(sin(radians((pr.longitude - v_lng) / 2)), 2)
        ))
      else coalesce(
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

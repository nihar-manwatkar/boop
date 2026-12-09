-- Seed Mumbai density profiles for Boop.
-- Run AFTER 001_initial.sql in the Supabase SQL editor.
-- Creates synthetic auth-less seed rows via security definer helper.

create or replace function public.seed_mumbai_profiles()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  seed_users jsonb := '[
    {"phone":"+919900000001","pet":{"name":"Bruno","breed":"Labrador Retriever","age":3,"size":"large","energy":"high","bio":"Loves tennis balls more than life itself. Will trade belly rubs for treats any day.","traits":["Friendly","Fetch obsessed","Good with kids"],"purposes":["playdate","park-buddy"],"photos":["https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80","https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=80"]},"parent":{"name":"Priya","age":28,"bio":"Software engineer, weekend hiker. Bruno is my co-pilot.","photo":"https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80","neighborhood":"Bandra West"}},
    {"phone":"+919900000002","pet":{"name":"Mochi","breed":"Shiba Inu","age":2,"size":"medium","energy":"moderate","bio":"Dignified but secretly loves cuddles. Judges you silently until you earn trust.","traits":["Independent","Loyal","Cat-like"],"purposes":["breed-social","owner-hangout"],"photos":["https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80","https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=600&q=80"]},"parent":{"name":"Arjun","age":32,"bio":"Architect. Mochi runs the household.","photo":"https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80","neighborhood":"Juhu"}},
    {"phone":"+919900000003","pet":{"name":"Cookie","breed":"Golden Retriever","age":1,"size":"medium","energy":"high","bio":"Puppy energy in a forever-young body. Mud puddles are her spa day.","traits":["Playful","Gentle","Mud lover"],"purposes":["playdate","puppy-social"],"photos":["https://images.unsplash.com/photo-1633722715463-d30f4f325e24?w=600&q=80","https://images.unsplash.com/photo-1558787533-aa3d9beee8a7?w=600&q=80"]},"parent":{"name":"Sneha","age":25,"bio":"Vet student. Cookie is my practice patient (and boss).","photo":"https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80","neighborhood":"Andheri East"}},
    {"phone":"+919900000004","pet":{"name":"Raja","breed":"Indian Pariah","age":4,"size":"medium","energy":"moderate","bio":"Street-smart rescue with the biggest heart. Protective of his pack.","traits":["Smart","Protective","Rescue"],"purposes":["park-buddy","training"],"photos":["https://images.unsplash.com/photo-1537151628337-7a05e90e005f?w=600&q=80","https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80"]},"parent":{"name":"Vikram","age":35,"bio":"Teacher. Raja found us, not the other way around.","photo":"https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80","neighborhood":"Dadar"}},
    {"phone":"+919900000005","pet":{"name":"Luna","breed":"Husky","age":2,"size":"large","energy":"high","bio":"Talks back. Literally. Needs a running buddy or she redecorates the sofa.","traits":["Vocal","Energetic","Dramatic"],"purposes":["playdate","park-buddy","training"],"photos":["https://images.unsplash.com/photo-1605568427561-40dd23c2acea?w=600&q=80","https://images.unsplash.com/photo-1477884213362-aa21b0e8aa9a?w=600&q=80"]},"parent":{"name":"Meera","age":29,"bio":"Marathon runner. Luna is my personal trainer.","photo":"https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80","neighborhood":"Powai"}},
    {"phone":"+919900000006","pet":{"name":"Chiku","breed":"Beagle","age":5,"size":"small","energy":"moderate","bio":"Nose of a detective, appetite of a vacuum. Sniffs everything twice.","traits":["Curious","Food motivated","Howler"],"purposes":["breed-social","owner-hangout"],"photos":["https://images.unsplash.com/photo-1505628345066-f12e2cac2ed8?w=600&q=80","https://images.unsplash.com/photo-1619983081563-430f63602796?w=600&q=80"]},"parent":{"name":"Rohan","age":31,"bio":"Chef. Chiku taste-tests everything in the kitchen.","photo":"https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80","neighborhood":"Colaba"}},
    {"phone":"+919900000007","pet":{"name":"Simba","breed":"German Shepherd","age":3,"size":"large","energy":"high","bio":"Looks fierce, is actually a lap dog. Excellent at frisbee.","traits":["Loyal","Athletic","Gentle giant"],"purposes":["training","playdate"],"photos":["https://images.unsplash.com/photo-1560773464-3b15e93237b7?w=600&q=80","https://images.unsplash.com/photo-1611003228941-98852da62227?w=600&q=80"]},"parent":{"name":"Ananya","age":27,"bio":"Police officer off-duty. Simba is my de-stress button.","photo":"https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80","neighborhood":"Worli"}},
    {"phone":"+919900000008","pet":{"name":"Peanut","breed":"French Bulldog","age":2,"size":"small","energy":"chill","bio":"Professional napper. Snores like a freight train. Loves sunbathing.","traits":["Lazy","Affectionate","Snorer"],"purposes":["owner-hangout","puppy-social"],"photos":["https://images.unsplash.com/photo-1583337130417-3346a1be7dee?w=600&q=80","https://images.unsplash.com/photo-1517423440428-8da835f82350?w=600&q=80"]},"parent":{"name":"Karan","age":33,"bio":"Startup founder. Peanut keeps me grounded.","photo":"https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80","neighborhood":"Lower Parel"}},
    {"phone":"+919900000009","pet":{"name":"Daisy","breed":"Cocker Spaniel","age":4,"size":"medium","energy":"moderate","bio":"Floppy ears, bigger personality. Loves water and hates baths (ironic).","traits":["Sweet","Water lover","Fluffy"],"purposes":["playdate","park-buddy"],"photos":["https://images.unsplash.com/photo-1588943219536-0a02962a36fb?w=600&q=80","https://images.unsplash.com/photo-1596492784531-6e6eb5ea9993?w=600&q=80"]},"parent":{"name":"Ishita","age":26,"bio":"Yoga instructor. Daisy does downward dog better than me.","photo":"https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=80","neighborhood":"Malad"}},
    {"phone":"+919900000010","pet":{"name":"Tiger","breed":"Boxer","age":3,"size":"large","energy":"high","bio":"Bounces like a kangaroo. Zero awareness of personal space.","traits":["Goofy","Bouncy","Clumsy"],"purposes":["playdate","training"],"photos":["https://images.unsplash.com/photo-1546527868-ccb7ee7dfa6a?w=600&q=80","https://images.unsplash.com/photo-1583511655826-05700d52f9d9?w=600&q=80"]},"parent":{"name":"Dev","age":30,"bio":"Personal trainer. Tiger is my demo for cardio.","photo":"https://images.unsplash.com/photo-1463453092295-24785fd99b8a?w=200&q=80","neighborhood":"Goregaon"}},
    {"phone":"+919900000011","pet":{"name":"Bella","breed":"Poodle","age":6,"size":"small","energy":"moderate","bio":"Fancy haircut, messy life. Steals socks and hides them in the garden.","traits":["Intelligent","Mischievous","Hypoallergenic"],"purposes":["breed-social","owner-hangout"],"photos":["https://images.unsplash.com/photo-1616199257765-0d788ec0d1b6?w=600&q=80","https://images.unsplash.com/photo-1598133894008-61f7fdbb8c1a?w=600&q=80"]},"parent":{"name":"Nisha","age":34,"bio":"Interior designer. Bella re-designs my living room daily.","photo":"https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80","neighborhood":"Khar"}},
    {"phone":"+919900000012","pet":{"name":"Rocky","breed":"Rottweiler","age":5,"size":"large","energy":"moderate","bio":"Big softie who thinks he is a chihuahua. Loves belly rubs from strangers.","traits":["Gentle","Calm","Cuddly"],"purposes":["park-buddy","owner-hangout"],"photos":["https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80","https://images.unsplash.com/photo-1560807707-8cc77767d783?w=600&q=80"]},"parent":{"name":"Amit","age":38,"bio":"Lawyer. Rocky is the only one who listens without billing me.","photo":"https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80","neighborhood":"Chembur"}}
  ]'::jsonb;
  item jsonb;
  uid uuid;
  pet jsonb;
  parent jsonb;
begin
  for item in select * from jsonb_array_elements(seed_users)
  loop
    uid := gen_random_uuid();
    pet := item->'pet';
    parent := item->'parent';

    -- Insert into auth.users is not allowed from SQL easily on hosted Supabase.
    -- Instead insert orphan seed profiles that discover feed can show via is_seed flag.
    -- Discover feed already requires onboarding_step = done; we insert profiles with synthetic UUIDs.
    -- NOTE: These profiles are NOT linked to auth.users. RLS still allows select for authenticated.

    insert into public.profiles (id, phone, role, status, city, neighborhood, onboarding_step, is_seed, notifications_enabled)
    values (
      uid,
      item->>'phone',
      'user',
      'active',
      'Mumbai',
      parent->>'neighborhood',
      'done',
      true,
      true
    )
    on conflict do nothing;

    -- profiles.id references auth.users — seed without auth will FAIL.
    -- So we use a workaround: store seed pets in a dedicated seed_pets view... 
    -- Actually FK to auth.users blocks this. Seed must create via auth admin API or we drop FK for seeds.
    
    -- This function is a placeholder; client-side demo seed + seed script via service role is preferred.
    null;
  end loop;
end;
$$;

-- Practical approach: seed_catalog table (no auth FK) for density, merged into discover feed.
create table if not exists public.seed_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  breed text not null,
  age integer not null,
  size public.pet_size not null,
  energy public.pet_energy not null,
  bio text not null,
  traits text[] not null default '{}',
  purposes text[] not null default '{}',
  photos text[] not null default '{}',
  owner_name text not null,
  owner_age integer not null,
  owner_bio text not null,
  owner_photo text,
  neighborhood text not null,
  distance_km double precision not null default 2.0,
  created_at timestamptz not null default now()
);

alter table public.seed_catalog enable row level security;
create policy "Seed catalog readable" on public.seed_catalog for select to authenticated using (true);
create policy "Admin manage seed" on public.seed_catalog for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.seed_catalog (name, breed, age, size, energy, bio, traits, purposes, photos, owner_name, owner_age, owner_bio, owner_photo, neighborhood, distance_km) values
('Bruno','Labrador Retriever',3,'large','high','Loves tennis balls more than life itself. Will trade belly rubs for treats any day.',array['Friendly','Fetch obsessed','Good with kids'],array['playdate','park-buddy'],array['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80','https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=80'],'Priya',28,'Software engineer, weekend hiker. Bruno is my co-pilot.','https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80','Bandra West',1.2),
('Mochi','Shiba Inu',2,'medium','moderate','Dignified but secretly loves cuddles. Judges you silently until you earn trust.',array['Independent','Loyal','Cat-like'],array['breed-social','owner-hangout'],array['https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80','https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=600&q=80'],'Arjun',32,'Architect. Mochi runs the household.','https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80','Juhu',2.4),
('Cookie','Golden Retriever',1,'medium','high','Puppy energy in a forever-young body. Mud puddles are her spa day.',array['Playful','Gentle','Mud lover'],array['playdate','puppy-social'],array['https://images.unsplash.com/photo-1633722715463-d30f4f325e24?w=600&q=80','https://images.unsplash.com/photo-1558787533-aa3d9beee8a7?w=600&q=80'],'Sneha',25,'Vet student. Cookie is my practice patient (and boss).','https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80','Andheri East',0.8),
('Raja','Indian Pariah',4,'medium','moderate','Street-smart rescue with the biggest heart. Protective of his pack.',array['Smart','Protective','Rescue'],array['park-buddy','training'],array['https://images.unsplash.com/photo-1537151628337-7a05e90e005f?w=600&q=80','https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80'],'Vikram',35,'Teacher. Raja found us, not the other way around.','https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80','Dadar',3.1),
('Luna','Husky',2,'large','high','Talks back. Literally. Needs a running buddy or she redecorates the sofa.',array['Vocal','Energetic','Dramatic'],array['playdate','park-buddy','training'],array['https://images.unsplash.com/photo-1605568427561-40dd23c2acea?w=600&q=80','https://images.unsplash.com/photo-1477884213362-aa21b0e8aa9a?w=600&q=80'],'Meera',29,'Marathon runner. Luna is my personal trainer.','https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80','Powai',4.5),
('Chiku','Beagle',5,'small','moderate','Nose of a detective, appetite of a vacuum. Sniffs everything twice.',array['Curious','Food motivated','Howler'],array['breed-social','owner-hangout'],array['https://images.unsplash.com/photo-1505628345066-f12e2cac2ed8?w=600&q=80','https://images.unsplash.com/photo-1619983081563-430f63602796?w=600&q=80'],'Rohan',31,'Chef. Chiku taste-tests everything in the kitchen.','https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80','Colaba',1.9),
('Simba','German Shepherd',3,'large','high','Looks fierce, is actually a lap dog. Excellent at frisbee.',array['Loyal','Athletic','Gentle giant'],array['training','playdate'],array['https://images.unsplash.com/photo-1560773464-3b15e93237b7?w=600&q=80','https://images.unsplash.com/photo-1611003228941-98852da62227?w=600&q=80'],'Ananya',27,'Police officer off-duty. Simba is my de-stress button.','https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80','Worli',2.8),
('Peanut','French Bulldog',2,'small','chill','Professional napper. Snores like a freight train. Loves sunbathing.',array['Lazy','Affectionate','Snorer'],array['owner-hangout','puppy-social'],array['https://images.unsplash.com/photo-1583337130417-3346a1be7dee?w=600&q=80','https://images.unsplash.com/photo-1517423440428-8da835f82350?w=600&q=80'],'Karan',33,'Startup founder. Peanut keeps me grounded.','https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80','Lower Parel',1.5),
('Daisy','Cocker Spaniel',4,'medium','moderate','Floppy ears, bigger personality. Loves water and hates baths (ironic).',array['Sweet','Water lover','Fluffy'],array['playdate','park-buddy'],array['https://images.unsplash.com/photo-1588943219536-0a02962a36fb?w=600&q=80','https://images.unsplash.com/photo-1596492784531-6e6eb5ea9993?w=600&q=80'],'Ishita',26,'Yoga instructor. Daisy does downward dog better than me.','https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=80','Malad',3.6),
('Tiger','Boxer',3,'large','high','Bounces like a kangaroo. Zero awareness of personal space.',array['Goofy','Bouncy','Clumsy'],array['playdate','training'],array['https://images.unsplash.com/photo-1546527868-ccb7ee7dfa6a?w=600&q=80','https://images.unsplash.com/photo-1583511655826-05700d52f9d9?w=600&q=80'],'Dev',30,'Personal trainer. Tiger is my demo for cardio.','https://images.unsplash.com/photo-1463453092295-24785fd99b8a?w=200&q=80','Goregaon',5.2),
('Bella','Poodle',6,'small','moderate','Fancy haircut, messy life. Steals socks and hides them in the garden.',array['Intelligent','Mischievous','Hypoallergenic'],array['breed-social','owner-hangout'],array['https://images.unsplash.com/photo-1616199257765-0d788ec0d1b6?w=600&q=80','https://images.unsplash.com/photo-1598133894008-61f7fdbb8c1a?w=600&q=80'],'Nisha',34,'Interior designer. Bella re-designs my living room daily.','https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80','Khar',2.1),
('Rocky','Rottweiler',5,'large','moderate','Big softie who thinks he is a chihuahua. Loves belly rubs from strangers.',array['Gentle','Calm','Cuddly'],array['park-buddy','owner-hangout'],array['https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80','https://images.unsplash.com/photo-1560807707-8cc77767d783?w=600&q=80'],'Amit',38,'Lawyer. Rocky is the only one who listens without billing me.','https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80','Chembur',4.0),
('Coco','Dachshund',3,'small','moderate','Long body, short legs, infinite confidence. Digs holes like it is a job.',array['Brave','Stubborn','Digging expert'],array['breed-social','puppy-social'],array['https://images.unsplash.com/photo-1612536057832-2ff7ead58167?w=600&q=80','https://images.unsplash.com/photo-1583336663271-6206d657fbf0?w=600&q=80'],'Tanvi',24,'Journalist. Coco is my breaking news alarm.','https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&q=80','Versova',1.7),
('Max','Border Collie',2,'medium','high','Smarter than most humans. Needs puzzles or he herds the furniture.',array['Brilliant','Focused','Herder'],array['training','playdate'],array['https://images.unsplash.com/photo-1551717743-47ce4db7f7cc?w=600&q=80','https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80'],'Rahul',36,'Data scientist. Max optimizes treat distribution.','https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&q=80','Thane',6.1),
('Ginger','Indian Spitz',7,'small','chill','Senior queen. Prefers slow walks and judging younger dogs from afar.',array['Wise','Calm','Senior'],array['owner-hangout','park-buddy'],array['https://images.unsplash.com/photo-1589941013453-ec89f33b9638?w=600&q=80','https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?w=600&q=80'],'Lakshmi',42,'Retired teacher. Ginger is my morning walk companion.','https://images.unsplash.com/photo-1586297135537-94bc9ba060aa?w=200&q=80','Sion',2.3),
('Bolt','Dalmatian',2,'large','high','Spots for days. Runs circles around the park until everyone is tired.',array['Fast','Spotted','Social'],array['playdate','park-buddy'],array['https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&q=80','https://images.unsplash.com/photo-1568393691622-c7ba131b63b4?w=600&q=80'],'Zara',27,'Photographer. Bolt is my favorite (and only) model.','https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&q=80','Bandra East',3.9),
('Muffin','Pomeranian',1,'small','moderate','Fluff ball with attitude. Barks at dogs 10x her size. Fearless.',array['Feisty','Fluffy','Tiny terror'],array['puppy-social','breed-social'],array['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80','https://images.unsplash.com/photo-1517423440428-8da835f82350?w=600&q=80'],'Aditi',23,'College student. Muffin is my emotional support floof.','https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=200&q=80','Santa Cruz',0.5),
('Shadow','Black Labrador',4,'large','moderate','Swims in the sea every morning. Shakes water on everyone lovingly.',array['Water dog','Friendly','Beach bum'],array['playdate','park-buddy','owner-hangout'],array['https://images.unsplash.com/photo-1558787533-aa3d9beee8a7?w=600&q=80','https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=80'],'Farhan',31,'Surfer. Shadow is my beach buddy since day one.','https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=200&q=80','Juhu Beach',2.6);

-- Seed matches (chat with catalog pups while density grows)
create table if not exists public.seed_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  seed_pet_id uuid not null references public.seed_catalog(id) on delete cascade,
  created_at timestamptz not null default now(),
  unmatched_at timestamptz,
  unique (user_id, seed_pet_id)
);

create table if not exists public.seed_messages (
  id uuid primary key default gen_random_uuid(),
  seed_match_id uuid not null references public.seed_matches(id) on delete cascade,
  sender text not null check (sender in ('me', 'them')),
  text text not null,
  created_at timestamptz not null default now()
);

alter table public.seed_matches enable row level security;
alter table public.seed_messages enable row level security;

create policy "Own seed matches" on public.seed_matches for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());

create policy "Own seed messages read" on public.seed_messages for select to authenticated
  using (exists (select 1 from public.seed_matches sm where sm.id = seed_match_id and sm.user_id = auth.uid()));

create policy "Own seed messages insert" on public.seed_messages for insert to authenticated
  with check (exists (select 1 from public.seed_matches sm where sm.id = seed_match_id and sm.user_id = auth.uid()));

-- Update discover feed to also return seed catalog (synthetic UUIDs as pet_id)
-- Must drop first: Postgres cannot change RETURNS TABLE columns via CREATE OR REPLACE
drop function if exists public.get_discover_feed(integer);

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
  neighborhood text,
  is_seed boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_intents text[];
  v_min_age integer := 0;
  v_max_age integer := 20;
  v_max_dist integer := 25;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select max_distance_km, intents, min_pet_age, max_pet_age
    into v_max_dist, v_intents, v_min_age, v_max_age
  from public.discover_preferences where user_id = v_uid;

  return query
  (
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
      (abs(('x' || substr(md5(p.id::text || v_uid::text), 1, 8))::bit(32)::int) % 90) / 10.0 + 0.5,
      coalesce(pd.name, 'Pet Parent'),
      coalesce(pd.age, 28),
      coalesce(pd.bio, ''),
      pd.photo,
      coalesce(pr.neighborhood, pr.city),
      false
    from public.pets p
    join public.profiles pr on pr.id = p.owner_id
    left join public.parent_details pd on pd.user_id = p.owner_id
    where p.owner_id <> v_uid
      and p.is_primary = true
      and pr.status = 'active'
      and pr.onboarding_step = 'done'
      and not exists (select 1 from public.swipes s where s.swiper_id = v_uid and s.target_pet_id = p.id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.owner_id)
           or (b.blocker_id = p.owner_id and b.blocked_id = v_uid)
      )
      and p.age between coalesce(v_min_age, 0) and coalesce(v_max_age, 20)
      and (v_intents is null or cardinality(v_intents) = 0 or p.purposes && v_intents)
  )
  union all
  (
    select
      sc.id,
      sc.id, -- synthetic owner id = seed id
      sc.name,
      sc.breed,
      sc.age,
      sc.size,
      sc.energy,
      sc.bio,
      sc.traits,
      sc.purposes,
      sc.photos,
      sc.distance_km,
      sc.owner_name,
      sc.owner_age,
      sc.owner_bio,
      sc.owner_photo,
      sc.neighborhood,
      true
    from public.seed_catalog sc
    where sc.distance_km <= coalesce(v_max_dist, 25)
      and sc.age between coalesce(v_min_age, 0) and coalesce(v_max_age, 20)
      and (v_intents is null or cardinality(v_intents) = 0 or sc.purposes && v_intents)
      and not exists (
        select 1 from public.swipes s
        where s.swiper_id = v_uid and s.target_pet_id = sc.id
      )
  )
  order by distance_km asc
  limit greatest(1, least(p_limit, 50));
end;
$$;

-- Allow swipes against seed pets (target_owner_id = seed id; profiles FK would fail)
-- So for seed swipes we skip FK by using a soft process_swipe_seed path in the client,
-- OR relax target_owner_id FK. Better: update process_swipe to handle seed.

-- Must drop first if return signature changed from migration 001
drop function if exists public.process_swipe(uuid, public.swipe_action);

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
  v_seed public.seed_catalog%rowtype;
  v_is_seed boolean := false;
begin
  if v_swiper is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_target_pet from public.pets where id = p_target_pet_id;
  if not found then
    select * into v_seed from public.seed_catalog where id = p_target_pet_id;
    if not found then
      raise exception 'Pet not found';
    end if;
    v_is_seed := true;
    v_target_owner := v_seed.id;
  else
    v_target_owner := v_target_pet.owner_id;
    if v_target_owner = v_swiper then
      raise exception 'Cannot swipe on your own pet';
    end if;
  end if;

  if not v_is_seed and exists (
    select 1 from public.blocks
    where (blocker_id = v_swiper and blocked_id = v_target_owner)
       or (blocker_id = v_target_owner and blocked_id = v_swiper)
  ) then
    raise exception 'Blocked';
  end if;

  -- For seed pets, store swipe without FK to profiles for target_owner.
  -- We need target_owner_id nullable OR a shadow profile. Use nullable.
  insert into public.swipes (swiper_id, target_pet_id, target_owner_id, action)
  values (v_swiper, p_target_pet_id, case when v_is_seed then v_swiper else v_target_owner end, p_action)
  on conflict (swiper_id, target_pet_id) do update set action = excluded.action;

  if v_is_seed then
    -- ~35% chance "match" with seed for lively demo; create a local match-like notification only
    if p_action in ('like', 'superlike') and random() < 0.35 then
      v_is_match := true;
      select * into v_my_pet from public.pets where owner_id = v_swiper and is_primary = true limit 1;
      if found then
        -- Create match with user_b = swiper duplicate not allowed; use seed match table surrogate:
        -- Store match where user_a/user_b both real is impossible. Instead create match with
        -- user_b_id = swiper and use a dedicated seed_matches approach.
        -- Simplest UX: return is_match true and client opens a "seed chat" using seed_conversations.
        insert into public.notifications (user_id, type, title, body, data)
        values (
          v_swiper, 'match', 'It''s a Boop!',
          'You matched with ' || v_seed.name,
          jsonb_build_object('seed_pet_id', v_seed.id, 'seed', true, 'pet_name', v_seed.name)
        );
      end if;
    end if;

    return jsonb_build_object(
      'is_match', v_is_match,
      'match_id', null,
      'is_seed', true,
      'seed_pet_id', p_target_pet_id
    );
  end if;

  if p_action in ('like', 'superlike') then
    insert into public.notifications (user_id, type, title, body, data)
    values (
      v_target_owner, 'new_like', 'New sniff!', 'Someone liked your pup',
      jsonb_build_object('from_user_id', v_swiper, 'pet_id', p_target_pet_id)
    );

    select * into v_my_pet from public.pets where owner_id = v_swiper and is_primary = true limit 1;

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
          (v_swiper, 'match', 'It''s a Boop!', 'You matched!', jsonb_build_object('match_id', v_match_id)),
          (v_target_owner, 'match', 'It''s a Boop!', 'You matched!', jsonb_build_object('match_id', v_match_id));
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'is_match', v_is_match,
    'match_id', v_match_id,
    'is_seed', false
  );
end;
$$;

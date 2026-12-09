create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null,
  dog_name text,
  dog_breed text,
  dog_age integer,
  dog_bio text,
  dog_photo text,
  purposes jsonb not null default '[]'::jsonb,
  owner_age integer,
  owner_bio text,
  neighborhood text,
  owner_photo text,
  setup_complete boolean not null default false,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table if not exists swipes (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
  target_dog_id text not null,
  liked boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists swipes_user_id_idx on swipes (user_id);
create index if not exists swipes_created_at_idx on swipes (created_at desc);

create table if not exists matches (
  id text primary key,
  user_id text not null references users (id) on delete cascade,
  dog_id text not null,
  dog_name text not null,
  dog_breed text,
  dog_photo text,
  owner_name text,
  neighborhood text,
  matched_at timestamptz not null default now()
);

create index if not exists matches_user_id_idx on matches (user_id);
create index if not exists matches_matched_at_idx on matches (matched_at desc);

create table if not exists messages (
  id text primary key,
  match_id text not null references matches (id) on delete cascade,
  user_id text not null references users (id) on delete cascade,
  sender text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_match_id_idx on messages (match_id);
create index if not exists messages_created_at_idx on messages (created_at desc);

create table if not exists events (
  id text primary key,
  user_id text,
  name text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists events_name_idx on events (name);
create index if not exists events_created_at_idx on events (created_at desc);

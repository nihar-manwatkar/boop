alter table admin_users
  add column if not exists username text;

update admin_users
set username = split_part(email, '@', 1)
where username is null or username = '';

alter table admin_users
  alter column username set not null;

create unique index if not exists admin_users_username_uidx on admin_users (username);

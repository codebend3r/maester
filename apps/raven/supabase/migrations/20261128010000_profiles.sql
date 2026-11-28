-- Each account's own profile, both parts optional: a username and a picture. It belongs to the
-- account, not to a raven server, so it follows it to every server and app. Storage is off in
-- this project, so the picture lives in the row as a small data URL: every client crops it to a
-- square, sizes it to 256 by 256 and encodes it (WebP, else JPEG) before it saves. The rules
-- match the clients' (`USERNAME_RULES` and `AVATAR_RULES` in `@raven/core`).
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username text check (username ~ '^[A-Za-z0-9_.-]{3,30}$'),
  avatar text check (
    octet_length(avatar) <= 204800
    and avatar ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$'
  ),
  updated_at timestamptz not null default now()
);

-- One account per username, whatever its case: `Ada` and `ada` are the same name.
create unique index profiles_username_key on public.profiles (lower(username));

-- A client writes only what it chooses: the owner and the time are the database's.
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (username, avatar) on public.profiles to authenticated;
grant update (username, avatar) on public.profiles to authenticated;
alter table public.profiles enable row level security;

create policy read_own_profile on public.profiles for select to authenticated
using (user_id = (select auth.uid()));
create policy add_own_profile on public.profiles for insert to authenticated
with check (user_id = (select auth.uid()));
create policy change_own_profile on public.profiles for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function private.touch_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_profile() from public, anon, authenticated;

create trigger touch_profile
  before update on public.profiles
  for each row execute function private.touch_profile();

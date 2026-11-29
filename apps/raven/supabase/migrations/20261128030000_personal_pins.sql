-- The owner's pinned libraries are every account's default: an account follows them, live, until
-- it pins, unpins or reorders anything itself, when it keeps a list of its own that the owner's
-- changes no longer reach, until it resets to the default. The owner's own list is always theirs.
-- Pins are one ordered list across every server, so a pin opens its library from any server.

-- The place of a pin in its account's list, lowest first. A pin an older client inserts has none
-- and comes after the placed ones, oldest first.
alter table public.library_pins add column place integer check (place >= 0);

-- The accounts that keep a list of their own instead of following the owner's.
create table private.custom_pins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  customized_at timestamptz not null default now()
);
revoke all on private.custom_pins from public, anon, authenticated;

-- Whose pins the caller reads: their own when they are the owner or keep their own list, else the
-- owner's. Null for a caller who is not an approved member, who reads none.
create function private.pins_source()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select case
    when not exists (
      select 1 from public.members m where m.id = (select auth.uid()) and m.status = 'approved'
    ) then null
    when exists (select 1 from private.owner o where o.account_id = (select auth.uid()))
      or exists (select 1 from private.custom_pins c where c.user_id = (select auth.uid()))
      then (select auth.uid())
    else (
      select o.account_id from private.owner o
      join public.members m on m.id = o.account_id and m.status = 'approved'
    )
  end;
$$;
revoke all on function private.pins_source() from public, anon, authenticated;

-- The caller's pins in their order: their own list, or the owner's while they follow it.
create function public.my_library_pins()
returns table (server_id uuid, library_id integer, pinned_at timestamptz, place integer)
language sql stable security definer set search_path = ''
as $$
  select p.server_id, p.library_id, p.pinned_at,
    (row_number() over (order by p.place nulls last, p.pinned_at, p.server_id, p.library_id))::integer - 1
  from public.library_pins p
  where p.user_id = private.pins_source();
$$;
revoke all on function public.my_library_pins() from public, anon, authenticated;
grant execute on function public.my_library_pins() to authenticated;

-- Whether the caller keeps a list of their own; the owner's list is always their own.
create function public.my_pins_are_custom()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.custom_pins c where c.user_id = (select auth.uid()));
$$;
revoke all on function public.my_pins_are_custom() from public, anon, authenticated;
grant execute on function public.my_pins_are_custom() to authenticated;

-- Replaces the caller's pins with `pins`, `[{ "server_id": uuid, "library_id": integer }]` in
-- their order. A member who does so keeps that list from then on; the owner's list is everyone's
-- default. Refused for a caller who is not an approved member, and past 100 pins.
create function public.set_library_pins(pins jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if not exists (select 1 from public.members m where m.id = caller and m.status = 'approved') then
    raise exception 'Only an approved account keeps pins' using errcode = '42501';
  end if;
  if jsonb_typeof(pins) <> 'array' then
    raise exception 'Pins must be a list' using errcode = '22023';
  end if;
  if jsonb_array_length(pins) > 100 then
    raise exception 'At most 100 pinned libraries per account' using errcode = '23514';
  end if;
  delete from public.library_pins p where p.user_id = caller;
  insert into public.library_pins (user_id, server_id, library_id, place)
  select distinct on (pin.server_id, pin.library_id) caller, pin.server_id, pin.library_id, pin.spot
  from (
    select (entry ->> 'server_id')::uuid as server_id,
      (entry ->> 'library_id')::integer as library_id,
      (ordinality - 1)::integer as spot
    from jsonb_array_elements(pins) with ordinality as listed (entry, ordinality)
  ) pin
  order by pin.server_id, pin.library_id, pin.spot;
  if not exists (select 1 from private.owner o where o.account_id = caller) then
    insert into private.custom_pins (user_id) values (caller) on conflict (user_id) do nothing;
  end if;
  return true;
end;
$$;
revoke all on function public.set_library_pins(jsonb) from public, anon, authenticated;
grant execute on function public.set_library_pins(jsonb) to authenticated;

-- Puts the caller back on the owner's pins: their own list goes, and the owner's changes reach
-- them again. The owner's own list is the default, so it stays.
create function public.reset_library_pins()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if exists (select 1 from private.owner o where o.account_id = caller) then
    return true;
  end if;
  delete from private.custom_pins c where c.user_id = caller;
  delete from public.library_pins p where p.user_id = caller;
  return true;
end;
$$;
revoke all on function public.reset_library_pins() from public, anon, authenticated;
grant execute on function public.reset_library_pins() to authenticated;

-- `owner_library_pins` stays for the apps installed before this, which read it until they update.

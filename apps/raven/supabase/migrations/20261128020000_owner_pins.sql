-- Every account sees the owner's pinned libraries, not its own: the owner pins, and each approved
-- member's side menu and Home follow. The table and its row level security stay as they are, so
-- only the owner's own writes change what everyone reads; a member's older rows are kept but no
-- longer read. A pending, revoked or suspended account, and a caller with no account, read none.
-- The clients leave out a pin on a library the caller's server does not list for them (a locked
-- one) and one on a server the caller does not keep.
create function public.owner_library_pins()
returns table (server_id uuid, library_id integer, pinned_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.server_id, p.library_id, p.pinned_at
  from public.library_pins p
  join private.owner o on o.account_id = p.user_id
  join public.members owner_member on owner_member.id = o.account_id and owner_member.status = 'approved'
  where exists (
    select 1 from public.members m where m.id = (select auth.uid()) and m.status = 'approved'
  )
  order by p.pinned_at, p.server_id, p.library_id;
$$;
revoke all on function public.owner_library_pins() from public, anon, authenticated;
grant execute on function public.owner_library_pins() to authenticated;

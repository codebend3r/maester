-- Suspension holds a member's access without removing their account: they still sign in and
-- read their own membership, but raven serves them nothing until the owner restores it. A
-- restore is a change to approved, so mail_approval_on_update welcomes them back, as it does
-- after a removal; suspending sends nothing.
alter table public.members drop constraint members_status_check;
alter table public.members add constraint members_status_check
  check (status in ('pending', 'approved', 'revoked', 'suspended'));

-- The owner's list also says when each account signed up: auth.users.created_at, not the
-- membership's created_at, which is when the email was confirmed (and stands in for a user
-- Auth did not create, whose created_at is null). A new column in a returned
-- table changes the function's type, so both are dropped and made again with their grants.
drop function public.list_members(integer, integer);
create function public.list_members(page_size integer default 100, page_offset integer default 0)
returns table (id uuid, email text, status text, is_owner boolean, signed_up_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Only the owner can list members' using errcode = '42501';
  end if;
  if page_size is null or page_size < 1 or page_size > 100 or page_offset is null or page_offset < 0 then
    raise exception 'Invalid pagination' using errcode = '22023';
  end if;
  return query
    select m.id, m.email, m.status, exists (select 1 from private.owner o where o.account_id = m.id),
      coalesce(u.created_at, m.created_at)
    from public.members m join auth.users u on u.id = m.id
    order by m.created_at, m.id limit page_size offset page_offset;
end;
$$;
revoke all on function public.list_members(integer, integer) from public, anon, authenticated;
grant execute on function public.list_members(integer, integer) to authenticated;

drop function public.set_member_status(uuid, text);
create function public.set_member_status(member_id uuid, member_status text)
returns table (id uuid, email text, status text, is_owner boolean, signed_up_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change access' using errcode = '42501';
  end if;
  if member_status is null or member_status not in ('approved', 'revoked', 'suspended') then
    raise exception 'Expected approved, revoked or suspended' using errcode = '22023';
  end if;
  if exists (select 1 from private.owner o where o.account_id = member_id) then
    raise exception 'The owner cannot be changed here' using errcode = '42501';
  end if;
  return query
    update public.members m set status = member_status, updated_at = now()
    from auth.users u
    where m.id = member_id and u.id = m.id
    returning m.id, m.email, m.status, false, coalesce(u.created_at, m.created_at);
  if not found then
    raise exception 'Verified member not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_member_status(uuid, text) from public, anon, authenticated;
grant execute on function public.set_member_status(uuid, text) to authenticated;

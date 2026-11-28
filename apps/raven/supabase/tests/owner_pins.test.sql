begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

update private.enrolment set approve_until = '-infinity';

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000031', 'test-pins-owner@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000032', 'test-pins-member@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000033', 'test-pins-pending@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000034', 'test-pins-revoked@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000035', 'test-pins-suspended@maester.test', now(), '{}');

delete from private.owner;
insert into private.owner (account_id) values ('20000000-0000-4000-8000-000000000031');
update public.members set status = 'approved'
where id in ('20000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000032');
update public.members set status = 'revoked' where id = '20000000-0000-4000-8000-000000000034';
update public.members set status = 'suspended' where id = '20000000-0000-4000-8000-000000000035';

insert into public.library_pins (user_id, server_id, library_id, pinned_at) values
  ('20000000-0000-4000-8000-000000000031', '30000000-0000-4000-8000-000000000031', 2, '2026-11-28 10:00:00+00'),
  ('20000000-0000-4000-8000-000000000031', '30000000-0000-4000-8000-000000000032', 5, '2026-11-28 11:00:00+00'),
  ('20000000-0000-4000-8000-000000000032', '30000000-0000-4000-8000-000000000031', 9, '2026-11-28 09:00:00+00');

select ok(not has_function_privilege('anon', 'public.owner_library_pins()', 'EXECUTE'), 'Anonymous cannot read the owner''s pins');
select ok(has_function_privilege('authenticated', 'public.owner_library_pins()', 'EXECUTE'), 'Signed-in accounts may ask for the owner''s pins');

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000031', true);
select results_eq(
  $$select server_id, library_id from public.owner_library_pins()$$,
  $$values ('30000000-0000-4000-8000-000000000031'::uuid, 2), ('30000000-0000-4000-8000-000000000032'::uuid, 5)$$,
  'The owner reads their own pins, oldest first'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000032', true);
select results_eq(
  $$select server_id, library_id from public.owner_library_pins()$$,
  $$values ('30000000-0000-4000-8000-000000000031'::uuid, 2), ('30000000-0000-4000-8000-000000000032'::uuid, 5)$$,
  'An approved member reads the owner''s pins, not their own'
);
select is((select count(*)::integer from public.library_pins), 1, 'A member''s own pins are kept');
delete from public.library_pins where user_id = '20000000-0000-4000-8000-000000000031';
select throws_ok(
  $$insert into public.library_pins (user_id, server_id, library_id) values ('20000000-0000-4000-8000-000000000031', '30000000-0000-4000-8000-000000000033', 3)$$,
  '42501', null, 'A member cannot pin for the owner'
);
select is((select count(*)::integer from public.owner_library_pins()), 2, 'A member cannot unpin the owner''s pins');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000033', true);
select is((select count(*)::integer from public.owner_library_pins()), 0, 'A pending account reads no pins');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000034', true);
select is((select count(*)::integer from public.owner_library_pins()), 0, 'A revoked account reads no pins');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000035', true);
select is((select count(*)::integer from public.owner_library_pins()), 0, 'A suspended account reads no pins');
select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000031', true);
select is((select count(*)::integer from public.owner_library_pins()), 0, 'An account with no membership reads no pins');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000031', true);
insert into public.library_pins (server_id, library_id) values ('30000000-0000-4000-8000-000000000031', 7);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000032', true);
select is((select count(*)::integer from public.owner_library_pins()), 3, 'An owner''s new pin shows for members');

reset role;
set local role anon;
select throws_ok($$select * from public.owner_library_pins()$$, '42501', null, 'Anonymous calls are refused');

select * from finish();
rollback;

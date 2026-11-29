begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

update private.enrolment set approve_until = '-infinity';

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000041', 'test-own-pins-owner@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000042', 'test-own-pins-member@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000043', 'test-own-pins-other@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000044', 'test-own-pins-pending@maester.test', now(), '{}');

delete from private.owner;
insert into private.owner (account_id) values ('20000000-0000-4000-8000-000000000041');
update public.members set status = 'approved'
where id in (
  '20000000-0000-4000-8000-000000000041',
  '20000000-0000-4000-8000-000000000042',
  '20000000-0000-4000-8000-000000000043'
);

select ok(not has_function_privilege('anon', 'public.my_library_pins()', 'EXECUTE'), 'Anonymous cannot read pins');
select ok(not has_function_privilege('anon', 'public.set_library_pins(jsonb)', 'EXECUTE'), 'Anonymous cannot write pins');

set local role authenticated;

-- The owner sets the default, in their order.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000041', true);
select ok(public.set_library_pins('[{"server_id":"30000000-0000-4000-8000-000000000041","library_id":5},{"server_id":"30000000-0000-4000-8000-000000000042","library_id":2}]'), 'The owner writes their pins');
select results_eq(
  $$select server_id, library_id from public.my_library_pins() order by place$$,
  $$values ('30000000-0000-4000-8000-000000000041'::uuid, 5), ('30000000-0000-4000-8000-000000000042'::uuid, 2)$$,
  'The owner reads their own pins in their order'
);
select is(public.my_pins_are_custom(), false, 'The owner''s list is the default, not a custom one');

-- A member follows the owner's pins.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000042', true);
select results_eq(
  $$select library_id from public.my_library_pins() order by place$$,
  $$values (5), (2)$$,
  'A member who changed nothing reads the owner''s pins'
);
select is(public.my_pins_are_custom(), false, 'A member follows the default');

-- The owner reorders on another device: the follower sees it.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000041', true);
select public.set_library_pins('[{"server_id":"30000000-0000-4000-8000-000000000042","library_id":2},{"server_id":"30000000-0000-4000-8000-000000000041","library_id":5}]');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000042', true);
select results_eq(
  $$select library_id from public.my_library_pins() order by place$$,
  $$values (2), (5)$$,
  'The owner''s new order reaches a member who follows it'
);

-- The member makes the list their own.
select public.set_library_pins('[{"server_id":"30000000-0000-4000-8000-000000000041","library_id":5}]');
select is(public.my_pins_are_custom(), true, 'A member''s change makes the list their own');
select results_eq(
  $$select library_id from public.my_library_pins() order by place$$,
  $$values (5)$$,
  'The member reads their own list'
);

-- The owner's later change no longer reaches them, but reaches another member.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000041', true);
select public.set_library_pins('[{"server_id":"30000000-0000-4000-8000-000000000041","library_id":9}]');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000042', true);
select results_eq($$select library_id from public.my_library_pins()$$, $$values (5)$$, 'The owner''s change does not reach a member with their own list');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000043', true);
select results_eq($$select library_id from public.my_library_pins()$$, $$values (9)$$, 'The owner''s change reaches another member who follows');

-- The member goes back to the default.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000042', true);
select public.reset_library_pins();
select is(public.my_pins_are_custom(), false, 'A reset follows the default again');
select results_eq($$select library_id from public.my_library_pins()$$, $$values (9)$$, 'After a reset the member reads the owner''s pins');

-- A pending account keeps no pins and reads none.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000044', true);
select is((select count(*)::integer from public.my_library_pins()), 0, 'A pending account reads no pins');
select throws_ok(
  $$select public.set_library_pins('[]')$$,
  '42501', null, 'A pending account cannot write pins'
);

select * from finish();
rollback;

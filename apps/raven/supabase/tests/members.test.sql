begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

-- Most cases run after the auto-approval window; the window has its own cases below.
update private.enrolment set approve_until = '-infinity';

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'test-owner@maester.test', now(), '{}'),
  ('10000000-0000-4000-8000-000000000002', 'test-member@maester.test', now(), '{"is_owner":true,"role":"admin"}'),
  ('10000000-0000-4000-8000-000000000003', 'test-unverified@maester.test', null, '{}');

select is((select status from public.members where id = '10000000-0000-4000-8000-000000000001'), 'pending', 'Confirmed users start pending');
select is((select count(*)::integer from public.members where id = '10000000-0000-4000-8000-000000000003'), 0, 'Unverified users have no membership');
update auth.users set email_confirmed_at = now() where id = '10000000-0000-4000-8000-000000000003';
select is((select status from public.members where id = '10000000-0000-4000-8000-000000000003'), 'pending', 'Confirmation update enrols a user');
update public.members set status = 'revoked' where id = '10000000-0000-4000-8000-000000000003';
update auth.users set email = 'changed@maester.test' where id = '10000000-0000-4000-8000-000000000003';
select is((select email from public.members where id = '10000000-0000-4000-8000-000000000003'), 'changed@maester.test', 'Email changes synchronize');
select is((select status from public.members where id = '10000000-0000-4000-8000-000000000003'), 'revoked', 'Email change never restores access');

update private.enrolment set approve_until = 'infinity';
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000004', 'test-early@maester.test', now(), '{}'),
  ('10000000-0000-4000-8000-000000000005', 'test-early-unverified@maester.test', null, '{}');
select is((select status from public.members where id = '10000000-0000-4000-8000-000000000004'), 'approved', 'Sign-ups before the cutoff are approved');
update auth.users set email_confirmed_at = now() where id = '10000000-0000-4000-8000-000000000005';
select is((select status from public.members where id = '10000000-0000-4000-8000-000000000005'), 'approved', 'Confirmation before the cutoff approves');
update auth.users set email = 'changed-again@maester.test' where id = '10000000-0000-4000-8000-000000000003';
select is((select status from public.members where id = '10000000-0000-4000-8000-000000000003'), 'revoked', 'The approval window never restores access');
update private.enrolment set approve_until = '-infinity';

select is((select count(*)::integer from net.http_request_queue), 0, 'Unconfigured alerts send nothing');
select vault.create_secret('http://alerts.test/signup-alert', 'signup_alert_url');
select vault.create_secret('test-alert-secret', 'signup_alert_secret');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000006', 'test-alerted@maester.test', now(), '{}');
select is(
  (select convert_from(body, 'UTF8')::jsonb from net.http_request_queue where url = 'http://alerts.test/signup-alert'),
  '{"event": "signedUp", "email": "test-alerted@maester.test", "status": "pending"}'::jsonb,
  'A sign-up alerts the owner with its status'
);
select is(
  (select headers ->> 'x-signup-alert-secret' from net.http_request_queue where url = 'http://alerts.test/signup-alert'),
  'test-alert-secret',
  'The alert carries the shared secret'
);
update auth.users set email = 'test-alerted-again@maester.test' where id = '10000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from net.http_request_queue), 1, 'An email change sends no alert');
update public.members set status = 'approved' where id = '10000000-0000-4000-8000-000000000006';
select is(
  (select convert_from(body, 'UTF8')::jsonb from net.http_request_queue
    where convert_from(body, 'UTF8')::jsonb ->> 'event' = 'approved'),
  '{"event": "approved", "email": "test-alerted-again@maester.test"}'::jsonb,
  'Approving a member emails them'
);
update public.members set status = 'approved', updated_at = now() where id = '10000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from net.http_request_queue), 2, 'An approved member is never welcomed twice');
update public.members set status = 'revoked' where id = '10000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from net.http_request_queue), 2, 'Revoking access sends nothing');
update public.members set status = 'approved' where id = '10000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from net.http_request_queue), 3, 'Restoring access welcomes them again');
update private.enrolment set approve_until = 'infinity';
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000007', 'test-welcomed@maester.test', now(), '{}');
update private.enrolment set approve_until = '-infinity';
select is(
  (select array_agg(convert_from(body, 'UTF8')::jsonb ->> 'event' order by id) from net.http_request_queue
    where convert_from(body, 'UTF8')::jsonb ->> 'email' = 'test-welcomed@maester.test'),
  array['signedUp', 'approved'],
  'A sign-up the window approves alerts the owner and welcomes the member'
);

select ok(not has_table_privilege('anon', 'public.members', 'SELECT'), 'Anonymous cannot read members');
select ok(not has_table_privilege('authenticated', 'public.members', 'INSERT'), 'Clients cannot insert members');
select ok(not has_table_privilege('authenticated', 'public.members', 'UPDATE'), 'Clients cannot update members');
select ok(not has_table_privilege('authenticated', 'public.members', 'DELETE'), 'Clients cannot delete members');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'Clients cannot access the owner schema');
select ok(not has_function_privilege('anon', 'public.current_membership()', 'EXECUTE'), 'Anonymous cannot call account lookup');
select ok(not has_function_privilege('anon', 'public.list_members(integer,integer)', 'EXECUTE'), 'Anonymous cannot list members');
select ok(not has_function_privilege('anon', 'public.set_member_status(uuid,text)', 'EXECUTE'), 'Anonymous cannot approve');
select ok(not has_function_privilege('authenticated', 'private.enrol_confirmed_user()', 'EXECUTE'), 'Clients cannot run enrolment');
select ok(not has_function_privilege('authenticated', 'private.alert_signup()', 'EXECUTE'), 'Clients cannot send alerts');
select ok(not has_function_privilege('authenticated', 'private.mail_approval()', 'EXECUTE'), 'Clients cannot send welcomes');
select ok(not has_function_privilege('authenticated', 'private.post_member_mail(jsonb)', 'EXECUTE'), 'Clients cannot post member emails');
select ok(not has_table_privilege('authenticated', 'private.enrolment', 'UPDATE'), 'Clients cannot move the approval cutoff');

select throws_ok(
  $$update public.members set status = 'paused' where id = '10000000-0000-4000-8000-000000000003'$$,
  '23514', null, 'An unknown status is refused'
);
select lives_ok(
  $$update public.members set status = 'suspended' where id = '10000000-0000-4000-8000-000000000003'$$,
  'A member can be suspended'
);
update public.members set status = 'revoked' where id = '10000000-0000-4000-8000-000000000003';
update auth.users set created_at = '2026-11-28 14:04:00+00' where id = '10000000-0000-4000-8000-000000000002';

-- Bootstrap uses database-operator privileges, never a public first-signup rule.
delete from private.owner;
insert into private.owner (account_id) values ('10000000-0000-4000-8000-000000000001');
update public.members set status = 'approved' where id = '10000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.members), 1, 'RLS exposes only the caller membership');
select is((select status from public.current_membership()), 'pending', 'Pending account can check its state');
select is((select is_owner from public.current_membership()), false, 'User metadata cannot grant ownership');
select throws_ok($$select * from public.list_members()$$, '42501', 'Only the owner can list members', 'Pending cannot list members');
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000002', 'approved')$$, '42501', 'Only the owner can change access', 'Self approval is refused');
select throws_ok($$update public.members set status = 'approved'$$, '42501', 'permission denied for table members', 'Direct updates are refused');
select throws_ok($$select * from private.owner$$, '42501', 'permission denied for schema private', 'Owner configuration is private');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select is_owner from public.current_membership()), true, 'Bootstrapped approved owner is recognized');
select ok((select count(*) > 1 from public.list_members()), 'Owner can list members');
select is((select count(*)::integer from public.list_members(1, 0)), 1, 'Member listing is paginated');
select throws_ok($$select * from public.list_members(101, 0)$$, '22023', 'Invalid pagination', 'Page size is bounded');
select is((select status from public.set_member_status('10000000-0000-4000-8000-000000000002', 'approved')), 'approved', 'Owner can approve');
select is(
  (select count(*)::integer from net.http_request_queue
    where convert_from(body, 'UTF8')::jsonb = '{"event": "approved", "email": "test-member@maester.test"}'::jsonb),
  1,
  'The owner approving a member emails them'
);
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000001', 'revoked')$$, '42501', 'The owner cannot be changed here', 'Owner cannot revoke themselves');
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000002', 'pending')$$, '22023', 'Expected approved, revoked or suspended', 'No unsupported status transition');
select throws_ok($$select * from public.set_member_status('90000000-0000-4000-8000-000000000001', 'approved')$$, 'P0002', 'Verified member not found', 'Nonexistent or unverified account cannot be approved');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is((select status from public.current_membership()), 'approved', 'Approval visible without a new JWT');
select throws_ok($$select * from public.list_members()$$, '42501', 'Only the owner can list members', 'Approved member cannot list members');
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000003', 'approved')$$, '42501', 'Only the owner can change access', 'Approved member cannot approve others');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select status from public.set_member_status('10000000-0000-4000-8000-000000000002', 'revoked')), 'revoked', 'Owner can remove access');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is((select status from public.current_membership()), 'revoked', 'Revocation visible with the same identity');
select throws_ok($$select * from public.list_members()$$, '42501', 'Only the owner can list members', 'Revoked member cannot list members');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(
  (select signed_up_at from public.list_members() where id = '10000000-0000-4000-8000-000000000002'),
  '2026-11-28 14:04:00+00'::timestamptz,
  'The member list says when each account signed up'
);
select ok(
  (select bool_and(signed_up_at is not null) from public.list_members()),
  'Every member has a sign-up time'
);
select is(
  (select status from public.set_member_status('10000000-0000-4000-8000-000000000002', 'suspended')),
  'suspended',
  'Owner can suspend a removed member'
);
select is(
  (select signed_up_at from public.set_member_status('10000000-0000-4000-8000-000000000002', 'suspended')),
  '2026-11-28 14:04:00+00'::timestamptz,
  'A status change answers with the sign-up time'
);
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000001', 'suspended')$$, '42501', 'The owner cannot be changed here', 'Owner cannot suspend themselves');
select is(
  (select count(*)::integer from net.http_request_queue
    where convert_from(body, 'UTF8')::jsonb = '{"event": "approved", "email": "test-member@maester.test"}'::jsonb),
  1,
  'Suspending a member sends nothing'
);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is((select status from public.current_membership()), 'suspended', 'A suspended member can still read their membership');
select is((select is_owner from public.current_membership()), false, 'A suspended member owns nothing');
select throws_ok($$select * from public.list_members()$$, '42501', 'Only the owner can list members', 'Suspended member cannot list members');
select throws_ok($$select * from public.set_member_status('10000000-0000-4000-8000-000000000002', 'approved')$$, '42501', 'Only the owner can change access', 'A suspended member cannot restore themselves');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(
  (select status from public.set_member_status('10000000-0000-4000-8000-000000000002', 'approved')),
  'approved',
  'Owner can restore a suspended member'
);
select is(
  (select count(*)::integer from net.http_request_queue
    where convert_from(body, 'UTF8')::jsonb = '{"event": "approved", "email": "test-member@maester.test"}'::jsonb),
  2,
  'Restoring a suspended member welcomes them again'
);

select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from public.current_membership()), 0, 'Missing membership grants no access');

select * from finish();
rollback;

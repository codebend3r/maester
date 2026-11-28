begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000021', 'test-profile-other@maester.test', now(), '{}'),
  ('20000000-0000-4000-8000-000000000022', 'test-profile-member@maester.test', now(), '{}');

select ok(not has_table_privilege('anon', 'public.profiles', 'SELECT'), 'Anonymous cannot read profiles');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'user_id', 'INSERT'), 'Clients cannot name a profile owner');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'user_id', 'UPDATE'), 'Clients cannot move a profile to another account');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'updated_at', 'UPDATE'), 'Clients cannot set when a profile changed');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'DELETE'), 'Profiles are cleared, never removed');
select ok(not has_function_privilege('authenticated', 'private.touch_profile()', 'EXECUTE'), 'Clients cannot run the profile clock');

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000022', true);

insert into public.profiles (username) values ('Ada.Lovelace');
select is(
  (select user_id from public.profiles),
  '20000000-0000-4000-8000-000000000022'::uuid,
  'A profile belongs to the caller'
);
select is((select avatar from public.profiles), null, 'A username needs no picture');
insert into public.profiles (avatar) values ('data:image/webp;base64,UklGRg==')
on conflict (user_id) do update set avatar = excluded.avatar;
select is((select username from public.profiles), 'Ada.Lovelace', 'Saving a picture keeps the username');
select is((select avatar from public.profiles), 'data:image/webp;base64,UklGRg==', 'A WebP picture is kept');
update public.profiles set avatar = 'data:image/jpeg;base64,/9j/4AAQ';
select is((select avatar from public.profiles), 'data:image/jpeg;base64,/9j/4AAQ', 'A JPEG picture is kept');
update public.profiles set username = null, avatar = null;
select is((select count(*)::integer from public.profiles where username is null and avatar is null), 1, 'Both parts clear');
update public.profiles set username = 'ada_99';

select throws_ok($$update public.profiles set username = 'ab'$$, '23514', null, 'A username under 3 characters is refused');
select throws_ok($$update public.profiles set username = repeat('a', 31)$$, '23514', null, 'A username over 30 characters is refused');
select throws_ok($$update public.profiles set username = 'ada lovelace'$$, '23514', null, 'A username with a space is refused');
select throws_ok($$update public.profiles set avatar = 'https://example.test/me.png'$$, '23514', null, 'A picture that is no data URL is refused');
select throws_ok($$update public.profiles set avatar = 'data:image/svg+xml;base64,PHN2Zz4='$$, '23514', null, 'An SVG picture is refused');
select throws_ok(
  $$update public.profiles set avatar = 'data:image/webp;base64,' || repeat('A', 204800)$$,
  '23514', null, 'A picture over 200 KB is refused'
);
select throws_ok(
  $$update public.profiles set user_id = '20000000-0000-4000-8000-000000000021'$$,
  '42501', null, 'A profile cannot be moved to another account'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000021', true);
select is((select count(*)::integer from public.profiles), 0, 'RLS hides another account''s profile');
update public.profiles set username = 'taken';
select is((select count(*)::integer from public.profiles), 0, 'Another account''s profile cannot be changed');
select throws_ok(
  $$insert into public.profiles (username) values ('ADA_99')$$,
  '23505', null, 'A username taken in another case is refused'
);

reset role;
delete from auth.users where id = '20000000-0000-4000-8000-000000000022';
select is(
  (select count(*)::integer from public.profiles where user_id = '20000000-0000-4000-8000-000000000022'),
  0,
  'A deleted account takes its profile'
);

select * from finish();
rollback;

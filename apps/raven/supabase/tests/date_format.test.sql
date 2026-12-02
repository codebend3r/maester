begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000031', 'test-dates@maester.test', now(), '{}');

select ok(has_column_privilege('authenticated', 'public.account_preferences', 'date_format', 'INSERT'), 'Clients choose a date format');
select ok(has_column_privilege('authenticated', 'public.account_preferences', 'date_format', 'UPDATE'), 'Clients change their date format');

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000031', true);

insert into public.account_preferences (show_pin_servers) values (true);
select is((select date_format from public.account_preferences), 'month-first', 'An account that never chose writes the month first');

insert into public.account_preferences (show_pin_servers, date_format) values (true, 'day-first')
on conflict (user_id) do update
  set show_pin_servers = excluded.show_pin_servers, date_format = excluded.date_format;
select is((select date_format from public.account_preferences), 'day-first', 'Writing a date format changes it');
select is((select show_pin_servers from public.account_preferences), true, 'The other preferences stay as they were');

select throws_ok(
  $$update public.account_preferences set date_format = 'iso'$$,
  '23514', null, 'A date format that is not one of the two is refused'
);

select * from finish();
rollback;

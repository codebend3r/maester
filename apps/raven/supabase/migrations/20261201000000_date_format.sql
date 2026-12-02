-- How the account's dates are written, in every app: the month before the day ("Oct 29, 1982") or
-- the day before the month ("29 Oct 1982"). The values are `DATE_FORMATS` in `@raven/core`.
alter table public.account_preferences
  add column date_format text not null default 'month-first'
  check (date_format in ('month-first', 'day-first'));

-- A client writes only what it chooses, so the new column is granted beside the first.
grant insert (date_format) on public.account_preferences to authenticated;
grant update (date_format) on public.account_preferences to authenticated;

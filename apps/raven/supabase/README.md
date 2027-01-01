# Raven authentication database

Supabase Auth and membership approval, owned by Raven. This project holds the database; Raven's server enforces it. Once Raven runs with accounts `ready` (see `apps/raven/docs/accounts.md`), every protected route needs an approved account and management is the owner's.

## Local development

Install Docker, start its daemon, then run from the repo root:

```sh
bun install
bunx nx run @raven/supabase:db:start
bunx nx run @raven/supabase:test:db
bunx nx run @raven/supabase:lint:db
```

The pinned CLI starts only Postgres, Auth, PostgREST, Kong and Mailpit. API: `http://127.0.0.1:54321`; Mailpit: `http://127.0.0.1:54324`. Email callbacks use Raven at `http://localhost:5175/auth/confirm`, which Raven's web app handles (see `apps/raven/README.md`).

`db:keys` creates a gitignored ES256 key once with private file permissions; restart preserves it. `db:status` prints local connection settings, including secrets: never paste its output into a PR. `db:reset` destroys and reseeds the local database; `db:stop` stops this project's containers.

| Email                  | Access          | Password         |
| ---------------------- | --------------- | ---------------- |
| `owner@maester.test`   | Approved owner  | `RavenLocal123!` |
| `friend@maester.test`  | Approved member | `RavenLocal123!` |
| `waiting@maester.test` | Pending         | `RavenLocal123!` |
| `removed@maester.test` | Revoked         | `RavenLocal123!` |

All seeded accounts are verified. Use a fresh signup to test confirmation delivery in Mailpit.

`bunx nx run @raven/supabase:test:signup:ci` starts the stack and runs `e2e/signup.test.ts`, a sign-up end to end. It serves the Edge Functions (`supabase functions serve`, with test-only secrets and `SMTP_PORT=1025` for Mailpit's plain SMTP) and points the Vault secrets at `http://kong:8000/functions/v1/signup-alert`. It then signs up two fresh addresses: one pending, which the seeded owner approves and then suspends, and one inside the approval window. It checks every email in Mailpit, and that pg_net's calls all answered 2xx. It removes the Vault secrets, restores `approve_until` and deletes its users when it ends. `[local_smtp]` sends Auth's local emails from `Raven <admin@maester.tv>`, as production does. Never deploy `seed.sql` or these credentials to production.

## Authorization contract

- Confirmed users receive a `public.members` row: `approved` while the confirmation lands before `private.enrolment`'s `approve_until`, `pending` after it. Email changes never approve or restore access, inside the window or out.
- Every new membership row queues a sign-up alert (see "Sign-up alerts") with the address and its status. Email changes send none.
- Authenticated users can read their own membership, but cannot write memberships or read the private owner table.
- `current_membership()` returns zero or one row: `id`, `email`, `status`, `is_owner`. It uses the current caller, not a supplied account id.
- `list_members(page_size, page_offset)` and `set_member_status(member_id, member_status)` require the approved configured owner. Both answer each member's `signed_up_at`, `auth.users.created_at` (the membership's own `created_at` is when the email was confirmed). Lists are capped at 100 rows per call. Status writes accept only `approved`, `revoked` or `suspended`; the owner cannot change their own access through this RPC.
- A `suspended` member keeps their account and still signs in: `current_membership()` answers `suspended`, Raven's server refuses every other route with the `suspended` reason (403), and every client shows a banner asking them to email admin@maester.tv. Suspending sends no email; restoring access is a change to `approved`, so it welcomes them again as a restore after removal does.
- Ownership is a UUID in `private.owner`, never an email match, user metadata, a stale JWT role or whichever person signs up first.
- `public.account_servers` (the extra Raven servers on an account, by each server's own `serverId`, with a name and an origin) and `public.library_pins` (the account's pinned libraries, by server id and library id) are the caller's alone: row level security limits every select, insert, update and delete to `user_id = auth.uid()`, and the grants let a client write only `server_id`, `name` and `origin` (renaming changes `name` and `origin`) and `server_id` and `library_id`, so the database sets the owner, the row id and the times. A name is 1 to 80 characters with no edge spaces, an origin a bare `http` or `https` one. An account holds at most 20 servers and 100 pins (triggers, `23514` past them), a server once, and removing a server removes its pins; deleting the user removes both.
- `public.profiles` is each account's optional username and picture, one row per account, the caller's alone in the same way: row level security limits select, insert and update to `user_id = auth.uid()`, a client writes only `username` and `avatar` (a profile is cleared, never deleted), and the database sets `user_id` and `updated_at`. A username is 3 to 30 letters, digits, `_`, `.` or `-`, unique whatever its case (`23505`, a 409 through PostgREST, for one taken). Storage is off in this project, so the picture is kept in the row: a base64 `data:image/webp`, `jpeg` or `png` URL of at most 200 KB, which every client crops to a square and sizes to 256 by 256 before it saves (`AVATAR_RULES` in `@raven/core`).
- `start_device_sign_in(device_name)` is the one function a signed-out caller may run: a TV starting a sign-in by code. `device_sign_in_request(code)` and `approve_device_sign_in(code)` take a signed-in account, and approving binds the code to the caller, never to a supplied account id. `claim_device_sign_in(device_code)` is the service role's alone, called by the `device-sign-in` Edge Function (see "Signing in on a TV").
- Call RPCs with the publishable key and the user's access JWT. No client and no Raven server holds a service-role key; the `device-sign-in` Edge Function is the only code that uses one. Check current membership on protected requests: deleting refresh sessions alone does not invalidate existing JWTs.
- **The owner's pins are everyone's default.** Every approved account reads its pins in their order through `public.my_library_pins()`: a security definer function that answers the caller's own `library_pins` rows (server id, library id, when pinned, `place`) once the caller is the owner or keeps a list of its own, else the owner's, live, and nothing to a pending, revoked or suspended account. `public.set_library_pins(pins)` replaces the caller's whole ordered list (at most 100, `23514` past them), and a member who calls it keeps that list from then on (`private.custom_pins`, read through `public.my_pins_are_custom()`), so the owner's changes no longer reach it; `public.reset_library_pins()` puts a member back on the owner's. `public.owner_library_pins()` stays only for apps installed before. The clients drop a pin on a library the viewer's server does not list for them (a locked one, for a member) and a pin on a server they do not keep.

## Production deployment, operator only

A PR never creates a paid project, sends production email or changes the running server. Do these steps deliberately when ready to deploy.

1. Create the Supabase project and choose the same Postgres major version as `config.toml`. Enable an asymmetric ES256 signing key in the Auth dashboard; the runtime will not accept legacy HS256 tokens. Cloud signing keys never come from the local development key file.
2. Configure your SMTP provider and sender SPF, DKIM and DMARC records. Every email comes from `Raven <RAVEN_ADMIN_EMAIL>`, `admin@maester.tv` when the variable is unset (`scripts/production.sh` reads it from the operator shell, the `signup-alert` function from its secrets), so the provider must be verified for that address's domain, `maester.tv`: Resend is (its `resend._domainkey` DKIM record and the `send.maester.tv` return path are at Porkbun), at `smtp.resend.com` with the user `resend` and an API key as the password. Gmail's SMTP would rewrite the sender to the Gmail account. The script uses port 587. Enable leaked-password protection in the Auth dashboard if available on the selected plan; it is not a local CLI configuration field.
3. Authenticate the pinned CLI and link it to the intended project, from the repo root:

   ```sh
   bunx nx run @raven/supabase:db:login
   bunx nx run @raven/supabase:db:link -- --project-ref YOUR_PROJECT_REF
   ```

4. Export `SUPABASE_PROJECT_REF`, `RAVEN_AUTH_SITE_URL` (the HTTPS Raven origin, no trailing slash), `SUPABASE_AUTH_SMTP_HOST`, `SUPABASE_AUTH_SMTP_USER` and `SUPABASE_AUTH_SMTP_PASS` in your operator shell. Keep saved secrets under `apps/raven/`, never in a root `.env` or a committed file. Supply the database password securely when the CLI requests it.
5. Run `bunx nx run @raven/supabase:deploy`. It validates the linked ref and displays a configuration diff before applying database migrations, then prompts before pushing auth configuration. Check that the diff names the production Raven origin, not localhost. Database push does not include the seed. The config script renders from the local config in a temporary workdir, replacing the origin, omitting the local signing key path and adding SMTP via environment references. It leaves the checked-in local config untouched.
   After the first deploy, a merge into main that adds a migration pushes it for you: `.github/workflows/supabase-migrations.yml` links the project and runs `deploy:db`, once the owner approves the run in the `supabase-production` environment, which holds the `SUPABASE_ACCESS_TOKEN` secret; the CLI reaches the database through a temporary login role it makes with that token, so no database password is stored. It pushes migrations only; the auth config and the Edge Function stay with `deploy`. A merge ships before the next release, so a migration must keep the running clients working.

6. Check the Auth dashboard and real email delivery. The four auth emails (`templates/`) are tables with inline styles in Raven's colours, with Outlook's VML button and a spelled-out link under it, so every mail client draws them; oxfmt leaves them alone (`.oxfmtrc.json`), since it splits Outlook's conditional comments. Email templates use the configured `SiteURL` plus `/auth/confirm`, not a client-supplied redirect. The handler will call `verifyOtp` with the hash and the email type and immediately strip it from the URL. Recovery and email changes have their own token types. Never log hashes.
7. Sign up and confirm your owner account. Sign up through Raven's own `/sign-up` page (or the Supabase Auth signup API) and confirm the email. Find that account's UUID in Auth, then run the following as the database operator in the SQL editor, replacing the UUID:

   ```sql
   begin;
   update public.members set status = 'approved', updated_at = now()
   where id = 'YOUR_VERIFIED_USER_UUID';
   insert into private.owner (account_id)
   values ('YOUR_VERIFIED_USER_UUID');
   commit;
   ```

   The foreign key refuses an unverified or nonexistent member; the singleton refuses a second owner. Do not turn this into a public bootstrap endpoint. Check `current_membership()` using your user session before proceeding.

8. Run security/performance advisors and verify that the publishable key alone cannot read memberships or call the RPCs. Keep configuration changes in code; dashboard-only settings are the signing key, leaked-password protection and this explicit owner bootstrap.

Ownership transfer is an operator-only transaction: approve the verified replacement account, update the singleton owner UUID and verify the new owner's access. Never expose that transaction through a member-management screen.

## Cutover to enforced accounts, operator only

Setting the three Supabase variables on Raven turns enforcement on for everyone who reaches it, so do this once, in order, and not before the steps above are done.

1. Push migrations, then the auth config, to the cloud project (the production deployment above). Confirm the asymmetric ES256 signing key is active, leaked-password protection is on and the rate limits are set.
2. Configure the SMTP provider and the sender DNS (SPF, DKIM, DMARC). Send a real signup and a real recovery email, and open each link in another browser.
3. Set `site_url` and the redirect allowlist to Raven's real web origins: the Netlify site (and Raven's public origin, if the web app is ever opened there directly).
4. Bootstrap the owner (step 7 above): sign up, verify, set the private owner UUID and approve the owner.
5. Release the compatible Raven (`raven-auth-desktop` merged and tagged) and tell its users that older builds lose access to an enforcing server.
6. Back up `/volume1/docker/raven/data` (SQLite, settings and the admin secret), for a rollback.
7. Stage the whole flow: a staging Raven with accounts `ready` behind a Netlify deploy preview. Verify Netlify forwards `Cookie`, `Authorization` and server-sent events unbuffered, and caches no `/api` response.
8. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `RAVEN_WEB_URL` in Vhagar's `.env`, and review `RAVEN_MEDIA_ORIGINS` and `RAVEN_WEB_ORIGINS`. `ADMIN_PASSWORD` becomes inert; keep it only for the rollback. Deploy (the `deploy-raven-to-nas` skill). The first `ready` start records that this server enforces accounts.
9. From outside the home network, check: anonymous API, media and artwork requests fail (`401`), `/api/health` answers, the owner approves a second account, that account plays but cannot manage (`PUT /api/settings/display` gives `403`), and removing it blocks its original JWT and its ticket on the next request, and ends an open playback within a minute.
10. Back up `/volume1/docker/raven/data` before the deploy that brings per-account viewing data: its migration rewrites three tables and has no down migration. After that deploy, sign in once as the owner before inviting anyone: the owner's first visit adopts everything recorded before accounts (including what members played between enforcement and this deploy, which Raven never recorded an author for), and until then members see empty lists. The server log has one line with the counts moved and no id or email.

A server that has run `ready` stays closed if its Supabase settings go missing: it answers `503` everywhere but `/api/health`, `/api/auth/config` and `/api/media-origins/ping`. Rolling back is `RAVEN_ACCOUNTS=off` with the Supabase variables removed, which reopens anonymous access and brings the admin password and the browser PIN back. It is an explicit security decision, not an automatic fallback, and Raven logs a warning on every start while it is set.

## Member emails and the approval window, operator only

Until `approve_until` (Dec 1 2026 at 00:00 New York time, set by the migration) a confirmed sign-up is approved at once; after it, it waits for the owner in the Users section of Raven's Settings (`/settings?tab=users`). Move the cutoff as the database operator in the SQL editor:

```sql
update private.enrolment set approve_until = '2027-01-01 00:00 America/New_York';
```

Every sign-up, approved or pending, emails the owner through the `signup-alert` Edge Function: who signed up (their address), that they want to become a member, and a link to `RAVEN_WEB_URL` plus `/admin?tab=users`, which opens Users in Settings, where the owner approves them. The alert goes out when the address is confirmed, since that is when the membership row appears; an unconfirmed sign-up sends none. A pending sign-up also thanks the member ("Thanks for signing up for Raven") and says they will hear once approved. A member gets "Welcome to Raven" once they are approved, by the owner (`set_member_status`, or access restored after a removal or a suspension) or by the approval window at sign-up: a guide to Continue watching, Binge, Requests, Favourites, pinned libraries, downloads, the apps and signing in on a TV (`RAVEN_FEATURES` in `functions/signup-alert/alert.ts`), with a link to `RAVEN_WEB_URL` to sign in and a word on Forgot password?; a removal or a suspension sends nothing. Every email is HTML in Raven's colours with the Raven mark (served by the web app at `RAVEN_WEB_URL` plus `/brand/raven-mark-on-dark.png`; `functions/signup-alert/template.ts`, every address escaped) with a plain text copy. The `alert_signup` trigger (an `event` of `signedUp`, with the address and status) and the `mail_approval_on_insert` and `mail_approval_on_update` triggers (an `event` of `approved`, with the address) post through `private.post_member_mail` with `pg_net`, sending a shared secret the function checks. Without the two Vault secrets below, sign-ups still enrol and the database logs a warning instead. Every one comes from `Raven <RAVEN_ADMIN_EMAIL>` (`admin@maester.tv` when unset), as the auth emails do, and the owner's alerts go to `SIGNUP_ALERT_TO`, the admin's address when unset. Edge Functions refuse outbound SMTP on ports 25 and 587, so the function connects on 465 (implicit TLS), which Resend's `smtp.resend.com` accepts.

1. Generate the shared secret with `openssl rand -hex 32`. Keep it out of every committed file.
2. Set the function's secrets with the pinned CLI, then deploy it from the repo root (`deploy` runs `deploy:functions` last). The secrets go straight to the CLI, not through Nx, which would print them in its task output:

   ```sh
   (cd apps/raven/supabase && bunx supabase secrets set --workdir .. SIGNUP_ALERT_SECRET=... \
     RAVEN_ADMIN_EMAIL=admin@maester.tv SMTP_HOST=smtp.resend.com SMTP_USER=resend \
     SMTP_PASS=re_... RAVEN_WEB_URL=https://raven.example)
   bunx nx run @raven/supabase:deploy
   ```

   `deploy` ends with `deploy:verify` (`scripts/check-production.sh deploy`). It fails when `SIGNUP_ALERT_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` or `RAVEN_WEB_URL` is missing from `supabase secrets list`, or when a GET to the deployed function answers anything but 405 (a boot crash answers 500). `SMTP_PORT` is optional and defaults to 465; set it only for a local test.

3. Store the function's address and the same secret in Vault, in the SQL editor:

   ```sql
   select vault.create_secret('https://YOUR_PROJECT_REF.supabase.co/functions/v1/signup-alert', 'signup_alert_url');
   select vault.create_secret('THE_SHARED_SECRET', 'signup_alert_secret');
   ```

4. Check the wiring as the database operator: `supabase_migrations.schema_migrations` lists `20261020000000` and `20261115000000`, `public.members` has the `alert_signup`, `mail_approval_on_insert` and `mail_approval_on_update` triggers, `pg_net` is installed and `vault.secrets` holds both names. A project missing any of them enrols sign-ups silently.
5. Sign up a test address and check that the owner's email arrives, then approve it and check the member's. `net._http_response` holds each call's status for a few hours; a `401` means the two secrets differ.

`.github/workflows/supabase-production-check.yml` runs `check:production` daily and on demand in the `supabase-production` environment: the same two checks, plus pg_net's answers from the last day (at most `pg_net.ttl`, 6 hours). A failed run is GitHub's email to the owner.

## Signing in on a TV, operator only

A TV signs in by a code scanned with a phone, so nobody types a password with a remote. The `device_sign_ins` migration holds the sign-ins (`private.device_sign_ins`, the TV's secret kept only as its SHA-256) and four functions: `start_device_sign_in` (open to a signed-out TV, capped at 500 waiting codes, each ten minutes long), `device_sign_in_request` and `approve_device_sign_in` (a signed-in account, from Raven web's `/link`), and `claim_device_sign_in` (the service role alone). The `device-sign-in` Edge Function is what a waiting TV asks: it claims with the TV's secret and, once approved, has Supabase Auth make a one-time sign-in link for the approver's address, spends the link itself and hands the TV the session. The link is never mailed, and the function logs nothing.

It needs no secret of its own: Supabase gives every Edge Function `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. `verify_jwt` is off for it in `config.toml`, since the TV is signed out; the device code is what it checks. Until the migration and the function are deployed (`deploy`), a TV's `start_device_sign_in` answers 404 and its sign-in screen simply shows no code.

After deploying, check it end to end: open a TV build's sign-in screen, scan the code, approve it on `RAVEN_WEB_URL` plus `/link`, and see the TV open Home within five seconds. `RAVEN_WEB_URL` on the Raven server is what Raven's QR code points at, and `WREN_WEB_URL` what Wren's does, so each must be an address phones can open.

## CI and rollout

The `Supabase` PR job sets up Deno, type-checks and tests both Edge Functions (`check:functions`, `test:functions`), then starts the Docker stack (Mailpit and the Edge Runtime included) and runs the pgTAP authorization tests and database lint as one target (`test:db:ci`), then the sign-up end to end (`test:signup:ci`), and stops the stack even on failure. Nx caches all three targets, so a PR that leaves `@raven/supabase` alone restores their pass and starts no containers. General `verify`, `affected` and git hooks do not start Docker or deploy anything.

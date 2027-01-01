# Claude context for this workspace

## Rules

- The root holds only workspace files. Anything that belongs to a product (its image, compose, env, docs, version) goes under `apps/<product>/`.
- Run tasks through Nx from the repo root: `bunx nx run @sparrow/api:test`, `bunx nx run-many -t test`, `bun run verify`, `bun run affected`.
- Never pass `--skip-nx-cache` or set `NX_SKIP_NX_CACHE`, anywhere: it ignores the results Nx holds and saves none, so the next run is slow too. Every check, build and suite is cached, and the same command run again with nothing changed finishes in seconds; work outside a task (booting a simulator, installing an app) waits until Nx has no pass. `test_build_jobs.py` fails on the flag.
- Never put a `.env` at the repo root; Nx loads it into every task. Each product reads its own beside its compose file.
- Commits and PRs follow the `commit-format` and `pr-format` skills (`MAE:` prefix).
- lefthook's git hooks (`lefthook.yml`) run on every commit and push: pre-commit runs lint-staged (`lint-staged.config.ts`) to lint and format the staged files, and pre-push runs the checks `verify` runs but `dead-code`, `dead-css`, `lighthouse` and `axe`, which only the PR checks run, as one Nx run (`bun run verify:push`), beside the repository-rule audit (`bun run claude-audit`, `scripts/audit_claude_md.sh`), which has Claude Code read the commits being pushed against `CLAUDE.md`. Never skip the hooks with `--no-verify` or `LEFTHOOK=0`; fix what they report.
- TypeScript only: no `.js`, `.jsx`, `.mjs` or `.cjs` files anywhere, config files included.
- A `package.json` script runs one command. Steps become scripts of their own, chained with `bun run --sequential build:clean build:compile` (or `--parallel`), never with `&&`, `||` or `;`. The pre-push hook and the `one-command-per-script` target (in `verify`, `affected` and the PR checks) reject a chained script.
- Every import of a project's own modules goes through its `@/` alias and names no extension: `@/lib/api`, never `./api`, `../lib/api` or `@/lib/api.js`. oxlint's `no-restricted-imports` fails on anything else. Non-TypeScript assets keep their extension (`@/player/Player.module.scss`). Node needs relative `.js` paths at runtime, so the server and core builds run `tsc-alias` after `tsc` to rewrite the alias in `dist` only.
- Writing: no em dashes or en dashes anywhere, including comments and UI copy.
- Product names are always capitalized in prose: Raven, Wren and Sparrow, never `raven`, `wren` or `sparrow`. That covers READMEs, docs, comments, UI copy, commit messages, PR bodies and chat replies. Only identifiers stay lowercase: package names (`@raven/web`), paths (`apps/raven`), script names (`dev:raven`), URLs and code symbols.
- Command examples run a `package.json` script as `bun <script>` (`bun verify`, `bun dev:raven`), never `bun run <script>`. The exceptions are `build`, `help` and `test`, which Bun has commands of its own for, and a `bun run` that takes a flag (`bun run --sequential`).
- A comment that fits on one line uses `//`, always, a doc comment on an export or a type included. A comment that spans more than one line is one `/** ... */` block: never `/* ... */`, and never stacked `//` lines. oxlint's `maester/comment-form` rule (`tooling/web/oxlint-comments.ts`, a JS plugin `tooling/oxlint/base.json` loads) fails on any other form in every `lint:ts`, and `oxlint --fix`, which lint-staged runs on every commit, rewrites them.
- Exceptions: comments inside JSX stay `{/* ... */}`, since JSX has no `//`; a comment with code after it on the same line stays a block, since `//` would swallow the code; and a tool's directive (`// oxlint-disable-next-line`, `// @ts-expect-error`, `/* @vite-ignore */`) keeps the form its tool reads.

## TypeScript

- Use type guards wherever possible.
- Never use `any`; narrow the type or write a type guard. oxlint's `no-explicit-any` fails on it.
- Never cast types under any circumstance, and never double cast (`as any as string`). `as const` is not a cast.
- If a type can't be inferred and narrowing is not an option, use `unknown`.
- Model alternatives as discriminated unions so invalid states are unrepresentable. Switch on the discriminant and exhaustiveness-check the `default` case by assigning to `never`.
- No enums. Use `as const` arrays or objects and derive the union from them: `(typeof X)[number]`, `keyof typeof X`.
- No string literals that act as identifiers. A status, a kind, a discriminant tag, a route path, an event or channel name, a header, a storage or query key, an environment variable name, an error code: each is a value of an `as const` object or array, declared once and imported wherever it is read, compared or switched on. The constant is the single source of truth and the types come from it, never the other way round:

  ```ts
  export const ROLES = {
    admin: 'ADMIN_ROLE',
    editor: 'EDITOR_ROLE',
    viewer: 'VIEWER_ROLE',
  } as const
  export type RoleKey = keyof typeof ROLES
  export type Role = (typeof ROLES)[RoleKey]
  ```

  Code then writes `ROLES.admin`, never `'ADMIN_ROLE'`, so a misspelling is a compile error instead of a branch that never runs. The guard for the boundary checks against `Object.values(ROLES)`. UI copy follows the same rule: every label, heading, button text, placeholder, `aria-label` and on-screen message is a value of an `as const` object, declared once and imported wherever it renders, so JSX writes `{AUTH_COPY.signIn}`, never `Sign in`:

  ```ts
  export const AUTH_COPY = {
    signIn: 'Sign in',
    signOut: 'Sign out',
  } as const
  ```

  Error and log messages, test names, import paths, SCSS module class references (`styles.card`), the result of `typeof` and the literal inside the constant's own declaration are exempt: they are developer-facing or already typed, not identifiers.

- No dead code. Every export has an importer, every file is reachable from an entry point, every function, variable, parameter and type is read, and every dependency in `package.json` is imported. Delete what is unused instead of commenting it out or keeping it for later; git has it. oxlint's `no-unused-vars` catches the locals, and the `dead-code` target (knip, in `verify`, `affected` and the PR checks) catches unused exports, files and dependencies.
- `type` aliases, never `interface`, except where declaration merging requires one (the `.d.ts` augmentation of bun:test's `Matchers`). oxlint's `consistent-type-definitions` enforces it.
- Use `as const satisfies <Type>` to check a literal value against a type without widening it.
- Derive types from their single source of truth instead of writing a parallel shape by hand: `typeof` for values, `ReturnType` and `Parameters` for functions, indexed access for part of another type.
- Never use a non-null assertion (`!`) outside a test file; narrow the value or fail explicitly instead. oxlint fails on it everywhere but the test files.
- Never `@ts-ignore`. If a suppression is truly unavoidable, use `@ts-expect-error` with a reason on the same line.
- Validate untrusted data (route params, query strings, request bodies, fetch responses, file contents) with a type guard at the boundary. Code past the boundary trusts the narrowed type; it does not re-check. raven's guards live in `@raven/core`.
- Never use inline types for a function signature, lean towards using defined types even for one-off functions

## Code style

- Never use `for`, `for...of` or `for...in` loops; reach for the array methods (`map`, `filter`, `reduce`, `flatMap` and the rest). Prefer `reduce` to accumulate.
- `!!value` for boolean conversion.
- do not use `foo?.boo === true`, always use the double bang (`!!`) to make the code more readable
- Never nest ternaries. One ternary is fine; a ternary inside another's condition or either branch is not. Reach for an `as const` lookup object, a named variable or a small function with guard clauses instead.
- Prefer optional chaining (`?.`), and always pair it with nullish coalescing (`??`) to supply a fallback.
- One object parameter instead of several positional ones, so argument order doesn't matter: `doSomething({ foo, bar, hello })`, never `doSomething(foo, bar, hello)`.
- In JSX, `&&` rather than a ternary with a `null` branch.
- Don't write comments that restate what the code already says. Comment only a non-obvious why: a workaround, a constraint, a gotcha.
- Return early with guard clauses instead of nesting; no `else` after a branch that returns.
- `const` by default, `let` only when reassignment is required, never `var`. oxlint's `prefer-const` and `no-var` enforce it.
- Don't mutate inputs or shared values. Prefer the non-mutating operations: spread, `toSorted`, `toReversed`, `with`.
- `??` for defaults, not `||`, unless coercing every falsy value is the actual intent.
- Never leave a promise floating: `await` it or handle its rejection explicitly. oxlint runs no `no-floating-promises` check here, so nothing catches it but you.
- Throw only `Error` instances or subclasses, never strings or plain objects.
- Named exports only. A config file a tool reads through a default export (`vite.config.ts`, `vitest.config.ts`) is exempt in its project's `.oxlintrc.json`.
- Name booleans as predicates: `is`, `has`, `should`, `can`.

## React

These apply to every React project: `@raven/web`, `@wren/web`, `@sparrow/web`, `@raven/ui`, the device app `@raven/app`, Wren `@wren/app` and Wren on TV `@wren/tv`. Raven's UI is `@raven/web`'s `src/desktop`.

- Global state lives in zustand, never in a React context. State that more than one component reads or writes is a store in the project's `src/stores/`, made with `create` (`apps/raven/web/src/stores/theme.ts`, `libs/raven/ui/src/stores/playerPrefs.ts`). A component reads it through a selector, `useTheme((state) => state.theme)`, so it re-renders only when its slice changes. Never write a `createContext` and a `*Provider` to pass state, a setter or a callback down the tree: the component that needs the value imports the store.
- State one component owns stays in `useState` or `useReducer`, and server data stays in TanStack Query. A store holds client state the tree shares, not a copy of an API response.
- The one exception is a provider a library requires: TanStack Query's `QueryClientProvider`, React Router's `RouterProvider`.
- A component that can render more than one thing picks what to render from an object map, never with early returns, a `switch` or an `if`/`else` chain. Key the map by the values of an `as const` object, type it with `as const satisfies Record<Union, ComponentType<Props>>` so a missing or misspelled key is a compile error (this replaces the `never` exhaustiveness check for rendering), and look the component up by key. Every static object involved, the keys and the map alike, ends in `as const`. Showing or hiding a single element stays `&&`.

  ```tsx
  export const LOAD_STATES = {
    loading: 'loading',
    failed: 'failed',
    ready: 'ready',
  } as const
  export type LoadState = (typeof LOAD_STATES)[keyof typeof LOAD_STATES]

  const LIBRARY_VIEWS = {
    [LOAD_STATES.loading]: LibrarySpinner,
    [LOAD_STATES.failed]: LibraryError,
    [LOAD_STATES.ready]: LibraryGrid,
  } as const satisfies Record<LoadState, ComponentType>

  type LibraryViewProps = { state: LoadState }

  export function LibraryView({ state }: LibraryViewProps) {
    const View = LIBRARY_VIEWS[state]
    return <View />
  }
  ```

  Don't: `if (state === LOAD_STATES.loading) return <LibrarySpinner />`, `switch (state) { case LOAD_STATES.failed: return <LibraryError /> }`, or a ternary chain choosing between components.

## CSS

These apply to the web apps, `@raven/web`, `@wren/web` and `@sparrow/web`, and to `@raven/ui`, whose styles both raven clients import. Each app has its own tokens, so "the app's `globals.scss`" means `libs/raven/ui/src/styles/globals.scss` for raven, `apps/wren/wren-web/src/styles/globals.scss` for Wren on the web (which wears Wren's own tokens, not raven's) and `apps/sparrow/web/src/styles/globals.scss` for sparrow.

- No dead selectors. Every class in a `*.module.scss` is referenced from the component that imports it, and every rule in `globals.scss` and `elements.scss` matches an element some component renders. Delete a selector when its last use goes; a stale class in a module is dead code. The `dead-css` target (in `verify`, `affected` and the PR checks) fails on a module class no TSX reads.
- Component styles are SCSS modules (`*.module.scss`), imported through the `@/` alias, never a relative path. The `react-ts-css` editor extension flags aliased imports as unresolved; that is a tooling bug to fix in tooling, not a reason to relativize the import.
- Raven's shared styles live in `libs/raven/ui/src/styles/`; sparrow's remain in its web app. The app's `globals.scss` holds the design tokens, resets and typographic primitives. raven also has `libs/raven/ui/src/styles/elements.scss`, the default look of each element, inside `:where()` so any class beats it. Everything else belongs in a component module.
- Containers drive layout: the container defines the child's available width and height, its padding, and the spacing between children; the children only care about their content. Moving a child to a different container may lay it out differently, because the container specifies the layout.
- Layout is CSS grid, with `gap` between items and padding on the container. Avoid margins for spacing at all cost. That includes prose: a rendered-markdown container is a grid too, its element margins stay zeroed, and `gap` sets the rhythm between blocks.
- No flex layouts, toolbars and inline rows included: they are grids too (`grid-auto-flow: column` for a run of items).
- In fixed regional layouts, place grid children with named `grid-template-areas` and `grid-area: <name>`, never positional line spans like `grid-area: 1 / -1`. Auto-placed collections (`repeat(auto-fill, ...)`, `grid-auto-flow`) are exempt, since dynamic children can't be named. For overlays, give several children the same named area.
- Reach for a semantic element (`nav`, `section`, `ul`, `button`) before a `div`. A `div` is a styling hook of last resort: give it a class, and style by class, never by `id`.
- No bare `div`s. A `div` with no `className` and no `id`, or with no attributes at all, never exists in the codebase: every `div` names what it is for with a class. If it needs no styling and no name, it should not be a `div`: use a semantic element or a fragment.
- Colors, fonts, font sizes, line heights, spacing, radii and the focus ring come from the tokens in the app's `globals.scss`: `--color-*`, `--font-*`, `--font-size-*`, `--line-*`, `--space-*`, `--radius-*`, `--focus-ring`. The names are unprefixed and the values differ per app (raven's text is `--color-bark`, Wren's is `--color-text`), so check the app's own file. Never hardcode a literal where a token exists; if none fits, extend the scale in that app's `globals.scss` instead of inlining a value. raven also has `--tracking-*` for letter spacing and `--ease-*` for motion curves; sparrow has `--tracking-*` too, Wren on the web has `--tracking-*`, `--ease-out`, `--size-*` for the kit's fixed sizes and a `--type-*` `font` value per entry of its type scale.
- Responsive styles are desktop-first: `@media (max-width: ...)`. There is no shared breakpoints partial yet, so reuse the thresholds already in use (`30rem`, `40rem`, `48rem`, `64rem`, and `120rem` and `160rem` for extra-wide screens) rather than inventing one. Every page works at 320px wide.
- Guard every animation, transition and `scroll-behavior: smooth` with `prefers-reduced-motion`: a component adds motion inside `@media (prefers-reduced-motion: no-preference)`. The `@media (prefers-reduced-motion: reduce)` block in each app's `globals.scss`, which cuts every transition and animation to 0.01ms, is a backstop, not the guard.
- `:global()` is an escape hatch, not a tool. Avoid it, and comment the why on the rare occasion it is unavoidable.
- Accessibility: semantic elements, a label on every control, a visible `:focus-visible` using `--focus-ring`.

## Structure

An Nx 24 monorepo over Bun workspaces (`apps/*/*`, `libs/*/*`, `scripts`, `tooling/web`). Projects have no `project.json`: Nx infers targets from each `package.json`'s scripts, whitelisted by its `nx.includedScripts`. A new script that should be a target goes in that list too.

Shared tool config lives at the root, so every project lints and compiles by the same rules:

- `tsconfig.base.json` holds the compiler options; `tooling/tsconfig/nest.json` and `tooling/tsconfig/react.json` add a server's or a web app's, `tooling/tsconfig/node.json` adds Node's types for Node code that is neither (`@raven/mpv`, `@shared/desktop`, the desktop apps' main processes and preload), and `tooling/tsconfig/react-native.json` adds React Native's JSX and the TV fork's types for the React Native projects (`@raven/app`, `@wren/app`, `@wren/tv` and the libraries they share). A project's `tsconfig.json` extends one and adds its `paths`, its `include` and whatever sets it apart (core's empty `types`).
- `tooling/oxlint/base.json` holds the lint rules (casts, `@ts-ignore`, nested ternaries and thrown non-errors included), `nest.json` and `react.json` add a server's or a web app's (`nest.json` also relaxes the test files and `vitest.config.ts`), and `node.json` the Node environment for the rest (`@raven/mpv`, `@raven/desktop`, `@wren/desktop`, `@shared/desktop`). A project's `.oxlintrc.json` extends one and adds its ignores, its file overrides and whatever sets it apart. The root's `.oxlintrc.json` covers the TypeScript no project owns (`knip.ts`, `lint-staged.config.ts`, `tooling/`), which the root project's `lint:ts` target lints. `tooling/ci/jobKeys.ts` is one of them: `e2e-tests.yml`'s selection and `pull-request-checks.yml`'s keys job run it to make the key each job is remembered under once it passes, so a job that already passed on what a commit holds does not do its work again (`scripts/nx-cache/README.md`). `tooling/ci/jobSuites.json` beside it names each of those workflows' jobs and the Nx targets its steps run, so a job added to either workflow is added there. Every Mac build and suite is a job of its own on GitHub's `xcode-27` runner. Every end to end suite is a job of its own that waits for the selection alone, and none ever builds an app: each runs on the pull request's build and fails at once when there is none (`docs/ci-jobs.md`, "The Macs"). Wren's end to end suites run in CI only while the repository variable `WREN_E2E` is `on`; it is off for now, and every one still runs locally. Every app on every platform is built by a CI job of its own: never put two apps' builds in one job, never make a build job need another build job, and never hold a build matrix back with `max-parallel`; `test_build_jobs.py` fails on all of these (`docs/ci-jobs.md`). Every target that builds or packages something is Nx cached. Its device jobs come from `tooling/ci/devices.json`, the one table of the native devices (each one's app, build, flows, simulator or emulator and local `ci:*` script): `python3 scripts/ci_devices.py write` writes their suites there, their `ci:*` root scripts and the device table in `docs/ci-commands.md`, `test_ci_devices.py` fails when one drifts, and `test_native_ci.py` and `test_e2e_ci.py` hold both workflows' device jobs to it.
- gale lints the SCSS, reading each styled project's `gale.json`. That extends `tooling/gale/recommended-scss.json`, a copy of the rules in `stylelint-config-recommended` 18.0.0 and `stylelint-config-recommended-scss` 17.0.1, because gale loads a JavaScript preset only through Node with its own dependencies (`postcss-scss`, `stylelint-scss`), which the repo does not install, and then `tooling/gale/rules.json`, the repo's own SCSS rules, which also refuse `display: flex` and any margin but `0` (a margin no grid gap can replace takes a `stylelint-disable-next-line` directive and a comment saying why). `tooling/web` is a workspace package of its own, `@tooling/web`, with no scripts and so no Nx targets, so that its files resolve the packages they import. It holds the asset declarations, the jest-dom matchers' declaration (`matchers.d.ts`) and the bun test SCSS loader the web apps share, read by path from each app's `tsconfig.json` and `bunfig.toml`; `network.ts` (the fetch that never answers, which raven's web app, Wren's and `@raven/ui` preload); what those two apps import by name, `@tooling/web/act` (the act warnings a test fails on), `@tooling/web/happy-dom` (`registerHappyDom({ url })`), `@tooling/web/intersection` (the fake `IntersectionObserver`, which reports on observe or on demand as `watchIntersections({ reporting })` is told), `@tooling/web/playwright` (`fixtureSuiteConfig({ projectDir, port })`, each browser suite's Playwright config against the server's fixture, `audioTime({ page })`, and `SUITE_DEFAULTS` and `fixtureWebServer({ port, webDir })`, which the Electron apps' Playwright configs start from too), `@tooling/web/viewport` (`sizeWindow({ width, height })`, happy-dom's window size) `@tooling/web/viteRaven` (what their Vite configs share: the Netlify defines and `_headers` file, the /api proxy and the vendor chunks), `@tooling/web/axe` (the WCAG 2.2 A and AA scan every browser `axe` target runs), `@tooling/web/reactNative` (React Native drawn as host elements, for `@raven/native`'s and `@raven/wren-native`'s `axe` targets) and `@tooling/web/lighthouse` (the server their `lighthouse` targets audit); `@tooling/web/suitePorts` (`SUITE_PORTS`, where each browser suite serves its page, one port a suite); `@tooling/web/versionTag`, the latest version tag Wren's builds show; `@tooling/web/electron`, what the Electron apps' Playwright harnesses share (`quitWithin`, `withLaunched`, `removeFolder`, `hasExited`, and `stubBrowser` with `browserOpens`), which `@raven/desktop` and `@wren/desktop` import; plus `oxlint-comments.ts`, the oxlint plugin behind the comment rule above, `check-dead-css.ts`, the `dead-css` check, and `check-coverage.ts`: raven web's and `@raven/ui`'s `test` targets run it after the tests and fail when total line or function coverage drops below the floors their `test:coverage` scripts name.
- A project that draws anything a person uses has an `axe` target. A web page's is axe-core through Playwright, with an `axe:ci` script beside it for CI. React Native's has no DOM to scan, so `@raven/native/testing/accessibility` reads the rendered tree for each control's name, role, state and value, and the root's `native:axe` lists those projects; `test_native_ci.py` fails when one is in neither job. A site served at a web address has a `lighthouse` target too, and a job of its own. One whose pages need no Raven server extends `tooling/lighthouse/base.json` in its `lighthouserc.json`, which holds the floors, and adds its addresses.
- oxfmt has no `extends`, so each project keeps its own `.oxfmtrc.json`; keep their options identical.
- `nx.json` lists `tsconfig.base.json` and `tooling/` but `tooling/ci/` as shared inputs, so a change there reruns every project's tasks; `tooling/ci/` describes the CI jobs and no build reads it.
- `nx.json` also names the inputs more than one project hashes: `expoVariant` (the Expo build's variant and fixture origin), `xcode`, `gradle`, `againstServer` (the server sources an end to end suite runs against) and `builtPage` (the web app's build a desktop app's `axe` target reads). A target lists the name, never the entries again.
- typos is pinned in `scripts/spellcheck.sh` alone, which every `spellcheck` target runs.

| Project              | Path                     | What                                                                                                           |
| -------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `@sparrow/api`       | `apps/sparrow/api`       | Python 3.12 package run through uv: agent, tools, chat, FastAPI, SQLite, the arrs' nightly job                 |
| `@raven/supabase`    | `apps/raven/supabase`    | Supabase Auth configuration, membership approval, migrations, local seed and database tests                    |
| `@raven/server`      | `apps/raven/server`      | NestJS 12 on Fastify, SQLite (better-sqlite3), ffprobe/ffmpeg, vitest                                          |
| `@raven/web`         | `apps/raven/web`         | React 19, Vite 8, TanStack Query, zustand, SCSS modules, bun test + happy-dom                                  |
| `@raven/splash`      | `apps/raven/splash`      | maester.tv: Maester's home, raven's page at `/raven/`, Wren's at `/wren/`; static Vite pages, no React         |
| `@raven/core`        | `libs/raven/core`        | raven's shared core: API types and guards, API client, direct-play check                                       |
| `@raven/ui`          | `libs/raven/ui`          | Shared React primitives and styles, the player's headless contracts, the query layer and web sign-in           |
| `@raven/mpv`         | `libs/raven/mpv`         | N-API addon over our pinned libmpv build: macOS video surface, typed async wrapper                             |
| `@raven/audio`       | `libs/raven/audio`       | Local Expo module for music on phones and tablets: `AVQueuePlayer` on iOS, Media3 on Android                   |
| `@raven/keys`        | `libs/raven/keys`        | Local Expo module for hardware keyboards on iPhones and iPads: the player's keys as `UIKeyCommand`s            |
| `@raven/native`      | `libs/raven/native`      | Sign-in and media access on React Native, shared by the device app and Wren: session, cookies, tickets         |
| `@raven/top-shelf`   | `libs/raven/top-shelf`   | The Apple TV's Top Shelf for raven and Wren: an Expo module, the TV Services extension's Swift, the contract   |
| `@raven/wren`        | `libs/raven/wren`        | Wren's words, palettes and pure models, shared by its phone, TV and web apps: copy, counts, sorts, queue facts |
| `@raven/wren-native` | `libs/raven/wren-native` | What Wren's phone and TV apps share on React Native: session, server, routes, stores, music hooks              |
| `@raven/wren-data`   | `libs/raven/wren-data`   | Wren's data layer for every Wren, no React Native, Expo or DOM: listings, stores, prefs, music hooks           |
| `@raven/desktop`     | `apps/raven/desktop`     | Raven: Electron 45 and Forge, serving `@raven/web`, libmpv through `@raven/mpv`, Playwright e2e                |
| `@raven/app`         | `apps/raven/app`         | raven on phones, tablets, Apple TV and Android TV: Expo 58 on react-native-tvos, expo-router, jest-expo        |
| `@raven/vega`        | `apps/raven/vega`        | Raven on Fire TV's Vega OS: React Native 0.83 for Vega, installed on its own in `device/`, w3cmedia player     |
| `@wren/app`          | `apps/wren/wren-app`     | Wren, raven's music app for iPhone, iPad and Android phones: Expo 58 on react-native-tvos, expo-router         |
| `@wren/tv`           | `apps/wren/wren-tv`      | Wren on Apple TV and Android TV, driven by the remote: Expo 58 on react-native-tvos, expo-router, jest-expo    |
| `@wren/web`          | `apps/wren/wren-web`     | Wren on the web: React 19, Vite 8, TanStack Query, zustand, SCSS modules, bun test + happy-dom                 |
| `@wren/desktop`      | `apps/wren/wren-desktop` | Wren for Mac: `@wren/web` in an Electron 45 window on macOS arm64, served from a loopback host, Forge          |
| `@sparrow/web`       | `apps/sparrow/web`       | sparrow's chat page, and the sandbox for testing its answers: React 19, Vite 8, TanStack Query, zustand        |
| `@shared/http`       | `libs/shared/http`       | The suite's HTTP vocabulary and helpers, for every runtime: headers, statuses, cookies, bearer, ranges         |
| `@shared/server`     | `libs/shared/server`     | Node server scaffolding: web app serving, SQLite migrations, env                                               |
| `@shared/desktop`    | `libs/shared/desktop`    | What the Electron apps share: the loopback web host and its CSP, page guards, window placement, Forge pieces   |
| `scripts`            | `scripts`                | Repo tooling; its Python is linted with sparrow's pinned ruff and config                                       |
| `@tooling/web`       | `tooling/web`            | The web apps' test harness and Vite helpers, and what every Playwright suite shares, read as TypeScript source |

Python projects declare `package.json` scripts that call uv (`uv run pytest -q`, `uv run ruff check .`); Nx runs them in the project's folder. There is no Python Nx plugin and no uv workspace.

`@shared/http` is dependency-free, with no DOM and no Node types, so browsers, Node, Bun and React Native all import it: `HEADERS`, `HTTP_METHODS`, `HTTP_STATUSES`, `CONTENT_TYPES` (the image types `jpeg`, `png`, `webp` and `avif` among them) with `mimeEssence` (a content type's type and subtype alone, in lower case), `CACHE_POLICIES`, `isRecord`, `parseCookies`, `readCookie`, `serializeCookie`, `bearerToken`, `parseRange` (a `Range` header against a size: the whole, one range or unsatisfiable, `RANGE_KINDS`), `SAFE_HEADERS` (no guessed types, no framing), `webPagePolicy` (a web app's Content Security Policy, from its page) with `inlineBlocksOf`, `messageOf` (any thrown value's message) and `sleep`. `sameSecret` stays in `@shared/server`, since it compares with `node:crypto`'s `timingSafeEqual`. A header name, method, status or content type is read from it, never declared again in a project; a project keeps only the names that are its own (`RAVEN_HEADERS.accelBuffering`, Netlify's headers). `@raven/core` re-exports `HTTP_METHODS` and `isRecord` from it. The supabase Edge Functions are the exception, since Deno resolves their imports through each function's own `deno.json` and reads no Bun workspace package.

`@shared/desktop` holds what the Electron apps' main processes and Forge configs share: the loopback web host (`createWebHostHandler`, `listenWebHost`, `contentSecurityPolicy`), each app's own host, page origin, CSP sources and page passed in; the security that keeps a window on its page (`pageGuards({ pageOrigin })`, `secureContents`); window placement (`placeWindow`, `centredIn`, `isSavedBounds`: a saved window clamped onto a display or centred); the test hooks (`hookOf`, `serverOriginFrom`); `ELECTRON_EVENTS`, every Electron event name the apps listen for; `errorText` (an error's message with file-system paths redacted) and the file-system error checks; and the `Timers` seam. The Forge configs' pieces are at `@shared/desktop/build`, a separate entry so no main bundle takes in Forge: `MakerDmg`, `FUSES`, signing (`signingFrom`, `macInfoFor`) and `isPackagedPath`. The tests' `fakeTimers` are at `@shared/desktop/testing`. It imports only `@shared/http`, never a product's lib.

`@shared/server` holds the Node server scaffolding raven's server builds on, and re-exports `@shared/http` for it: `serveWebApp` (the built web app and its SPA fallback, each page with its Content Security Policy), `sendSafeHeaders` (`SAFE_HEADERS` on every answer), `compressResponses` (Brotli or gzip for JSON and text, SVG and HLS playlists included; never video, JPEG or PNG pictures, ranges or server-sent events), `openSqlite` (the `user_version` migration runner), `readListenConfig`, `wholeNumber` and `flag` for the environment. A helper a second server would copy goes there; one only a single product uses stays in that product.

The TypeScript, code style and CSS rules above are shared by every product. Each product folder has its own `CLAUDE.md` with only what is specific to that product. Design specs for every product live in `docs/superpowers/specs/`.

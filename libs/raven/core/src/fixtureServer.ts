/**
 * What `@raven/server`'s `serve:fixture` holds and how it is started, shared by the server that
 * builds it and the Playwright end to end suites that read it, raven's web app's, Wren on the
 * web's and Wren for Mac's. `serve:lighthouse` is the larger library the web's Lighthouse run scores Home against,
 * on a port of its own. The device app's and Wren's Maestro flows name the same titles in YAML,
 * which can import nothing.
 */
export const FIXTURE_SERVER = {
  // The device apps' fixture listens here, the port their builds name.
  appPort: 8490,
  // raven's web suite's listens here, so it never meets a device fixture left running.
  webPort: 8491,
  // Wren on the web's suite listens here, so it runs beside raven's web suite.
  wrenWebPort: 8493,
  // Wren for Mac's suite listens here, so it runs beside the browser suites.
  wrenDesktopPort: 8494,
  // Raven on the desktop's accessibility suite's listens here; its flows bring a server of their own.
  ravenDesktopPort: 8495,
  // The Lighthouse fixture's, which the web's Lighthouse server starts and sends `/api` to.
  lighthousePort: 8492,
  host: '127.0.0.1',
  // What a runner polls until the fixture answers: it listens only once its scans are done.
  readyPath: '/api/health',
  env: {
    // The built web app's folder, which the fixture then serves beside its API.
    webDir: 'RAVEN_FIXTURE_WEB_DIR',
    port: 'RAVEN_FIXTURE_PORT',
  },
  // What turns the fixture's admin lock off, which is on for every browser until it is sent.
  adminPassword: 'Raven-Admin-2026',
  /**
   * The fake TMDB puts every movie under Studio One and Warner Bros. too: a title with a well-known
   * studio is under that one alone. A show's studio is the network it airs on.
   */
  movie: { library: 'Films', title: 'Kestrel Point', studio: 'Warner Bros.' },
  // Whom the fake TMDB credits on every movie: one of its cast, and one of its directors.
  people: { actor: 'Keanu Reeves', director: 'Lana Wachowski' },
  show: {
    library: 'Series',
    title: 'Lantern Bay',
    studio: 'Network One',
    episodes: ['Low Tide', 'High Water'],
    // What the second episode's two sidecars say, each for nearly all of the clip.
    cues: { english: 'The water is rising.', spanish: 'El agua está subiendo.' },
    // The second episode's intro, in seconds, which a chapter of its file names.
    intro: { start: 5, end: 25 },
  },
  album: {
    library: 'Music',
    title: 'Morning Chorus',
    artist: 'The Fixture Birds',
    genre: 'Birdsong',
    tracks: ['First Light', 'Dawn Song', 'Open Sky'],
  },
  /**
   * Coming soon's titles, from the fixture's fake TMDB, and what its fake Radarr and Sonarr hold:
   * `held` is in Radarr already, so it is never requested; `open` and `show` are free to request.
   * Those three are still to come, so they have no scores; `out` came out lately and has all four,
   * each a mark out of 100, from the fixture's fake MDBList and TMDB.
   */
  upcoming: {
    held: { tmdbId: '9101', title: 'Harbour Lights' },
    open: { tmdbId: '9102', title: 'Quiet Meridian' },
    show: { tmdbId: '9103', title: 'The Long Thaw' },
    out: {
      tmdbId: '9104',
      title: 'Copper Season',
      scores: { metacritic: 81, letterboxd: 82, imdb: 78, tmdb: 76 },
    },
  },
  /**
   * The less popular movies after those, "Slow River 1" and on, all still to come and free to
   * request: enough that the shelf's own page reads a second page as a viewer goes down it.
   */
  upcomingMore: { firstId: 9201, count: 24, title: 'Slow River' },
  /**
   * The fixture's stand-in Supabase project, served from the fixture's own origin so a suite can
   * sign in and approve a TV's code (`@raven/server`'s `e2e/fixtureAccounts.ts`). The fixture stays
   * accountless and says so until a suite asks it to offer the account; the `paths` are the
   * suite's own, each a POST, and no app calls them.
   */
  accounts: {
    // The one account it signs in, approved, and the owner only where the offer says so.
    user: {
      id: '30000000-0000-4000-8000-000000000001',
      email: 'friend@maester.test',
      password: 'fixture-password',
    },
    publishableKey: 'sb_publishable_fixture',
    paths: {
      /**
       * Forgets every session and code, then answers `/api/auth/config` as a server with accounts
       * on. With `params.owner` as `ownerOffer` the account is the owner's, who manages the server.
       */
      offer: '/e2e/accounts/offer',
      // Forgets every session and code, and answers `/api/auth/config` as the accountless server again.
      reset: '/e2e/accounts/reset',
      // Starts a sign-in as a TV would, for `params.device` under `params.code`, and answers it.
      pending: '/e2e/accounts/pending',
      // Approves the code in `params.code` as the account, as its phone would.
      approve: '/e2e/accounts/approve',
    },
    params: { code: 'code', device: 'device', owner: 'owner' },
    ownerOffer: 'true',
  },
} as const

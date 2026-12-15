import { afterAll, describe, expect, it, spyOn } from 'bun:test'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type MetadataHealth, isLibraryIconName } from '@raven/core'
import {
  LIBRARY_DIALOG_MODES,
  LibraryDialog,
  type LibraryDialogMode,
} from '@/components/LibraryDialog/LibraryDialog'
import { api } from '@/lib/api'
import { library, metadataHealth } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

// The dialog's mode for editing a library made from the fixture with these changes.
const editing = (overrides: Parameters<typeof library>[0] = {}): LibraryDialogMode => ({
  kind: LIBRARY_DIALOG_MODES.edit,
  library: library(overrides),
})

const created: unknown[] = []
// Whether the server has a PIN, as the next dialog will find.
const lockAvailable = { now: true }
const updated: unknown[] = []

// What the next dialog finds of metadata: TMDB off and the AI key set, unless a test says otherwise.
const NO_TMDB = metadataHealth({ tmdb: 'off', ai: 'ok', aiRemaining: 200 })
const served: { health: MetadataHealth } = { health: NO_TMDB }

describe('LibraryDialog', () => {
  const spies = [
    spyOn(api, 'browse').mockImplementation(async (path) =>
      path
        ? { path, parent: '/media', directories: [] }
        : {
            path: '/media',
            parent: null,
            directories: [{ name: 'Movies', path: '/media/Movies' }],
          },
    ),
    spyOn(api, 'createLibrary').mockImplementation(async (input) => {
      created.push(input)
      return library({ id: 1 })
    }),
    spyOn(api, 'updateLibrary').mockImplementation(async ({ id, input }) => {
      updated.push(input)
      return library({ id })
    }),
    spyOn(api, 'getLock').mockImplementation(async () => ({
      available: lockAvailable.now,
      unlocked: false,
    })),
    spyOn(api, 'getMetadataHealth').mockImplementation(async () => served.health),
  ]

  afterAll(() => spies.forEach((spy) => spy.mockRestore()))

  it('offers Ratings shown for a Movies library, and not for Other', async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'movies' } })}
          onClose={() => undefined}
        />
      ),
    })
    const select = screen.getByRole('combobox', { name: 'Ratings shown' })
    expect(select).toHaveValue('tmdb')
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['TMDB', 'IMDb', 'Letterboxd', 'Metacritic'])
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }))
    expect(screen.queryByRole('combobox', { name: 'Ratings shown' })).toBeNull()
  })

  it('names the keys the other ratings need, and what only MDBList gives', () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'shows' } })}
          onClose={() => undefined}
        />
      ),
    })
    const hint = screen.getByText(/IMDb, Letterboxd and Metacritic need/)
    expect(hint.textContent).toContain(
      'IMDb, Letterboxd and Metacritic need MDBLIST_API_KEY or OMDB_API_KEY; Letterboxd, and a show’s Metacritic, come only from MDBList.',
    )
    expect(Array.from(hint.querySelectorAll('code')).map((code) => code.textContent)).toEqual([
      'MDBLIST_API_KEY',
      'OMDB_API_KEY',
    ])
  })

  it('says how to turn on posters and details while TMDB is off', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    const type = screen.getByRole('group', { name: 'Type' })
    expect(await screen.findByText('TMDB_API_TOKEN')).toBeInTheDocument()
    expect(type).toHaveAccessibleDescription(
      "Set TMDB_API_TOKEN in raven's .env for posters and details. Music and audiobooks take audio files instead of videos.",
    )
  })

  it("says how to turn the AI lookup on while its key is unset, after TMDB's hint", async () => {
    served.health = { ...NO_TMDB, ai: 'off', aiRemaining: 0 }
    try {
      renderWithProviders({
        ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
      })
      const type = screen.getByRole('group', { name: 'Type' })
      expect(await screen.findByText('ANTHROPIC_API_KEY')).toBeInTheDocument()
      expect(type).toHaveAccessibleDescription(
        "Set TMDB_API_TOKEN in raven's .env for posters and details. Music and audiobooks take audio files instead of videos. Set ANTHROPIC_API_KEY in raven's .env to look up titles the matcher misses.",
      )
    } finally {
      served.health = NO_TMDB
    }
  })

  it('names only the AI key once TMDB is set', async () => {
    served.health = { ...NO_TMDB, tmdb: 'ok', ai: 'off', aiRemaining: 0 }
    try {
      renderWithProviders({
        ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
      })
      const type = screen.getByRole('group', { name: 'Type' })
      expect(await screen.findByText('ANTHROPIC_API_KEY')).toBeInTheDocument()
      expect(type).toHaveAccessibleDescription(
        "Movies, TV shows, anime, family, documentaries and sporting events get posters and details from TMDB. Music and audiobooks take audio files instead of videos. Set ANTHROPIC_API_KEY in raven's .env to look up titles the matcher misses.",
      )
    } finally {
      served.health = NO_TMDB
    }
  })

  it('shows every problem before sending anything', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Give the library a name.')
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one folder.')
    expect(created).toEqual([])
  })

  it('adds a folder picked in the browser and creates the library', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    await userEvent.type(screen.getByLabelText('Name'), 'Movies')
    await userEvent.click(await screen.findByRole('button', { name: 'Movies' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Use this folder' }))
    expect(screen.getByRole('button', { name: 'Remove /media/Movies' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created).toEqual([
      {
        name: 'Movies',
        paths: ['/media/Movies'],
        settings: {
          saveProgress: true,
          inHero: true,
          sort: 'year-new',
          view: 'grid',
          groupBy: 'resolution',
          watchedPercent: 95,
          kind: 'other',
          ratingsSource: 'metacritic',
          autoRefresh: true,
          locked: false,
          folderLayout: 'auto',
          icon: null,
        },
      },
    ])
  })

  it('sends the settings as they are ticked', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    await userEvent.type(screen.getByLabelText('Name'), 'Clips')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/Clips')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Save where each video stopped' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Refresh automatically' }))
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Lock with the PIN' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toEqual({
      name: 'Clips',
      paths: ['/media/Clips'],
      settings: {
        saveProgress: false,
        inHero: true,
        sort: 'year-new',
        view: 'grid',
        groupBy: 'resolution',
        watchedPercent: 95,
        kind: 'other',
        ratingsSource: 'metacritic',
        autoRefresh: false,
        locked: true,
        folderLayout: 'auto',
        icon: null,
      },
    })
  })

  it('makes a library of the type chosen', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    expect(screen.getByRole('radio', { name: 'Other' })).toBeChecked()
    await userEvent.type(screen.getByLabelText('Name'), 'Shows')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/Shows')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(screen.getByRole('radio', { name: 'TV shows' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toMatchObject({
      settings: { kind: 'shows', view: 'grid', groupBy: 'resolution' },
    })
  })

  it('starts a Movies library in a grid, grouping by resolution when grouped', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    await userEvent.type(screen.getByLabelText('Name'), 'Films')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/Films')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Movies' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toMatchObject({
      settings: { kind: 'movies', view: 'grid', groupBy: 'resolution' },
    })
  })

  it('swaps a grouping the new type cannot show when an edited library changes type', async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({
            settings: { ...library().settings, kind: 'movies', view: 'grouped', groupBy: 'match' },
          })}
          onClose={() => undefined}
        />
      ),
    })
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(updated.at(-1)).toMatchObject({
      settings: { kind: 'other', view: 'grouped', groupBy: 'resolution' },
    })
  })

  it('offers every type, each matched like its counterpart', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    expect(
      within(screen.getByRole('group', { name: 'Type' }))
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual([
      'movies',
      'shows',
      'animeMovies',
      'animeShows',
      'familyMovies',
      'familyShows',
      'documentaries',
      'sports',
      'youtube',
      'other',
      'music',
      'audiobooks',
    ])
    await userEvent.type(screen.getByLabelText('Name'), 'Anime')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/Anime')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Anime movies' }))
    expect(screen.getByRole('combobox', { name: 'Ratings shown' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Sporting events' }))
    expect(screen.getByRole('combobox', { name: 'Ratings shown' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'YouTube videos' }))
    expect(screen.queryByRole('combobox', { name: 'Ratings shown' })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Anime shows' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toMatchObject({
      settings: { kind: 'animeShows', view: 'grid', groupBy: 'resolution' },
    })
  })

  it('locks a library of any type, and keeps the lock through a change of type', async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'movies' } })}
          onClose={() => undefined}
        />
      ),
    })
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Lock with the PIN' }))
    await userEvent.click(screen.getByRole('radio', { name: 'YouTube videos' }))
    expect(screen.getByRole('checkbox', { name: 'Lock with the PIN' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Anime shows' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(updated.at(-1)).toMatchObject({ settings: { kind: 'animeShows', locked: true } })
  })

  it("shows the library's own type when editing it", () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'movies' } })}
          onClose={() => undefined}
        />
      ),
    })
    expect(screen.getByRole('radio', { name: 'Movies' })).toBeChecked()
  })

  it("offers every icon, the type's own checked until another is picked", async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    const icons = within(screen.getByRole('group', { name: 'Icon' })).getAllByRole('radio')
    expect(icons.map((radio) => radio.getAttribute('value'))).toEqual([...isLibraryIconName.values])
    expect(icons).toHaveLength(24)
    expect(screen.getByRole('radio', { name: 'Home videos icon' })).toBeChecked()
    await userEvent.type(screen.getByLabelText('Name'), 'UFC')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/UFC')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Sporting events' }))
    expect(screen.getByRole('radio', { name: 'Sporting events icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'UFC icon' }))
    expect(screen.getByRole('radio', { name: 'UFC icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Movies' }))
    expect(screen.getByRole('radio', { name: 'UFC icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toMatchObject({ settings: { kind: 'movies', icon: 'octagon' } })
  })

  it("keeps the icon picked, the type's own included, through a change of type", async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({
            settings: { ...library().settings, kind: 'sports', icon: 'octagon' },
          })}
          onClose={() => undefined}
        />
      ),
    })
    expect(screen.getByRole('radio', { name: 'UFC icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Sporting events icon' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Movies' }))
    expect(screen.getByRole('radio', { name: 'Sporting events icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(updated.at(-1)).toMatchObject({ settings: { kind: 'movies', icon: 'trophy' } })
  })

  it("wears the type's icon, changing with the type, until one is picked", async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'sports' } })}
          onClose={() => undefined}
        />
      ),
    })
    expect(screen.getByRole('radio', { name: 'Sporting events icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Movies' }))
    expect(screen.getByRole('radio', { name: 'Movies icon' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(updated.at(-1)).toMatchObject({ settings: { kind: 'movies', icon: null } })
  })

  it('sets how far into a video counts as watched', async () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    await userEvent.type(screen.getByLabelText('Name'), 'Clips')
    await userEvent.type(screen.getByLabelText('Folder path'), '/media/Clips')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    const watched = screen.getByRole('spinbutton', { name: 'Watched at' })
    expect(watched).toHaveValue(95)
    expect(
      screen.getByText(
        /its resume spot clears there too\. Set low, a video gives up its spot early/,
      ),
    ).toBeInTheDocument()
    await userEvent.clear(watched)
    await userEvent.type(watched, '75')
    await userEvent.click(screen.getByRole('button', { name: 'Add library' }))
    expect(created.at(-1)).toMatchObject({ settings: { watchedPercent: 75 } })
  })

  it('will not count less than 1% or more than 100% as watched', async () => {
    renderWithProviders({ ui: <LibraryDialog mode={editing()} onClose={() => undefined} /> })
    const watched = screen.getByRole('spinbutton', { name: 'Watched at' })
    await userEvent.clear(watched)
    await userEvent.type(watched, '150')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Watched at must be a whole percentage from 1 to 100.',
    )
  })

  it("shows the library's own settings when editing it", () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({
            settings: { ...library().settings, saveProgress: false, autoRefresh: false },
          })}
          onClose={() => undefined}
        />
      ),
    })
    expect(
      screen.getByRole('checkbox', { name: 'Save where each video stopped' }),
    ).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Refresh automatically' })).not.toBeChecked()
  })

  it("shows the library's own watched percentage when editing it", () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, watchedPercent: 60 } })}
          onClose={() => undefined}
        />
      ),
    })
    expect(screen.getByRole('spinbutton', { name: 'Watched at' })).toHaveValue(60)
  })

  it('cannot lock a library until the server has a PIN', async () => {
    lockAvailable.now = false
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    expect(await screen.findByText(/to lock a library/, { selector: 'p' })).toHaveTextContent(
      "Set LIBRARY_PIN in raven's .env to lock a library.",
    )
    expect(screen.getByRole('checkbox', { name: 'Lock with the PIN' })).toBeDisabled()
    lockAvailable.now = true
  })

  it('reads letter and group folders unless told not to', async () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({ settings: { ...library().settings, kind: 'animeShows' } })}
          onClose={() => undefined}
        />
      ),
    })
    const box = screen.getByRole('checkbox', { name: 'Read letter and group folders' })
    expect(box).toBeChecked()
    await userEvent.click(box)
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(updated.at(-1)).toMatchObject({ settings: { folderLayout: 'flat' } })
  })

  it('says what each path was read as', () => {
    renderWithProviders({
      ui: (
        <LibraryDialog
          mode={editing({
            paths: ['/media/Anime', '/media/Classics'],
            layouts: [
              { path: '/media/Anime', layout: 'lettered', groups: 23 },
              { path: '/media/Classics', layout: 'flat', groups: 0 },
            ],
            settings: { ...library().settings, kind: 'animeShows' },
          })}
          onClose={() => undefined}
        />
      ),
    })
    expect(screen.getByText('/media/Anime: letter folders (23)')).toBeTruthy()
    expect(screen.getByText('/media/Classics: one folder per title')).toBeTruthy()
  })

  it('offers no folder layout for a library that is never matched', () => {
    renderWithProviders({
      ui: <LibraryDialog mode={{ kind: LIBRARY_DIALOG_MODES.add }} onClose={() => undefined} />,
    })
    expect(screen.queryByRole('checkbox', { name: 'Read letter and group folders' })).toBeNull()
  })
})

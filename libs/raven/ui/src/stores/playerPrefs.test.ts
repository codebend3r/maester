import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  DEFAULT_CAPTION_STYLE,
  EQ_PRESETS,
  EQ_PRESET_NAMES,
  FLAT_EQUALIZER,
  LEVELLING_MODES,
} from '@raven/core'
import { afterAll, describe, expect, test } from 'bun:test'
import type { StateStorage } from 'zustand/middleware'
import { configureStorage } from '@/stores/configureStorage'
import {
  AUDIOBOOK_SPEEDS,
  CONTROLS_LINGER_SECONDS,
  MUSIC_QUALITIES,
  PLAYER_PREFS_KEY,
  usePlayerPrefs,
} from '@/stores/playerPrefs'

const mapStorage = (entries: Map<string, string>): StateStorage => ({
  getItem: (name) => entries.get(name) ?? null,
  setItem: (name, value) => {
    entries.set(name, value)
  },
  removeItem: (name) => {
    entries.delete(name)
  },
})

type LingerFromProps = { seconds: number; version: number }

describe('configureStorage', () => {
  // The store is shared by every test file in the run; leave it on localStorage.
  afterAll(() => configureStorage({ storage: window.localStorage }))

  test('hydrates the prefs from the storage it is given', async () => {
    const version = usePlayerPrefs.persist.getOptions().version ?? 0
    const entries = new Map([
      [PLAYER_PREFS_KEY, JSON.stringify({ state: { volume: 0.4 }, version })],
    ])

    await configureStorage({ storage: mapStorage(entries) })

    expect(usePlayerPrefs.getState().volume).toBe(0.4)
  })

  test('keeps the stored sound prefs this build knows, and drops the rest', async () => {
    const version = usePlayerPrefs.persist.getOptions().version ?? 0
    const stored = (state: Record<string, unknown>) =>
      new Map([[PLAYER_PREFS_KEY, JSON.stringify({ state, version })]])
    const vocal = { preset: EQ_PRESET_NAMES.vocal, gains: EQ_PRESETS.vocal }

    await configureStorage({
      storage: mapStorage(
        stored({
          musicQuality: 320,
          levelling: LEVELLING_MODES.track,
          crossfade: 6,
          equalizer: vocal,
        }),
      ),
    })
    expect(usePlayerPrefs.getState()).toMatchObject({
      musicQuality: MUSIC_QUALITIES.high,
      levelling: LEVELLING_MODES.track,
      crossfade: 6,
      equalizer: vocal,
    })

    usePlayerPrefs.setState({
      musicQuality: MUSIC_QUALITIES.original,
      levelling: LEVELLING_MODES.album,
      crossfade: 0,
      equalizer: FLAT_EQUALIZER,
    })
    await configureStorage({
      storage: mapStorage(
        stored({ musicQuality: 192, levelling: 'loud', crossfade: 5, equalizer: { gains: [1] } }),
      ),
    })
    expect(usePlayerPrefs.getState()).toMatchObject({
      musicQuality: MUSIC_QUALITIES.original,
      levelling: LEVELLING_MODES.album,
      crossfade: 0,
      equalizer: FLAT_EQUALIZER,
    })
  })

  test('keeps the stored subtitle look when it is one this build knows, and drops any other', async () => {
    const version = usePlayerPrefs.persist.getOptions().version ?? 0
    const stored = (captionStyle: unknown) =>
      new Map([[PLAYER_PREFS_KEY, JSON.stringify({ state: { captionStyle }, version })]])
    const largeCyan = { size: CAPTION_SIZES.large, colour: CAPTION_COLOURS.cyan }

    await configureStorage({ storage: mapStorage(stored(largeCyan)) })
    expect(usePlayerPrefs.getState().captionStyle).toEqual(largeCyan)

    usePlayerPrefs.getState().setCaptionStyle(DEFAULT_CAPTION_STYLE)
    await configureStorage({
      storage: mapStorage(stored({ size: 'huge', colour: CAPTION_COLOURS.cyan })),
    })
    expect(usePlayerPrefs.getState().captionStyle).toEqual(DEFAULT_CAPTION_STYLE)
  })

  test("moves the controls' former five second default to the new one, and keeps a linger picked by hand", async () => {
    const lingerFrom = async ({ seconds, version }: LingerFromProps) => {
      const state = { controlsLingerSeconds: seconds, volume: 0.4 }
      const entries = new Map([[PLAYER_PREFS_KEY, JSON.stringify({ state, version })]])
      await configureStorage({ storage: mapStorage(entries) })
      expect(usePlayerPrefs.getState().volume).toBe(0.4)
      return usePlayerPrefs.getState().controlsLingerSeconds
    }

    expect(CONTROLS_LINGER_SECONDS.initial).toBe(3)
    expect(await lingerFrom({ seconds: 5, version: 0 })).toBe(3)
    expect(await lingerFrom({ seconds: 8, version: 0 })).toBe(8)
    // Picked since the default changed, five is the viewer's own.
    expect(await lingerFrom({ seconds: 5, version: 1 })).toBe(5)
  })

  test('writes later changes into that storage', async () => {
    const entries = new Map<string, string>()
    await configureStorage({ storage: mapStorage(entries) })

    usePlayerPrefs.getState().setVolume({ volume: 0.7, muted: false })

    expect(entries.get(PLAYER_PREFS_KEY)).toContain('"volume":0.7')
  })
})

describe('the audiobook speed', () => {
  afterAll(() => usePlayerPrefs.getState().setAudiobookSpeed(1))

  test('takes an offered speed as it is, and the nearest offered one for any other', () => {
    usePlayerPrefs.getState().setAudiobookSpeed(1.5)
    expect(usePlayerPrefs.getState().audiobookSpeed).toBe(1.5)
    usePlayerPrefs.getState().setAudiobookSpeed(3)
    expect(usePlayerPrefs.getState().audiobookSpeed).toBe(2)
    usePlayerPrefs.getState().setAudiobookSpeed(0.1)
    expect(usePlayerPrefs.getState().audiobookSpeed).toBe(0.75)
    usePlayerPrefs.getState().setAudiobookSpeed(1.3)
    expect(usePlayerPrefs.getState().audiobookSpeed).toBe(1.25)
  })

  test('offers 0.75 to 2 in quarters', () => {
    expect(AUDIOBOOK_SPEEDS).toEqual([0.75, 1, 1.25, 1.5, 1.75, 2])
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_VIDEO_QUALITY,
  VIDEO_QUALITIES,
} from '@raven/core'
import { useToasts } from '@raven/ui'
import { VIDEO_QUALITY_NAMES, usePlayerPrefs } from '@raven/ui/headless'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WELCOME_COPY } from '@/components/WelcomeDialog/copy'
import { Welcome } from '@/components/WelcomeDialog/WelcomeDialog'
import { COMMON_COPY } from '@/lib/copy'
import { STORE_KEYS } from '@/stores/storage'
import { WELCOME_EDITION, useWelcome } from '@/stores/welcome'

type DrivenProps = { isDriven: boolean }

// Says whether a script drives the browser, as happy-dom says it does; the welcome is not shown to one.
const driven = ({ isDriven }: DrivenProps) =>
  Object.defineProperty(navigator, 'webdriver', { value: isDriven, configurable: true })

type RowProps = { label: string }

// A row's button, whose name is its label and then what is set now.
const rowOf = ({ label }: RowProps) => screen.getByRole('button', { name: new RegExp(`^${label}`) })

const openRow = ({ label }: RowProps) => userEvent.click(rowOf({ label }))

const toastMessages = () => useToasts.getState().toasts.map(({ message }) => message)

describe('Welcome', () => {
  beforeEach(() => {
    driven({ isDriven: false })
    useWelcome.setState({ seenEdition: 0 })
    useToasts.setState({ toasts: [] })
    usePlayerPrefs.setState({
      audioLanguage: null,
      videoQuality: DEFAULT_VIDEO_QUALITY,
      subtitles: { on: false, language: null },
      captionStyle: DEFAULT_CAPTION_STYLE,
    })
  })
  afterEach(() => {
    cleanup()
    driven({ isDriven: true })
  })

  it('is not shown in a browser a script drives', () => {
    driven({ isDriven: true })
    render(<Welcome />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says what is set now in four closed rows', () => {
    render(<Welcome />)
    expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toHaveAccessibleDescription(
      WELCOME_COPY.picked,
    )
    const rows = screen.getAllByRole('listitem').map((item) => within(item).getByRole('button'))
    expect(rows.map((row) => row.textContent)).toEqual([
      'AudioEach video\u2019s own language',
      'QualityHighest available',
      'SubtitlesOff',
      'Subtitle lookAaMedium \u00b7 White',
    ])
    rows.map((row) => expect(row).toHaveAttribute('aria-expanded', 'false'))
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('opens one row at a time, and closes it on a second press', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.audio })
    expect(rowOf({ label: WELCOME_COPY.audio })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: WELCOME_COPY.audioLanguage })).toBeTruthy()

    await openRow({ label: WELCOME_COPY.quality })
    expect(rowOf({ label: WELCOME_COPY.audio })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: WELCOME_COPY.audioLanguage })).toBeNull()
    expect(screen.getByRole('group', { name: WELCOME_COPY.videoQuality })).toBeTruthy()

    await openRow({ label: WELCOME_COPY.quality })
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('asks once: saving keeps the audio language, counts as seen and says where to change it', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.audio })
    await userEvent.click(screen.getByRole('radio', { name: 'Japanese' }))
    expect(rowOf({ label: WELCOME_COPY.audio })).toHaveTextContent('Japanese')
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(useWelcome.getState().seenEdition).toBe(WELCOME_EDITION)
    expect(usePlayerPrefs.getState()).toMatchObject({
      audioLanguage: 'ja',
      subtitles: { on: false, language: null },
    })
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    expect(toastMessages()).toEqual([WELCOME_COPY.saved])
  })

  it('offers the other languages in a picker, which leaves every audio row unpicked', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.audio })
    const picker = screen.getByRole('combobox', { name: WELCOME_COPY.audioOtherLabel })
    expect(within(picker).queryByRole('option', { name: 'English' })).toBeNull()
    fireEvent.change(picker, { target: { value: 'ko' } })

    expect(picker).toHaveProperty('value', 'ko')
    expect(rowOf({ label: WELCOME_COPY.audio })).toHaveTextContent('Korean')
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))
    expect(usePlayerPrefs.getState().audioLanguage).toBe('ko')
  })

  it('offers every video quality, the highest at first, and saves the one picked', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.quality })
    expect(
      screen.getByRole('group', { name: WELCOME_COPY.videoQuality }),
    ).toHaveAccessibleDescription(WELCOME_COPY.qualityHint)
    expect(screen.getAllByRole('radio').map((radio) => radio.parentElement?.textContent)).toEqual([
      'Best',
      '4K',
      '2K',
      '1080p',
      '720p',
      '480p',
    ])
    expect(
      screen.getByRole('radio', { name: VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.highest] }),
    ).toBeChecked()
    await userEvent.click(
      screen.getByRole('radio', { name: VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p1080] }),
    )
    expect(rowOf({ label: WELCOME_COPY.quality })).toHaveTextContent('1080p')
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(usePlayerPrefs.getState().videoQuality).toBe(VIDEO_QUALITIES.p1080)
  })

  it('asks for the subtitle language only once subtitles are on', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.subtitles })
    expect(screen.queryByRole('combobox')).toBeNull()

    await userEvent.click(screen.getByRole('radio', { name: WELCOME_COPY.subtitlesOn }))
    expect(rowOf({ label: WELCOME_COPY.subtitles })).toHaveTextContent('On \u00b7 Any language')
    fireEvent.change(screen.getByRole('combobox', { name: WELCOME_COPY.subtitleLanguage }), {
      target: { value: 'en' },
    })
    expect(rowOf({ label: WELCOME_COPY.subtitles })).toHaveTextContent('On \u00b7 English')
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(usePlayerPrefs.getState().subtitles).toEqual({ on: true, language: 'en' })
  })

  it('previews subtitles in the size and colour picked', async () => {
    render(<Welcome />)
    await openRow({ label: WELCOME_COPY.look })
    const preview = screen.getByRole('figure', { name: WELCOME_COPY.preview })
    expect(preview.textContent).toBe(WELCOME_COPY.previewLine)
    await userEvent.click(screen.getByRole('radio', { name: 'Largest' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Yellow' }))
    expect(preview.style.getPropertyValue('--caption-scale')).toBe('1.6')
    expect(preview.style.getPropertyValue('--caption-colour')).toBe('#ffe14d')
    expect(rowOf({ label: WELCOME_COPY.look })).toHaveTextContent('Largest \u00b7 Yellow')
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(usePlayerPrefs.getState().captionStyle).toEqual({
      size: CAPTION_SIZES.largest,
      colour: CAPTION_COLOURS.yellow,
    })
  })

  const WAYS_OUT = [
    { way: 'Not now', leave: () => userEvent.click(screen.getByText(WELCOME_COPY.later)) },
    {
      way: 'the X',
      leave: () => userEvent.click(screen.getByRole('button', { name: COMMON_COPY.close })),
    },
    { way: 'Escape', leave: () => userEvent.keyboard('{Escape}') },
  ] as const

  it.each(WAYS_OUT)('keeps what was there on $way, and says so', async ({ leave }) => {
    const { unmount } = render(<Welcome />)
    await openRow({ label: WELCOME_COPY.audio })
    await userEvent.click(screen.getByRole('radio', { name: 'French' }))
    await leave()
    expect(useWelcome.getState().seenEdition).toBe(WELCOME_EDITION)
    expect(usePlayerPrefs.getState()).toMatchObject({
      audioLanguage: null,
      videoQuality: DEFAULT_VIDEO_QUALITY,
    })
    expect(toastMessages()).toEqual([WELCOME_COPY.kept])
    unmount()

    render(<Welcome />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('counts as seen the moment it opens, so leaving with it still up never shows it again', async () => {
    const { unmount } = render(<Welcome />)
    expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toBeTruthy()
    expect(useWelcome.getState().seenEdition).toBe(WELCOME_EDITION)
    unmount()

    render(<Welcome />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('writes seen to localStorage while still open, where a reload or a new release reads it', () => {
    window.localStorage.removeItem(STORE_KEYS.welcome)
    render(<Welcome />)
    expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toBeTruthy()
    expect(window.localStorage.getItem(STORE_KEYS.welcome)).toContain(
      `"seenEdition":${WELCOME_EDITION}`,
    )
  })

  const EARLIER_WELCOMES = [
    { earlier: 'the welcome before editions', state: { hasSeenWelcome: true } },
    { earlier: 'the edition before this one', state: { seenEdition: WELCOME_EDITION - 1 } },
  ] as const

  it.each(EARLIER_WELCOMES)(
    'asks once more on a device that saw $earlier, with its answers filled in',
    async ({ state }) => {
      window.localStorage.setItem(STORE_KEYS.welcome, JSON.stringify({ state, version: 0 }))
      await useWelcome.persist.rehydrate()
      usePlayerPrefs.setState({ audioLanguage: 'ja' })

      const { unmount } = render(<Welcome />)
      expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toHaveAccessibleDescription(
        WELCOME_COPY.chosen,
      )
      expect(rowOf({ label: WELCOME_COPY.audio })).toHaveTextContent('Japanese')
      unmount()

      await useWelcome.persist.rehydrate()
      render(<Welcome />)
      expect(screen.queryByRole('dialog')).toBeNull()
    },
  )

  it('is not shown again to a device that saw this edition', async () => {
    window.localStorage.setItem(
      STORE_KEYS.welcome,
      JSON.stringify({ state: { seenEdition: WELCOME_EDITION }, version: 0 }),
    )
    await useWelcome.persist.rehydrate()
    render(<Welcome />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

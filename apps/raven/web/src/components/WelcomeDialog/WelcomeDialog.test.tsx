import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_VIDEO_QUALITY,
  VIDEO_QUALITIES,
} from '@raven/core'
import { VIDEO_QUALITY_NAMES, usePlayerPrefs } from '@raven/ui/headless'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WELCOME_COPY } from '@/components/WelcomeDialog/copy'
import { Welcome } from '@/components/WelcomeDialog/WelcomeDialog'
import { STORE_KEYS } from '@/stores/storage'
import { WELCOME_EDITION, useWelcome } from '@/stores/welcome'

type DrivenProps = { isDriven: boolean }

// Says whether a script drives the browser, as happy-dom says it does; the welcome is not shown to one.
const driven = ({ isDriven }: DrivenProps) =>
  Object.defineProperty(navigator, 'webdriver', { value: isDriven, configurable: true })

describe('Welcome', () => {
  beforeEach(() => {
    driven({ isDriven: false })
    useWelcome.setState({ seenEdition: 0 })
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

  it('asks once: saving keeps the audio language and counts as seen', async () => {
    render(<Welcome />)
    expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: WELCOME_COPY.audio }), {
      target: { value: 'ja' },
    })
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(useWelcome.getState().seenEdition).toBe(WELCOME_EDITION)
    expect(usePlayerPrefs.getState()).toMatchObject({
      audioLanguage: 'ja',
      subtitles: { on: false, language: null },
    })
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
  })

  it('offers every video quality, the highest at first, and saves the one picked', async () => {
    render(<Welcome />)
    const group = screen.getByRole('group', { name: WELCOME_COPY.quality })
    expect(group).toHaveAccessibleDescription(WELCOME_COPY.qualityHint)
    expect(screen.getAllByRole('radio').map((radio) => radio.parentElement?.textContent)).toEqual(
      expect.arrayContaining(['Highest available', '4K', '2K', '1080p', '720p', '480p']),
    )
    expect(
      screen.getByRole('radio', { name: VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.highest] }),
    ).toBeChecked()
    await userEvent.click(
      screen.getByRole('radio', { name: VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p1080] }),
    )
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(usePlayerPrefs.getState().videoQuality).toBe(VIDEO_QUALITIES.p1080)
  })

  it('previews subtitles only once they are on, in the size and colour picked', async () => {
    render(<Welcome />)
    expect(screen.queryByRole('figure', { name: WELCOME_COPY.preview })).toBeNull()

    await userEvent.click(screen.getByRole('radio', { name: /^On/ }))
    const preview = screen.getByRole('figure', { name: WELCOME_COPY.preview })
    expect(preview.textContent).toBe(WELCOME_COPY.previewLine)
    await userEvent.click(screen.getByRole('radio', { name: 'Largest' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Yellow' }))
    expect(preview.style.getPropertyValue('--caption-scale')).toBe('1.6')
    expect(preview.style.getPropertyValue('--caption-colour')).toBe('#ffe14d')
    fireEvent.change(screen.getByRole('combobox', { name: WELCOME_COPY.subtitleLanguage }), {
      target: { value: 'en' },
    })
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.save }))

    expect(usePlayerPrefs.getState()).toMatchObject({
      subtitles: { on: true, language: 'en' },
      captionStyle: { size: CAPTION_SIZES.largest, colour: CAPTION_COLOURS.yellow },
    })
  })

  it('keeps what was there on Not now, and is not shown to a viewer who has seen it', async () => {
    const { unmount } = render(<Welcome />)
    fireEvent.change(screen.getByRole('combobox', { name: WELCOME_COPY.audio }), {
      target: { value: 'fr' },
    })
    await userEvent.click(screen.getByRole('button', { name: WELCOME_COPY.later }))
    expect(useWelcome.getState().seenEdition).toBe(WELCOME_EDITION)
    expect(usePlayerPrefs.getState()).toMatchObject({
      audioLanguage: null,
      videoQuality: DEFAULT_VIDEO_QUALITY,
    })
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

  it('asks once more on a device that saw an earlier welcome, with its answers filled in', async () => {
    window.localStorage.setItem(
      STORE_KEYS.welcome,
      JSON.stringify({ state: { hasSeenWelcome: true }, version: 0 }),
    )
    await useWelcome.persist.rehydrate()
    usePlayerPrefs.setState({ audioLanguage: 'ja' })

    const { unmount } = render(<Welcome />)
    expect(screen.getByRole('dialog', { name: WELCOME_COPY.title })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: WELCOME_COPY.audio })).toHaveProperty('value', 'ja')
    unmount()

    await useWelcome.persist.rehydrate()
    render(<Welcome />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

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

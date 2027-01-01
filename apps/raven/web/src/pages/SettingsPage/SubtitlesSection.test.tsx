import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  type CaptionStyle,
  DEFAULT_CAPTION_STYLE,
} from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { SubtitlesSection } from '@/pages/SettingsPage/SubtitlesSection'
import { renderWithProviders } from '@/test/render'

const LARGE_YELLOW: CaptionStyle = { size: CAPTION_SIZES.large, colour: CAPTION_COLOURS.yellow }

describe('SubtitlesSection', () => {
  beforeEach(() => usePlayerPrefs.setState({ captionStyle: LARGE_YELLOW }))

  afterEach(() => {
    cleanup()
    usePlayerPrefs.setState({ captionStyle: DEFAULT_CAPTION_STYLE })
  })

  const sizes = () => within(screen.getByRole('group', { name: 'Size' }))
  const colours = () => within(screen.getByRole('group', { name: 'Colour' }))

  it("offers the four sizes and the four colours, this device's checked, under a preview", () => {
    renderWithProviders({ ui: <SubtitlesSection /> })
    const group = screen.getByRole('region', { name: 'Subtitle style' })
    expect(group).toHaveTextContent('Used for every video on this device.')
    expect(group).toHaveTextContent('This is how your subtitles look.')
    expect(sizes().getByRole('radio', { name: 'Large' })).toBeChecked()
    expect(colours().getByRole('radio', { name: 'Yellow' })).toBeChecked()
    expect(sizes().getAllByRole('radio')).toHaveLength(4)
    expect(colours().getAllByRole('radio')).toHaveLength(4)
  })

  it('keeps a pick on this device with the rest of its look', async () => {
    renderWithProviders({ ui: <SubtitlesSection /> })
    await userEvent.click(colours().getByRole('radio', { name: 'Cyan' }))
    const cyan = { ...LARGE_YELLOW, colour: CAPTION_COLOURS.cyan }
    expect(usePlayerPrefs.getState().captionStyle).toEqual(cyan)
    expect(colours().getByRole('radio', { name: 'Cyan' })).toBeChecked()
    await userEvent.click(sizes().getByRole('radio', { name: 'Small' }))
    expect(usePlayerPrefs.getState().captionStyle).toEqual({ ...cyan, size: CAPTION_SIZES.small })
  })
})

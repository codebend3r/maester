import { describe, expect, it } from 'bun:test'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VIDEO_QUALITIES } from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { PlaybackSection } from '@/pages/SettingsPage/PlaybackSection'
import { asDesktop } from '@/test/desktop'
import { renderWithProviders } from '@/test/render'
import { choiceButton, pickChoice } from '@/test/settingRows'

const prefs = () => usePlayerPrefs.getState()

const renderPlayback = () => renderWithProviders({ ui: <PlaybackSection /> })

describe('PlaybackSection', () => {
  it('sets the video quality this browser prefers, the highest at first', async () => {
    renderPlayback()
    await pickChoice({ label: 'Video quality', from: 'Highest available', choice: '720p' })
    expect(prefs().videoQuality).toBe(VIDEO_QUALITIES.p720)
    expect(choiceButton({ label: 'Video quality', choice: '720p' })).toHaveFocus()
  })

  it('switches autoplay, on at first, as the Playback menu does', async () => {
    renderPlayback()
    const autoplay = screen.getByRole('switch', { name: 'Autoplay' })
    expect(autoplay).toBeChecked()
    await userEvent.click(autoplay)
    expect(prefs().autoplay).toBe(false)
  })

  it('sets how long the countdown runs, from 5 to 60 seconds, 15 at first', () => {
    renderPlayback()
    const slider = screen.getByRole('slider', { name: 'Countdown' })
    expect(slider).toHaveValue('15')
    expect(slider).toHaveAttribute('min', '5')
    expect(slider).toHaveAttribute('max', '60')
    fireEvent.change(slider, { target: { value: '30' } })
    expect(prefs().autoplayCountdownSeconds).toBe(30)
    expect(screen.getByText('30 seconds')).toBeInTheDocument()
  })

  it('keeps a countdown set out of range within its ends', () => {
    prefs().setAutoplayCountdownSeconds(90)
    expect(prefs().autoplayCountdownSeconds).toBe(60)
    prefs().setAutoplayCountdownSeconds(2.4)
    expect(prefs().autoplayCountdownSeconds).toBe(5)
  })

  it('skips intros automatically only once this browser turns it on', async () => {
    renderPlayback()
    const autoSkip = screen.getByRole('switch', { name: 'Skip intros automatically' })
    expect(autoSkip).not.toBeChecked()
    await userEvent.click(autoSkip)
    expect(prefs().autoSkipIntro).toBe(true)
  })

  it("sets how long the player's controls linger, from three to ten seconds, three at first", () => {
    renderPlayback()
    const slider = screen.getByRole('slider', { name: 'Hide controls after' })
    expect(slider).toHaveValue('3')
    expect(slider).toHaveAttribute('min', '3')
    expect(slider).toHaveAttribute('max', '10')
    expect(slider).toHaveAttribute('aria-valuetext', '3 seconds')
    fireEvent.change(slider, { target: { value: '8' } })
    expect(prefs().controlsLingerSeconds).toBe(8)
    expect(screen.getByText('8 seconds')).toBeInTheDocument()
  })

  it('offers videos to Raven only once this browser turns it on', async () => {
    renderPlayback()
    const toggle = screen.getByRole('switch', { name: 'Open videos in Raven' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(
      "For videos this browser can't play. Needs Raven installed.",
    )
    await userEvent.click(toggle)
    expect(toggle).toBeChecked()
    expect(prefs().opensInRavenPlayer).toBe(true)
    await userEvent.click(toggle)
    expect(prefs().opensInRavenPlayer).toBe(false)
  })

  it('has no such switch inside Raven itself', () => {
    asDesktop()
    renderPlayback()
    expect(screen.queryByRole('switch', { name: 'Open videos in Raven' })).toBeNull()
  })
})

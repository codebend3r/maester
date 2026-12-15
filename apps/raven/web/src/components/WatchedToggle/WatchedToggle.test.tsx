import { describe, expect, it } from 'bun:test'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { WatchedToggle } from '@/components/WatchedToggle/WatchedToggle'

describe('WatchedToggle', () => {
  it.each([
    ['unwatched', 'false'],
    ['partly', 'mixed'],
    ['watched', 'true'],
  ] as const)('reads %s as aria-pressed %s', (state, pressed) => {
    render(<WatchedToggle state={state} onToggle={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Watched' })).toHaveAttribute('aria-pressed', pressed)
  })

  it('asks to toggle when pressed', async () => {
    let presses = 0
    render(<WatchedToggle state="unwatched" onToggle={() => (presses += 1)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Watched' }))
    expect(presses).toBe(1)
  })

  it('is only its check, named for a screen reader, unless the label is shown', () => {
    render(<WatchedToggle state="watched" onToggle={() => undefined} label="Watched Pilot" />)
    const button = screen.getByRole('button', { name: 'Watched Pilot' })
    expect(button).toHaveTextContent('')
  })

  it('shows its label beside the check when asked', () => {
    render(<WatchedToggle state="watched" onToggle={() => undefined} isLabelShown />)
    expect(screen.getByRole('button', { name: 'Watched' })).toHaveTextContent('Watched')
  })

  it("says how much is watched beside the check in a header's panel, and keeps its name", () => {
    render(
      <WatchedToggle state="partly" onToggle={() => undefined} values={WATCHED_VALUES.group} />,
    )
    expect(screen.getByRole('button', { name: 'Watched' })).toHaveTextContent(
      WATCHED_VALUES.group.partly,
    )
  })

  it('shows how far through a video under way in place of the check and the word, as partly watched', () => {
    render(
      <WatchedToggle
        state="unwatched"
        onToggle={() => undefined}
        values={WATCHED_VALUES.single}
        progress={0.454}
      />,
    )
    const button = screen.getByRole('button', { name: 'Watched' })
    expect(button).toHaveTextContent('45%')
    expect(button).toHaveAttribute('aria-pressed', 'mixed')
  })

  it('says a watched video is watched, however far its spot', () => {
    render(
      <WatchedToggle
        state="watched"
        onToggle={() => undefined}
        values={WATCHED_VALUES.single}
        progress={0.5}
      />,
    )
    const button = screen.getByRole('button', { name: 'Watched' })
    expect(button).toHaveTextContent(WATCHED_VALUES.single.watched)
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })
})

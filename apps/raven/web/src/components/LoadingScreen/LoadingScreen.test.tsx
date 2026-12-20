import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { pickLoadingQuote } from '@raven/core'
import { LoadingScreen } from '@/components/LoadingScreen/LoadingScreen'

afterEach(() => {
  cleanup()
})

describe('LoadingScreen', () => {
  it('shows a film line and its credit under the loading mark', () => {
    const random = spyOn(Math, 'random').mockReturnValue(0)
    render(<LoadingScreen />)
    const { line, credit } = pickLoadingQuote({ random: () => 0 })
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.getByText(line)).toBeTruthy()
    expect(screen.getByText(credit)).toBeTruthy()
    random.mockRestore()
  })

  it('keeps the same line when it draws again', () => {
    const random = spyOn(Math, 'random').mockReturnValue(0)
    const { rerender } = render(<LoadingScreen />)
    random.mockReturnValue(0.999)
    rerender(<LoadingScreen />)
    expect(screen.getByText(pickLoadingQuote({ random: () => 0 }).line)).toBeTruthy()
    random.mockRestore()
  })
})

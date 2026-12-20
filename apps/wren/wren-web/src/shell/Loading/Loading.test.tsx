import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { pickLoadingQuote } from '@raven/core'
import { Loading } from '@/shell/Loading/Loading'

afterEach(() => {
  cleanup()
})

describe('Loading', () => {
  it('shows a film line and its credit under the mark', () => {
    const random = spyOn(Math, 'random').mockReturnValue(0)
    render(<Loading />)
    const { line, credit } = pickLoadingQuote({ random: () => 0 })
    expect(screen.getByText(line)).toBeTruthy()
    expect(screen.getByText(credit)).toBeTruthy()
    random.mockRestore()
  })
})

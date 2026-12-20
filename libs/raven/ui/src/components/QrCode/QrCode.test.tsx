import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { QrCode } from '@/components/QrCode/QrCode'

afterEach(cleanup)

describe('QrCode', () => {
  it('draws the code as one image named by its label', () => {
    render(<QrCode label="Scan me" value="https://raven.example/link?code=BCDF-GHJK" />)
    const image = screen.getByRole('img', { name: 'Scan me' })
    expect(image.querySelector('path')?.getAttribute('d')).toStartWith('M4 4h1v1h-1z')
  })
})

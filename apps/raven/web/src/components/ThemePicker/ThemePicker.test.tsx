import { afterEach, describe, expect, it } from 'bun:test'
import { THEMES, THEME_TONES } from '@raven/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemePicker } from '@/components/ThemePicker/ThemePicker'
import { THEME_KEYS, useTheme } from '@/stores/theme'
import { deviceAsItIs, deviceIs } from '@/test/deviceScheme'

afterEach(() => {
  window.localStorage.clear()
  deviceAsItIs()
})

describe('ThemePicker', () => {
  it('lists every theme with the one worn checked', async () => {
    const user = userEvent.setup()
    render(<ThemePicker />)
    await user.click(screen.getByRole('button', { name: 'Theme' }))

    const options = screen.getAllByRole('menuitemradio')
    expect(options).toHaveLength(THEMES.length)
    expect(screen.getByRole('menuitemradio', { name: /Verdigris/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('menuitemradio', { name: /Verdigris/ })).toHaveFocus()
    expect(screen.getByText('Light parchment, teal ink')).toBeInTheDocument()
    expect(screen.getByText('Banana yellow, stem brown play')).toBeInTheDocument()
  })

  it('wears a picked theme, keeps it and closes', async () => {
    const user = userEvent.setup()
    render(<ThemePicker />)
    const trigger = screen.getByRole('button', { name: 'Theme' })
    await user.click(trigger)
    await user.click(screen.getByRole('menuitemradio', { name: /Oxblood/ }))

    expect(useTheme.getState().theme).toBe('oxblood')
    expect(document.documentElement.dataset.theme).toBe('oxblood')
    expect(window.localStorage.getItem(THEME_KEYS.theme)).toBe('oxblood')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('offers one theme until asked to match the device', async () => {
    const user = userEvent.setup()
    render(<ThemePicker />)
    await user.click(screen.getByRole('button', { name: 'Theme' }))

    const modes = screen.getByRole('group', { name: 'How Raven picks its theme' })
    expect(within(modes).getByRole('radio', { name: 'One theme' })).toBeChecked()
    expect(screen.queryByRole('group', { name: 'The theme to pick' })).toBeNull()
    expect(
      screen.getByText('Raven always wears this theme, whether your device is light or dark.'),
    ).toBeInTheDocument()
  })

  it('matches the device: a theme for each scheme, starting on the one showing', async () => {
    deviceIs(THEME_TONES.light)
    const user = userEvent.setup()
    render(<ThemePicker />)
    await user.click(screen.getByRole('button', { name: 'Theme' }))
    await user.click(screen.getByRole('radio', { name: 'Match device' }))

    expect(document.documentElement.dataset.theme).toBe('patina')
    const light = screen.getByRole('radio', { name: 'When light: Patina' })
    const dark = screen.getByRole('radio', { name: 'When dark: Verdigris' })
    expect(light).toBeChecked()
    expect(dark).not.toBeChecked()
    expect(screen.getByText('Showing now').closest('label')).toContainElement(light)
    expect(screen.getByRole('heading', { name: 'Theme when light' })).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: /Patina/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )

    await user.click(screen.getByRole('menuitemradio', { name: /Mint/ }))
    expect(document.documentElement.dataset.theme).toBe('mint')
    expect(window.localStorage.getItem(THEME_KEYS.lightTheme)).toBe('mint')
    expect(screen.getByRole('menu', { name: 'Theme when light' })).toBeInTheDocument()

    await user.click(dark)
    expect(screen.getByRole('menuitemradio', { name: /Verdigris/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.click(screen.getByRole('menuitemradio', { name: /Nocturne/ }))
    expect(window.localStorage.getItem(THEME_KEYS.darkTheme)).toBe('nocturne')
    expect(screen.getByRole('radio', { name: 'When dark: Nocturne' })).toBeChecked()
    expect(document.documentElement.dataset.theme).toBe('mint')
  })

  it('picks a mode with the arrows and closes on Escape from the modes', async () => {
    const user = userEvent.setup()
    render(<ThemePicker />)
    const trigger = screen.getByRole('button', { name: 'Theme' })
    await user.click(trigger)
    screen.getByRole('radio', { name: 'One theme' }).focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'Match device' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Match device' })).toHaveFocus()
    expect(useTheme.getState().choice.themeMode).toBe('system')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('moves with the arrows and closes on Escape, back on its button', async () => {
    const user = userEvent.setup()
    render(<ThemePicker />)
    const trigger = screen.getByRole('button', { name: 'Theme' })
    await user.click(trigger)
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitemradio', { name: /Bronze/ })).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(screen.getByRole('menuitemradio', { name: /High contrast/ })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('closes on a click elsewhere', async () => {
    const user = userEvent.setup()
    render(
      <>
        <ThemePicker />
        <p>Elsewhere</p>
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'Theme' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByText('Elsewhere'))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

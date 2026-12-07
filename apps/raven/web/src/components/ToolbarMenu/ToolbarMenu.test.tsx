import { afterEach, describe, expect, it, mock } from 'bun:test'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToolbarMenu } from '@/components/ToolbarMenu/ToolbarMenu'

describe('ToolbarMenu', () => {
  const picks = { title: mock(() => undefined), year: mock(() => undefined) }

  const renderMenu = () =>
    render(
      <>
        <ToolbarMenu
          icon="grid"
          label="View options"
          groups={[
            {
              label: 'Sort',
              choices: [
                { key: 'title', label: 'Title', isChosen: true, onPick: picks.title },
                { key: 'year', label: 'Year', isChosen: false, onPick: picks.year },
              ],
            },
            {
              label: 'View',
              choices: [
                { key: 'grid', label: 'Grid', icon: 'grid', isChosen: true, onPick: picks.title },
              ],
            },
          ]}
        />
        <p>Elsewhere</p>
      </>,
    )

  const trigger = () => screen.getByRole('button', { name: 'View options' })

  afterEach(() => {
    cleanup()
    Object.values(picks).forEach((pick) => pick.mockClear())
  })

  it('stays shut until its button is pressed', () => {
    renderMenu()
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('lists every choice under its group, the chosen one of each ticked', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(trigger())
    const menu = screen.getByRole('menu', { name: 'View options' })
    expect(within(menu).getByText('Sort')).toBeInTheDocument()
    expect(within(menu).getByText('View')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitemradio', { name: 'Title' })).toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'Year' })).not.toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'Grid' })).toBeChecked()
  })

  it('picks a choice, closes and hands the focus back to its button', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(trigger())
    await user.click(screen.getByRole('menuitemradio', { name: 'Year' }))
    expect(picks.year).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger()).toHaveFocus()
  })

  it('closes on Escape and on a press elsewhere, picking nothing', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(trigger())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    await user.click(trigger())
    await user.click(screen.getByText('Elsewhere'))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(picks.year).not.toHaveBeenCalled()
  })
})

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// One of a Settings section's groups, by its heading.
export const settingGroup = (name: string) => screen.getByRole('region', { name })

type ChoiceProps = { label: string; choice: string }

// The button of a setting with a list of values, by the setting's name, as it reads with `choice` picked.
export const choiceButton = ({ label, choice }: ChoiceProps) =>
  screen.getByRole('button', { name: `${label} ${choice}` })

type PickChoiceProps = ChoiceProps & { from: string }

// Opens a setting's list, which has `from` picked, and picks `choice` from it.
export const pickChoice = async ({ label, from, choice }: PickChoiceProps) => {
  await userEvent.click(choiceButton({ label, choice: from }))
  await userEvent.click(
    within(screen.getByRole('menu', { name: label })).getByRole('menuitemradio', { name: choice }),
  )
}

type PickActionProps = { menu: string; action: string }

// Opens a row's menu, by its button's name, and picks one of its actions.
export const pickAction = async ({ menu, action }: PickActionProps) => {
  await userEvent.click(await screen.findByRole('button', { name: menu }))
  await userEvent.click(screen.getByRole('menuitem', { name: action }))
}

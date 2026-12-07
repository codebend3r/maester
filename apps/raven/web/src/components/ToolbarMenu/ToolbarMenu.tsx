import { Icon, type IconName, classNames } from '@raven/ui'
import { useId } from 'react'
import { useMenu } from '@/lib/useMenu'
import styles from '@/components/ToolbarMenu/ToolbarMenu.module.scss'

type ToolbarMenuChoice = {
  key: string
  label: string
  icon?: IconName
  isChosen: boolean
  onPick: () => void
}

export type ToolbarMenuGroup = { label: string; choices: readonly ToolbarMenuChoice[] }

type ToolbarMenuProps = {
  // What the button draws and is called.
  icon: IconName
  label: string
  // Each set of choices under its name, one of each set chosen.
  groups: readonly ToolbarMenuGroup[]
  // Where the toolbar's grid places it.
  className?: string
}

/**
 * A toolbar button that opens a menu of choices in named groups, the one
 * chosen in each ticked, each group under its name: where a row of pickers
 * has no room, as a phone's sort with its direction, or its view with what
 * a TV library lists. Picking one closes it; so do Escape, Tab and a click
 * elsewhere.
 */
export const ToolbarMenu = ({ icon, label, groups, className }: ToolbarMenuProps) => {
  const id = useId()
  const { isOpen, toggle, close, root, trigger, list, onKeyDown } = useMenu()
  return (
    <div ref={root} className={classNames([styles.menu, className])}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={id}
        title={label}
        onClick={toggle}
      >
        <Icon name={icon} size={18} />
      </button>
      {isOpen && (
        <ul
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          className={styles.list}
          onKeyDown={onKeyDown}
        >
          {groups.flatMap((group) => [
            <li key={group.label} role="presentation" className={styles.groupLabel}>
              {group.label}
            </li>,
            ...group.choices.map((choice) => (
              <li key={`${group.label}:${choice.key}`} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={choice.isChosen}
                  className={styles.choice}
                  onClick={() => {
                    choice.onPick()
                    close({ refocus: true })
                  }}
                >
                  <span className={styles.choiceIcon}>
                    {!!choice.icon && <Icon name={choice.icon} size={18} />}
                  </span>
                  {choice.label}
                  {choice.isChosen && <Icon name="check" size={16} />}
                </button>
              </li>
            )),
          ])}
        </ul>
      )}
    </div>
  )
}

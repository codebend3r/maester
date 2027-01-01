import { Icon, type IconName, classNames } from '@raven/ui'
import { type RefObject, useId } from 'react'
import styles from '@/components/SettingRows/SettingRows.module.scss'
import { useRowMenu } from '@/components/SettingRows/useRowMenu'

export type RowMenuAction = {
  key: string
  label: string
  icon: IconName
  isDanger?: boolean
  isDisabled?: boolean
  onPick: () => void
}

type RowMenuProps = {
  // What the button is called: "More for Cabin".
  label: string
  actions: readonly RowMenuAction[]
  // The button, for whatever hands focus back to it once it closes.
  button?: RefObject<HTMLButtonElement | null>
}

/**
 * What else can be done with a row's server or account, behind one button at the row's end.
 * Picking one closes the menu and runs it; Escape, Tab and a click elsewhere close it too.
 */
export const RowMenu = ({ label, actions, button }: RowMenuProps) => {
  const id = useId()
  const { isOpen, toggle, close, root, trigger, list, onKeyDown, isAbove } = useRowMenu({ button })
  return (
    <div ref={root} className={styles.picker}>
      <button
        ref={trigger}
        type="button"
        className={styles.more}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={toggle}
      >
        <Icon name="more" size={20} />
      </button>
      {isOpen && (
        <ul
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          className={classNames([styles.choices, styles.actions])}
          data-above={isAbove}
          onKeyDown={onKeyDown}
        >
          {actions.map((action) => (
            <li key={action.key} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={action.isDisabled}
                className={classNames([styles.action, !!action.isDanger && styles.danger])}
                onClick={() => {
                  close({ refocus: true })
                  action.onPick()
                }}
              >
                <Icon name={action.icon} size={18} />
                {action.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

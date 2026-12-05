import { Icon, type IconName } from '@raven/ui'
import styles from '@/components/MediaMenu/MediaMenu.module.scss'

type MenuItemProps = {
  icon: IconName
  label: string
  onClick: () => void
}

// One entry in the menu.
export const MenuItem = ({ icon, label, onClick }: MenuItemProps) => (
  <li role="none">
    <button type="button" role="menuitem" className={styles.item} onClick={onClick}>
      <Icon name={icon} size={16} />
      {label}
    </button>
  </li>
)

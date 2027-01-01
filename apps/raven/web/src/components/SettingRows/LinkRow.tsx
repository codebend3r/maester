import { Icon } from '@raven/ui'
import { Link } from 'react-router-dom'
import { RowWords } from '@/components/SettingRows/SettingRow'
import styles from '@/components/SettingRows/SettingRows.module.scss'

type LinkRowProps = { label: string; to: string }

// A row that opens a page of its own, the whole of it a link.
export const LinkRow = ({ label, to }: LinkRowProps) => (
  <Link to={to} className={`${styles.row} ${styles.link}`}>
    <RowWords label={label} />
    <span className={styles.forward}>
      <Icon name="next" size={16} />
    </span>
  </Link>
)

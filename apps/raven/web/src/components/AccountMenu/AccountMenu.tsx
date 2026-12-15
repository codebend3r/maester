import { type Account, PAGE_PATHS, shownNameOf } from '@raven/core'
import { Icon } from '@raven/ui'
import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ACCOUNT_MENU_COPY } from '@/components/AccountMenu/copy'
import { Avatar } from '@/components/Avatar/Avatar'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { useMenu } from '@/lib/useMenu'
import { useProfile } from '@/lib/profile'
import { useSignOut } from '@/lib/useSignOut'
import styles from '@/components/AccountMenu/AccountMenu.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { Alert } from '@/components/Alert/Alert'

type MenuProps = { account: Account }

const Menu = ({ account }: MenuProps) => {
  const id = useId()
  const { isOpen, toggle, close, root, trigger, list, onKeyDown } = useMenu()
  const end = useSignOut()
  const profile = useProfile().data
  const name = shownNameOf({ profile, email: account.email })
  const hasUsername = !!profile?.username

  return (
    <div ref={root} className={styles.account}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={COMMON_COPY.account}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={id}
        title={name}
        onClick={toggle}
      >
        <Avatar profile={profile} email={account.email} />
      </button>
      {isOpen && (
        <section className={styles.popover} aria-labelledby={`${id}-email`}>
          <header className={styles.head}>
            <p id={`${id}-email`} className={styles.email}>
              {name}
            </p>
            {hasUsername && <p className={styles.address}>{account.email}</p>}
            <p className={styles.role}>
              {account.isOwner ? ACCOUNT_MENU_COPY.owner : ACCOUNT_MENU_COPY.member}
            </p>
          </header>
          <ul
            ref={list}
            id={id}
            role="menu"
            aria-labelledby={`${id}-email`}
            className={styles.list}
            onKeyDown={onKeyDown}
          >
            <li role="none">
              <Link
                to={PAGE_PATHS.settings}
                role="menuitem"
                className={styles.item}
                onClick={() => close({ refocus: false })}
              >
                <Icon name="settings" size={18} />
                {COMMON_COPY.settings}
              </Link>
            </li>
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className={styles.item}
                disabled={end.isPending}
                onClick={() => end.mutate()}
              >
                <Icon name="signOut" size={18} />
                {end.isPending ? COMMON_COPY.signingOut : COMMON_COPY.signOut}
              </button>
            </li>
          </ul>
          {end.isError && (
            <Alert className={styles.error}>
              {ACCOUNT_MENU_COPY.signOutFailed(end.error.message)}
            </Alert>
          )}
        </section>
      )}
    </div>
  )
}

/**
 * The round button in a page's corner for whoever is signed in, wearing their
 * profile picture or the first letter of their username or address, and the
 * menu it opens: their username and address and whether it is the owner's,
 * then Settings and Sign out. Escape, Tab or a click elsewhere closes it. Only
 * an approved account has one.
 */
export const AccountMenu = () => {
  const access = useAccessState()
  return access.kind === ACCESS_KINDS.approved && <Menu account={access.account} />
}

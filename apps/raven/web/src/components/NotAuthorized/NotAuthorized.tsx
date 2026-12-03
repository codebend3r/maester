import { type ComponentType, type ReactNode, useId } from 'react'
import { ButtonLink } from '@raven/ui'
import { NOT_AUTHORIZED_COPY } from '@/components/NotAuthorized/copy'
import styles from '@/components/NotAuthorized/NotAuthorized.module.scss'
import { useCanManage } from '@/lib/management'
import { APP_PATHS } from '@/lib/appPaths'

/**
 * What a page only the admin may see shows anyone else, whoever they are and
 * whichever page it is: one message, the same everywhere, and the way home.
 */
export const NotAuthorized = () => {
  const titleId = useId()
  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <h1 id={titleId} className={styles.title}>
        {NOT_AUTHORIZED_COPY.title}
      </h1>
      <p className={styles.body}>{NOT_AUTHORIZED_COPY.body}</p>
      <ButtonLink to={APP_PATHS.home} icon="home" className={styles.home}>
        {NOT_AUTHORIZED_COPY.home}
      </ButtonLink>
    </section>
  )
}

const MANAGE_STATES = { managing: 'managing', refused: 'refused' } as const
type ManageState = (typeof MANAGE_STATES)[keyof typeof MANAGE_STATES]

type ForManagersViewProps = { children: ReactNode }

const Managing = ({ children }: ForManagersViewProps) => children

const FOR_MANAGERS_VIEWS = {
  [MANAGE_STATES.managing]: Managing,
  [MANAGE_STATES.refused]: NotAuthorized,
} as const satisfies Record<ManageState, ComponentType<ForManagersViewProps>>

type ForManagersProps = {
  // The page itself, rendered (and so asking the server) only while the viewer may manage.
  children: ReactNode
}

// A page only the admin may see: itself while the viewer may manage, else `NotAuthorized`.
export const ForManagers = ({ children }: ForManagersProps) => {
  const View = FOR_MANAGERS_VIEWS[useCanManage() ? MANAGE_STATES.managing : MANAGE_STATES.refused]
  return <View>{children}</View>
}

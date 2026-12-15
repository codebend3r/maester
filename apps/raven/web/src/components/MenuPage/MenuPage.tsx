import type { IconName } from '@raven/ui'
import { type ComponentType, type ReactNode, useId } from 'react'
import { BackButton, type BackFallback } from '@/components/BackButton/BackButton'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import styles from '@/components/MenuPage/MenuPage.module.scss'

// How the page's top is spaced: close, for an intro beside the title, or apart, for a heading group.
export const MENU_PAGE_SPACINGS = { close: 'close', apart: 'apart' } as const

type MenuPageSpacing = (typeof MENU_PAGE_SPACINGS)[keyof typeof MENU_PAGE_SPACINGS]

const SPACING_CLASSES = {
  [MENU_PAGE_SPACINGS.close]: styles.close,
  [MENU_PAGE_SPACINGS.apart]: styles.apart,
} as const satisfies Record<MenuPageSpacing, string>

type MenuPageTitleProps = { titleId: string; icon: IconName; title: ReactNode }

const MenuPageTitle = ({ titleId, icon, title }: MenuPageTitleProps) => (
  <PageTitle id={titleId} icon={icon}>
    {title}
  </PageTitle>
)

// Whether the title stands alone or heads a group with a line under it.
const TITLE_KINDS = { alone: 'alone', grouped: 'grouped' } as const

type TitleKind = (typeof TITLE_KINDS)[keyof typeof TITLE_KINDS]

type TitleViewProps = MenuPageTitleProps & { heading: ReactNode }

const GroupedTitle = ({ heading, ...title }: TitleViewProps) => (
  <hgroup className={styles.heading}>
    <MenuPageTitle {...title} />
    {heading}
  </hgroup>
)

const AloneTitle = ({ titleId, icon, title }: TitleViewProps) => (
  <MenuPageTitle titleId={titleId} icon={icon} title={title} />
)

const TITLE_VIEWS = {
  [TITLE_KINDS.alone]: AloneTitle,
  [TITLE_KINDS.grouped]: GroupedTitle,
} as const satisfies Record<TitleKind, ComponentType<TitleViewProps>>

type MenuPageProps = {
  icon: IconName
  title: ReactNode
  // Where the way back leads when the app has no page behind this one.
  back: BackFallback
  spacing: MenuPageSpacing
  // A line grouped with the title under one heading, such as what the page holds; left out, the title stands alone.
  heading?: ReactNode
  // What the top holds after the title: an intro, a filter, an action.
  aside?: ReactNode
  children: ReactNode
}

/**
 * A page the side menu opens: the way back and its title, led by its row's icon, over what it
 * holds. The section is named by its title.
 */
export const MenuPage = ({
  icon,
  title,
  back,
  spacing,
  heading,
  aside,
  children,
}: MenuPageProps) => {
  const titleId = useId()
  const Title = TITLE_VIEWS[heading === undefined ? TITLE_KINDS.alone : TITLE_KINDS.grouped]
  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <header className={`${styles.header} ${SPACING_CLASSES[spacing]}`}>
        <BackButton fallback={back} className={styles.back} />
        <Title titleId={titleId} icon={icon} title={title} heading={heading} />
        {aside}
      </header>
      {children}
    </section>
  )
}

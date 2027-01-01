import { SCROBBLE_PARAMS } from '@raven/core'
import { Icon, classNames } from '@raven/ui'
import {
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
  SETTINGS_SECTION_ICONS,
  type SettingsSectionGroup,
  type SettingsSectionId,
} from '@raven/ui/headless'
import { type ComponentType, useEffect, useId, useRef } from 'react'
import { Link, NavigationType, useNavigationType, useSearchParams } from 'react-router-dom'
import { DownloadsSection } from '@/downloads/DownloadsSection'
import { SETTINGS_SECTION_PARAM } from '@/lib/appPaths'
import { AboutSection } from '@/pages/SettingsPage/AboutSection'
import { AccountSection } from '@/pages/SettingsPage/AccountSection'
import { AppearanceSection } from '@/pages/SettingsPage/AppearanceSection'
import { AudioSection } from '@/pages/SettingsPage/AudioSection'
import { LibrarySection } from '@/pages/SettingsPage/LibrarySection'
import { PlaybackSection } from '@/pages/SettingsPage/PlaybackSection'
import { RemoteAccessSection } from '@/pages/SettingsPage/RemoteAccessSection'
import { RequestsSection } from '@/pages/SettingsPage/RequestsSection'
import { ServersSection } from '@/pages/SettingsPage/ServersSection'
import { StreamingSection } from '@/pages/SettingsPage/StreamingSection'
import { SubtitlesSection } from '@/pages/SettingsPage/SubtitlesSection'
import { UsersSection } from '@/pages/SettingsPage/UsersSection'
import { sectionNamed, useSettingsGroups } from '@/pages/SettingsPage/sections'
import styles from '@/pages/SettingsPage/SettingsPage.module.scss'

const SECTION_VIEWS = {
  [SETTINGS_SECTIONS.account]: AccountSection,
  [SETTINGS_SECTIONS.appearance]: AppearanceSection,
  [SETTINGS_SECTIONS.playback]: PlaybackSection,
  [SETTINGS_SECTIONS.subtitles]: SubtitlesSection,
  [SETTINGS_SECTIONS.audio]: AudioSection,
  [SETTINGS_SECTIONS.downloads]: DownloadsSection,
  [SETTINGS_SECTIONS.servers]: ServersSection,
  [SETTINGS_SECTIONS.requests]: RequestsSection,
  [SETTINGS_SECTIONS.about]: AboutSection,
  [SETTINGS_SECTIONS.streaming]: StreamingSection,
  [SETTINGS_SECTIONS.library]: LibrarySection,
  [SETTINGS_SECTIONS.remoteAccess]: RemoteAccessSection,
  [SETTINGS_SECTIONS.users]: UsersSection,
} as const satisfies Record<SettingsSectionId, ComponentType>

type SectionLinksProps = SettingsSectionGroup & { open: SettingsSectionId }

// One group of the list: its name, and a link to each of its sections, the one open marked.
const SectionLinks = ({ group, sections, open }: SectionLinksProps) => {
  const headingId = useId()
  return (
    <div className={styles.listGroup}>
      <p id={headingId} className={styles.listHeading}>
        {SETTINGS_NAV_COPY.groups[group]}
      </p>
      <ul className={styles.list} aria-labelledby={headingId}>
        {sections.map((section) => (
          <li key={section}>
            <Link
              to={{ search: `${SETTINGS_SECTION_PARAM}=${section}` }}
              className={classNames([styles.link, section === open && styles.open])}
              aria-current={section === open ? 'page' : undefined}
            >
              <Icon name={SETTINGS_SECTION_ICONS[section]} size={20} />
              {SETTINGS_NAV_COPY.sections[section]}
              <span className={styles.forward}>
                <Icon name="next" size={16} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Every setting Raven has, in sections: the list of them at the left and the one open beside
 * it. Where there is no room for both, the address says which of the two shows: the list until
 * it names a section, then the section alone with the way back to the list.
 */
export const SettingsPage = () => {
  const titleId = useId()
  const [params] = useSearchParams()
  const navigationType = useNavigationType()
  const groups = useSettingsGroups()
  const shown = groups.flatMap(({ sections }) => sections)
  const asked = params.get(SETTINGS_SECTION_PARAM)
  // Last.fm's sign-in comes back to Settings with how it went and no section named.
  const isBackFromLastFm = params.has(SCROBBLE_PARAMS.outcome)
  const isOneAsked = asked !== null || isBackFromLastFm
  const named = isBackFromLastFm ? SETTINGS_SECTIONS.account : sectionNamed(asked)
  const open =
    shown.find((section) => section === named) ?? shown[0] ?? SETTINGS_SECTIONS.appearance
  const Section = SECTION_VIEWS[open]
  const heading = useRef<HTMLHeadingElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const last = useRef(asked)

  /**
   * A section opened from the list starts at its top, and where only one of the two shows, the
   * link that was pressed is gone, so the heading of what took its place holds the focus.
   */
  useEffect(() => {
    if (last.current === asked) return
    last.current = asked
    if (navigationType !== NavigationType.Pop) window.scrollTo({ top: 0 })
    const isFocusGone = (document.activeElement?.getClientRects().length ?? 0) === 0
    if (isFocusGone) (asked === null ? title : heading).current?.focus()
  }, [asked, navigationType])

  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <div className={styles.layout} data-open={isOneAsked}>
        <nav className={styles.nav} aria-labelledby={titleId}>
          <h1 ref={title} id={titleId} className={styles.title} tabIndex={-1}>
            {SETTINGS_NAV_COPY.title}
          </h1>
          {groups.map((entry) => (
            <SectionLinks key={entry.group} {...entry} open={open} />
          ))}
        </nav>
        <div className={styles.detail}>
          <header className={styles.head}>
            <Link to={{ search: '' }} className={styles.back}>
              <Icon name="back" size={20} />
              {SETTINGS_NAV_COPY.title}
            </Link>
            <h2 ref={heading} className={styles.heading} tabIndex={-1}>
              {SETTINGS_NAV_COPY.sections[open]}
            </h2>
          </header>
          <Section key={open} />
        </div>
      </div>
    </section>
  )
}

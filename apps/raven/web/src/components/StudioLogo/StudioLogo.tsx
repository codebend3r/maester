import {
  type StudioLogo as Logo,
  type StudioMark,
  THEME_TONES,
  studioLogoSize,
  studioWordSize,
  themeOf,
} from '@raven/core'
import { classNames } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { useState } from 'react'
import { api } from '@/lib/api'
import { useTheme } from '@/stores/theme'
import styles from '@/components/StudioLogo/StudioLogo.module.scss'

// The box every logo is drawn in, whatever width its place gives it: five wide to two tall.
const BOX = { width: 5, height: 2 } as const

type LogoWidthProps = { aspect: Logo['aspect'] }

// How much of the box's width a logo of that shape takes, so each weighs as much as the next.
const logoWidth = ({ aspect }: LogoWidthProps): string =>
  `${(studioLogoSize({ aspect, box: BOX }).width / BOX.width) * 100}%`

/**
 * How a name with no logo is set, in hundredths of the box's width: never larger than `largest`,
 * smaller the longer the name is, and small enough that its longest word fits on one line.
 */
const NAME_SIZE = { largest: 14.5, spread: 60 } as const

// A name's size, so a long one still fits its box in two or three lines, no word broken.
const nameSize = (name: string): string => {
  const { largest, spread } = NAME_SIZE
  const size = Math.min(
    largest,
    spread / Math.sqrt(name.length),
    studioWordSize({ name, width: 100 }),
  )
  return `${size}cqi`
}

type NameMarkProps = Pick<StudioMark, 'name'> & {
  // In ink, on a light theme's own ground.
  isInked: boolean
  isDecorative: boolean
}

type LogoMarkProps = NameMarkProps & {
  studioKey: StudioMark['key']
  logo: Logo
  loading: 'lazy' | 'eager'
  onFail: (logo: Logo) => void
}

const LogoMark = ({
  studioKey,
  name,
  logo,
  isInked,
  isDecorative,
  loading,
  onFail,
}: LogoMarkProps) => (
  <img
    className={classNames([styles.logo, isInked && styles.inked])}
    style={{ width: logoWidth(logo), aspectRatio: logo.aspect }}
    src={api.studioLogoUrl({ key: studioKey, version: logo.version })}
    alt={isDecorative ? '' : name}
    loading={loading}
    decoding="async"
    onError={() => onFail(logo)}
  />
)

const NameMark = ({ name, isInked, isDecorative }: NameMarkProps) => (
  <span
    className={classNames([styles.name, isInked && styles.inkedName])}
    style={{ fontSize: nameSize(name) }}
    aria-hidden={isDecorative || undefined}
  >
    {name}
  </span>
)

const MARKS = { logo: 'logo', name: 'name' } as const

type MarkViewProps = {
  [MARKS.logo]: LogoMarkProps
  [MARKS.name]: NameMarkProps
}

const MARK_VIEWS = {
  [MARKS.logo]: LogoMark,
  [MARKS.name]: NameMark,
} as const satisfies ViewsOf<MarkViewProps>

type StudioLogoProps = {
  studio: StudioMark
  // Its place's own class, which gives the box its width.
  className: string | undefined
  // For a logo inside a link or button already named for the studio.
  isDecorative?: boolean
  loading?: 'lazy' | 'eager'
  // Drawn on the theme's own ground, so in ink on a light one, rather than on a studio's dark ground.
  isOnTheme?: boolean
}

/**
 * A studio's logo in one pale colour, sized so a long wordmark and a round badge weigh the same,
 * or its name where it has no logo or the logo could not be read.
 */
export const StudioLogo = ({
  studio: { key, name, logo },
  className,
  isDecorative = false,
  loading = 'eager',
  isOnTheme = false,
}: StudioLogoProps) => {
  // The logo that failed, so the next studio drawn in the same place gets its own chance.
  const [failed, setFailed] = useState<Logo | null>(null)
  const themeTone = themeOf(useTheme((state) => state.theme)).tone
  const named = { name, isDecorative, isInked: isOnTheme && themeTone === THEME_TONES.light }
  const view: ViewOf<MarkViewProps> =
    logo === null || logo === failed
      ? { key: MARKS.name, props: named }
      : { key: MARKS.logo, props: { ...named, studioKey: key, logo, loading, onFail: setFailed } }
  return (
    <span className={classNames([styles.box, className])}>
      <KeyedView<MarkViewProps> view={view} views={MARK_VIEWS} />
    </span>
  )
}

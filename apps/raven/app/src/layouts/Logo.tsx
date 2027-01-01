import { THEME_TONES } from '@raven/core'
import Svg, { Circle, Path } from 'react-native-svg'

import { LOGO_LOOKS, type LogoLook, logoColoursOf } from '@/layouts/logoColours'
import { RAVEN_MARK } from '@/theme/brand/ravenMark'
import { useTheme } from '@/theme/useTheme'

const LOOKS = Object.values(LOGO_LOOKS)

/**
 * The look this launch wears, picked once as the app starts, so the mark is the same on every
 * screen of a run and another the next time: a little variety without a flicker.
 */
const pickLook = (): LogoLook => LOOKS[Math.floor(Math.random() * LOOKS.length)] ?? LOGO_LOOKS.inked

// The look this launch wears.
export const LAUNCH_LOOK = pickLook()

// The marks are 646 by 705 units.
const MARK_HEIGHT_PER_WIDTH = RAVEN_MARK.height / RAVEN_MARK.width

// What the mark is called aloud: the app it stands for.
const LOGO_NAME = 'raven'

// How a test finds the mark's body, to read what it is painted with.
export const LOGO_TEST_IDS = { body: 'raven-mark-body' } as const

type LogoProps = {
  width: number
  look?: LogoLook
  // Drawn on the player's dark stage: the ink for a dark ground and the on-picture colours, whatever the theme.
  isOverPicture?: boolean
  // Inside something that speaks for it, where a screen reader passes it by.
  isDecorative?: boolean
}

/**
 * raven's mark, `width` points wide, drawn as vector art for the theme worn now: its ink for the
 * ground's tone, the theme's leaf or its text colour, with an eye that stands out from the body.
 */
export const Logo = ({
  width,
  look = LAUNCH_LOOK,
  isOverPicture = false,
  isDecorative = false,
}: LogoProps) => {
  const worn = useTheme((each) => each)
  const theme = isOverPicture
    ? { ...worn, tone: THEME_TONES.dark, palette: worn.overPicture }
    : worn
  const { body, eye } = logoColoursOf({ look, theme })
  return (
    <Svg
      accessibilityLabel={LOGO_NAME}
      accessibilityRole="image"
      accessible={!isDecorative}
      height={width * MARK_HEIGHT_PER_WIDTH}
      viewBox={RAVEN_MARK.viewBox}
      width={width}
    >
      <Path d={RAVEN_MARK.body} fill={body} testID={LOGO_TEST_IDS.body} />
      <Circle cx={RAVEN_MARK.eye.cx} cy={RAVEN_MARK.eye.cy} fill={eye} r={RAVEN_MARK.eye.r} />
    </Svg>
  )
}

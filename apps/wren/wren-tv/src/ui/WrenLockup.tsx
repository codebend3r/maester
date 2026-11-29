import {
  BRAND,
  BRAND_INKS,
  LOCKUP_DRAWING,
  LOCKUP_VIEW_BOX,
  MARK_VIEW_BOX,
  WREN_LOCKUP_COPY,
} from '@raven/wren'
import Svg, { Circle, Path } from 'react-native-svg'

import { SIZE } from '@/theme/tvTokens'
import { useWrenTheme } from '@/theme/wrenTheme'

const { x, y, width, height } = LOCKUP_VIEW_BOX

type WrenLockupProps = {
  /** How tall it is drawn. */
  size?: number
}

/** Wren's mark beside its name, from the brand's lockup, in the ink of the theme's scheme. */
export function WrenLockup({ size = SIZE.logo }: WrenLockupProps) {
  const { scheme } = useWrenTheme()
  const ink = BRAND_INKS[scheme]
  return (
    <Svg
      accessibilityLabel={WREN_LOCKUP_COPY.name}
      accessibilityRole="header"
      accessible
      height={size}
      viewBox={`${x} ${y} ${width} ${height}`}
      width={(size * width) / height}
    >
      <Bird ink={ink} />
      <Path d={LOCKUP_DRAWING.wordmark} fill={ink} />
    </Svg>
  )
}

type BirdProps = { ink: string }

/** The bird's shapes, in the lockup's and the mark's shared coordinates. */
function Bird({ ink }: BirdProps) {
  return (
    <>
      <Path d={LOCKUP_DRAWING.body} fill={ink} fillRule="evenodd" />
      {LOCKUP_DRAWING.parts.map((part) => (
        <Path d={part} fill={ink} key={part} />
      ))}
      <Circle {...LOCKUP_DRAWING.eye} fill={BRAND.eyeRed} />
    </>
  )
}

type WrenMarkProps = {
  /** How wide it is drawn. */
  size: number
}

/** Wren's mark alone, the bird without its name, in the ink of the theme's scheme; decorative. */
export function WrenMark({ size }: WrenMarkProps) {
  const { scheme } = useWrenTheme()
  return (
    <Svg
      accessibilityElementsHidden
      height={(size * MARK_VIEW_BOX.height) / MARK_VIEW_BOX.width}
      importantForAccessibility="no-hide-descendants"
      viewBox={`${MARK_VIEW_BOX.x} ${MARK_VIEW_BOX.y} ${MARK_VIEW_BOX.width} ${MARK_VIEW_BOX.height}`}
      width={size}
    >
      <Bird ink={BRAND_INKS[scheme]} />
    </Svg>
  )
}

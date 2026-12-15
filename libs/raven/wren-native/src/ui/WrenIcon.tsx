import { type Drawing, INKS, type WrenIconName } from '@raven/wren'
import Svg, { Path } from 'react-native-svg'

import type { WrenKitTokens } from '@/theme/kitTokens'

type WrenIconProps = {
  name: WrenIconName
  size?: number
  color: string
  // A line icon's width; the phone's active tab draws at its `activeStroke`.
  strokeWidth?: number
}

type InkPropsOf = { color: string; strokeWidth: number }

// How each kind of drawing takes its colour.
const INK_PROPS = {
  [INKS.stroke]: ({ color, strokeWidth }: InkPropsOf) => ({
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }),
  [INKS.fill]: ({ color }: InkPropsOf) => ({ fill: color }),
} as const satisfies Record<Drawing['ink'], (props: InkPropsOf) => object>

/**
 * One of Wren's icons at an app's sizes. It is decorative: the control it sits in carries the
 * label, so a screen reader never stops on the drawing itself.
 */
export const createWrenIcon = ({ size: defaultSize, stroke }: WrenKitTokens['icon']) =>
  function WrenIcon({ name, size = defaultSize, color, strokeWidth = stroke }: WrenIconProps) {
    const { ink, shapes } = name
    return (
      <Svg
        accessibilityElementsHidden
        height={size}
        importantForAccessibility="no-hide-descendants"
        viewBox="0 0 24 24"
        width={size}
        {...INK_PROPS[ink]({ color, strokeWidth })}
      >
        {shapes.map((shape) => (
          <Path d={shape} key={shape} />
        ))}
      </Svg>
    )
  }

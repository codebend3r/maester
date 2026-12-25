import type { StudioLogoBox } from '@raven/core'
import { Icon } from '@raven/native'

import { StudioLogo } from '@/layouts/StudioLogo'
import { Text } from '@/layouts/Text'
import type { StudioAction } from '@/layouts/itemKit'
import { studioTintOf } from '@/theme/studioGround'
import { useTheme } from '@/theme/useTheme'

export type StudioActionSizes = {
  text: number
  icon: number
  // The logo's room in the way to the studio, and in the way back to it, which is smaller.
  logo: { onward: StudioLogoBox; back: StudioLogoBox }
}

type StudioPlateOfProps = Pick<StudioAction, 'studio'>

// The plate under it: the studio's own colour, as its tile wears it.
export const studioPlateOf = ({ studio }: StudioPlateOfProps) => {
  const colour = studioTintOf(studio.tint)
  return { backgroundColor: colour, borderColor: colour }
}

export type StudioActionFaceProps = { action: StudioAction; sizes: StudioActionSizes }

/**
 * What a title's way to its studio shows: "More from" and the studio's logo, then the arrow on;
 * or, on a title opened from a studio, the arrow back, "Back to" and the logo.
 */
export const StudioActionFace = ({ action, sizes }: StudioActionFaceProps) => {
  const colour = useTheme((theme) => theme.overPicture.text)
  const arrow = <Icon colour={colour} name={action.icon} size={sizes.icon} />
  return (
    <>
      {action.isBack && arrow}
      <Text style={{ color: colour, fontSize: sizes.text, fontWeight: '600' }}>{action.text}</Text>
      <StudioLogo
        box={action.isBack ? sizes.logo.back : sizes.logo.onward}
        studio={action.studio}
      />
      {!action.isBack && arrow}
    </>
  )
}

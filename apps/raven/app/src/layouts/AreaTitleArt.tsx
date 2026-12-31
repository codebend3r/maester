import { type ComponentType, useState } from 'react'
import type { StyleProp, TextStyle } from 'react-native'

import { ShapedLogo } from '@/layouts/Artwork'
import { logoSizeOf } from '@/layouts/titleArtSize'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import type { Picture } from '@/queries/cards'

type AreaTitleArtProps = {
  name: string
  logo: Picture | null
  // The room the art covers, whatever its shape, so a wide logo and a tall one weigh the same.
  area: number
  maxWidth: number
  // How the name is set where there is no art, or it fails to load.
  textStyle: StyleProp<TextStyle>
}

type TitleFaceProps = AreaTitleArtProps & { onFailed: (uri: string) => void }

const TitleName = ({ name, textStyle }: TitleFaceProps) => (
  <Text numberOfLines={2} style={textStyle} variant={TEXT_VARIANTS.display}>
    {name}
  </Text>
)

const TitleLogo = ({ logo, area, maxWidth, onFailed }: TitleFaceProps) =>
  logo !== null && (
    <ShapedLogo
      logo={logo}
      onFailed={onFailed}
      sizeOf={(ratio) => logoSizeOf({ area, ratio, maxWidth })}
    />
  )

const TITLE_FACES = { name: 'name', logo: 'logo' } as const
type TitleFace = (typeof TITLE_FACES)[keyof typeof TITLE_FACES]

const TITLE_FACE_VIEWS = {
  [TITLE_FACES.name]: TitleName,
  [TITLE_FACES.logo]: TitleLogo,
} as const satisfies Record<TitleFace, ComponentType<TitleFaceProps>>

// A title's art sized by the room it covers, or its name in the display face where it has none.
export const AreaTitleArt = (props: AreaTitleArtProps) => {
  const [failed, setFailed] = useState<string | null>(null)
  const hasLogo = props.logo !== null && props.logo.uri !== failed
  const Face = TITLE_FACE_VIEWS[hasLogo ? TITLE_FACES.logo : TITLE_FACES.name]
  return <Face {...props} onFailed={setFailed} />
}

import { type ComponentType, useState } from 'react'
import { Image, type StyleProp, type TextStyle } from 'react-native'

import { logoSizeOf } from '@/layouts/titleArtSize'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import type { Picture } from '@/queries/cards'

// The shape title art is taken to have until it is read.
const LOGO_RATIO = 3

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

const TitleLogo = ({ logo, area, maxWidth, onFailed }: TitleFaceProps) => {
  const [ratio, setRatio] = useState(LOGO_RATIO)
  return (
    logo !== null && (
      <Image
        onError={() => onFailed(logo.uri)}
        onLoad={({ nativeEvent }) => {
          const { width, height } = nativeEvent.source
          if (width > 0 && height > 0) setRatio(width / height)
        }}
        resizeMethod="resize"
        resizeMode="contain"
        source={logo}
        style={logoSizeOf({ area, ratio, maxWidth })}
      />
    )
  )
}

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

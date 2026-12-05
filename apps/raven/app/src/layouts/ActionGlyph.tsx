import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ComponentType } from 'react'
import { ActivityIndicator, View } from 'react-native'

type ActionGlyphProps = {
  name: IconName
  size: number
  colour: string
  isFocused?: boolean
  // Whether what the action started is under way, so a turning ring stands in for its icon.
  isBusy: boolean
}

// The ring in the icon's own square, so the button keeps its size as it turns.
const Busy = ({ size, colour }: ActionGlyphProps) => (
  <View style={{ width: size, height: size }}>
    <ActivityIndicator color={colour} size="small" />
  </View>
)

const Still = ({ name, size, colour, isFocused }: ActionGlyphProps) => (
  <Icon colour={colour} isFocused={isFocused} name={name} size={size} />
)

const GLYPH_KEYS = { busy: 'busy', still: 'still' } as const

type GlyphKey = (typeof GLYPH_KEYS)[keyof typeof GLYPH_KEYS]

const GLYPHS = {
  [GLYPH_KEYS.busy]: Busy,
  [GLYPH_KEYS.still]: Still,
} as const satisfies Record<GlyphKey, ComponentType<ActionGlyphProps>>

// An item action's icon, or a turning ring while what it started is under way.
export const ActionGlyph = (props: ActionGlyphProps) => {
  const Glyph = GLYPHS[props.isBusy ? GLYPH_KEYS.busy : GLYPH_KEYS.still]
  return <Glyph {...props} />
}

import { BUTTON_TONES } from '@raven/native/headless'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { StyleSheet } from 'react-native'

import { ActionGlyph } from '@/layouts/ActionGlyph'
import {
  StudioActionFace,
  type StudioActionFaceProps,
  type StudioActionSizes,
} from '@/layouts/StudioActionFace'
import { Text } from '@/layouts/Text'
import { useToneStyles } from '@/layouts/formStyles'
import { ITEM_ACTIONS, type ItemAction, actionLookOf } from '@/layouts/itemKit'
import { useTheme } from '@/theme/useTheme'

export type ItemActionSizes = { text: number; icon: number; studio: StudioActionSizes }

type PlainFaceProps = {
  action: ItemAction
  sizes: Pick<ItemActionSizes, 'text' | 'icon'>
  isFocused: boolean
}

// An action's icon, a ring turning in its place while it is under way, and its few words.
const PlainFace = ({ action, sizes, isFocused }: PlainFaceProps) => {
  const toneStyles = useToneStyles()
  const palette = useTheme((theme) => theme.palette)
  const { tone, icon, text } = actionLookOf(action)
  return (
    <>
      <ActionGlyph
        colour={tone === BUTTON_TONES.primary ? palette.onAccent : palette.text}
        isBusy={!!action.isBusy}
        isFocused={isFocused}
        name={icon}
        size={sizes.icon}
      />
      {text !== null && (
        <Text style={[styles.words, toneStyles[tone].label, { fontSize: sizes.text }]}>{text}</Text>
      )}
    </>
  )
}

const FACES = { plain: 'plain', studio: 'studio' } as const

type FaceViewProps = {
  [FACES.plain]: PlainFaceProps
  [FACES.studio]: StudioActionFaceProps
}

const FACE_VIEWS = {
  [FACES.plain]: PlainFace,
  [FACES.studio]: StudioActionFace,
} as const satisfies ViewsOf<FaceViewProps>

type ItemActionFaceProps = { action: ItemAction; sizes: ItemActionSizes; isFocused?: boolean }

const faceViewOf = ({
  action,
  sizes,
  isFocused = false,
}: ItemActionFaceProps): ViewOf<FaceViewProps> =>
  action.kind === ITEM_ACTIONS.studio
    ? { key: FACES.studio, props: { action, sizes: sizes.studio } }
    : { key: FACES.plain, props: { action, sizes, isFocused } }

// What a title page's action shows inside its button: its icon and words, or its studio's logo.
export const ItemActionFace = (props: ItemActionFaceProps) => (
  <KeyedView<FaceViewProps> view={faceViewOf(props)} views={FACE_VIEWS} />
)

const styles = StyleSheet.create({ words: { fontWeight: 'bold' } })

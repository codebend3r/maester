import type { ComponentType, ReactNode } from 'react'
import { Image, Pressable, Text, View } from 'react-native'

import { ALBUM_COPY, WREN_ICONS } from '@raven/wren'
import {
  type AlbumCoverPicker,
  type PickerState,
  PICKER_STATES,
  useAlbumCoverPicker,
} from '@raven/wren-data'
import { useCovers, type WrenSession } from '@raven/wren-native'
import {
  PickerBody,
  PickerLoading,
  PickerMessage,
  WornBadge,
  usePickerStyles,
  usePickerTileWidth,
} from '@/screens/detail/PickerSheet'
import { type WrenTheme, themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { OPACITIES, RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { BottomSheet } from '@/ui/BottomSheet'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  tile: {
    backgroundColor: colors.surface2,
    borderColor: colors.line2,
    borderRadius: RADIUS.md,
    borderWidth: SIZE.hairline,
    gap: SPACE.s1,
    padding: SPACE.s2,
  },
  worn: { borderColor: colors.accentText, borderWidth: SIZE.focusRing },
  busy: { opacity: OPACITIES.disabled },
  frame: { aspectRatio: 1, borderRadius: RADIUS.xs, overflow: 'hidden' },
  picture: { height: '100%', width: '100%' },
  plain: { alignItems: 'center', aspectRatio: 1, gap: SPACE.s2, justifyContent: 'center' },
  bestLabel: { ...TYPE.rowStrong, color: colors.text2, textAlign: 'center' },
  kind: { ...TYPE.rowStrong, color: colors.text },
  facts: { ...TYPE.meta, color: colors.text2 },
}))

type CoverTileProps = Pick<AlbumCoverPicker, 'isChoosing' | 'onChoose'> & {
  // The option's key, or null for the best automatic cover.
  optionKey: string | null
  // What the tile is called aloud.
  label: string
  isWorn: boolean
  width: number
  // The tile's cover over its facts, or the automatic choice's words.
  children: ReactNode
}

// One choice in the grid, which says when it is the one worn.
function CoverTile({
  optionKey,
  label,
  isWorn,
  isChoosing,
  onChoose,
  width,
  children,
}: CoverTileProps) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: isWorn, disabled: isChoosing }}
      disabled={isChoosing}
      onPress={() => onChoose(optionKey)}
      style={[styles.tile, isWorn && styles.worn, isChoosing && styles.busy, { width }]}
    >
      {children}
    </Pressable>
  )
}

type PickerViewProps = AlbumCoverPicker & { albumId: number; session: WrenSession }

/**
 * The automatic choice first, then every cover with where it comes from and its size, in a
 * grid; the one worn is marked, and one the automatic choice passes over says so.
 */
function ReadyView({ isBestWorn, choices, albumId, session, ...choosing }: PickerViewProps) {
  const styles = useStyles()
  const { grid } = usePickerStyles()
  const { colors } = useWrenTheme()
  const { coverOptionOf } = useCovers(session)
  const width = usePickerTileWidth()
  return (
    <>
      <View style={grid}>
        <CoverTile
          {...choosing}
          isWorn={isBestWorn}
          label={ALBUM_COPY.coverBest}
          optionKey={null}
          width={width}
        >
          <View style={styles.plain}>
            <WrenIcon color={colors.text2} name={WREN_ICONS.image} size={SIZE.smallIcon} />
            <Text style={styles.bestLabel}>{ALBUM_COPY.coverBest}</Text>
          </View>
        </CoverTile>
        {choices.map(({ option, isWorn, label }) => {
          const picture = coverOptionOf({ albumId, key: option.key })
          return (
            <CoverTile
              {...choosing}
              isWorn={isWorn}
              key={option.key}
              label={label}
              optionKey={option.key}
              width={width}
            >
              <View style={styles.frame}>
                {picture !== null && (
                  <Image
                    accessibilityIgnoresInvertColors
                    resizeMode="cover"
                    source={picture}
                    style={styles.picture}
                  />
                )}
                {isWorn && <WornBadge text={ALBUM_COPY.coverWorn} />}
              </View>
              <Text numberOfLines={1} style={styles.kind}>
                {ALBUM_COPY.coverKind(option.kind)}
              </Text>
              <Text style={styles.facts}>{ALBUM_COPY.coverSize(option)}</Text>
              {!option.isClean && <Text style={styles.facts}>{ALBUM_COPY.coverPassedOver}</Text>}
            </CoverTile>
          )
        })}
      </View>
      {choices.length === 0 && <PickerMessage text={ALBUM_COPY.coverEmpty} />}
    </>
  )
}

// The covers are on their way.
function LoadingView() {
  return <PickerLoading text={ALBUM_COPY.coverLoading} />
}

// The server did not answer; opening the sheet again asks again.
function FailedView() {
  return <PickerMessage text={ALBUM_COPY.coverFailed} />
}

const PICKER_VIEWS = {
  [PICKER_STATES.loading]: LoadingView,
  [PICKER_STATES.failed]: FailedView,
  [PICKER_STATES.ready]: ReadyView,
} as const satisfies Record<PickerState, ComponentType<PickerViewProps>>

type CoverPickerProps = { session: WrenSession; albumId: number; onDone: () => void }

// The covers, asked for only while the sheet is up, and the choice sent when one is pressed.
function CoverPicker({ session, albumId, onDone }: CoverPickerProps) {
  const { state, ...picker } = useAlbumCoverPicker({
    api: session.api,
    queries: session.queries,
    albumId,
    onDone,
  })
  const PickerView = PICKER_VIEWS[state]
  return (
    <PickerBody note={ALBUM_COPY.coverNote}>
      <PickerView {...picker} albumId={albumId} session={session} />
    </PickerBody>
  )
}

type ChooseCoverSheetProps = {
  session: WrenSession
  albumId: number
  // Whose cover it is, under the sheet's title.
  albumTitle: string
  isOpen: boolean
  onClose: () => void
}

// The owner's sheet of covers for an album; choosing one sets it and closes the sheet.
export function ChooseCoverSheet({
  session,
  albumId,
  albumTitle,
  isOpen,
  onClose,
}: ChooseCoverSheetProps) {
  return (
    <BottomSheet
      head={{ title: ALBUM_COPY.coverTitle, subtitle: albumTitle }}
      isOpen={isOpen}
      onClose={onClose}
    >
      <CoverPicker albumId={albumId} onDone={onClose} session={session} />
    </BottomSheet>
  )
}

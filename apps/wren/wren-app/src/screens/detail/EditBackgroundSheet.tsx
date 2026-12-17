import type { ArtistBackgroundOption } from '@raven/core'
import { useChooseArtistBackground } from '@raven/ui/headless'
import type { ComponentType, ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useQuery } from '@tanstack/react-query'

import { ARTIST_COPY, WREN_ICONS } from '@raven/wren'
import { type PickerState, PICKER_STATES } from '@raven/wren-data'
import { useCovers, toastFailure, type WrenSession } from '@raven/wren-native'
import {
  PickerBody,
  PickerLoading,
  PickerMessage,
  WornBadge,
  usePickerStyles,
  usePickerTileWidth,
} from '@/screens/detail/PickerSheet'
import { type WrenTheme, themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { MOTION, OPACITIES, RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { BottomSheet } from '@/ui/BottomSheet'

// What a picture does under a finger or a pointer: it grows by this much.
const LIFT_SCALE = 1.04

// A picture's width for its height, as the hero crops it: wider than tall.
const TILE_ASPECT = 1.6

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  tile: {
    backgroundColor: colors.surface2,
    borderColor: colors.line2,
    borderRadius: RADIUS.md,
    borderWidth: SIZE.hairline,
    justifyContent: 'center',
    overflow: 'hidden',
    padding: SPACE.s2,
  },
  worn: { borderColor: colors.accentText, borderWidth: SIZE.focusRing },
  busy: { opacity: OPACITIES.disabled },
  plain: { alignItems: 'center', gap: SPACE.s2 },
  defaultLabel: { ...TYPE.rowStrong, color: colors.text2, textAlign: 'center' },
}))

type BackgroundTileProps = {
  // What the tile is called aloud.
  label: string
  isWorn: boolean
  // Whether a choice is being saved, so no other can be pressed meanwhile.
  isDisabled: boolean
  width: number
  onPress: () => void
  // The tile's picture, or the default's words.
  children: ReactNode
}

// One choice in the grid: it grows a little under a finger or a pointer, and says when it is the one worn.
function BackgroundTile({
  label,
  isWorn,
  isDisabled,
  width,
  onPress,
  children,
}: BackgroundTileProps) {
  const styles = useStyles()
  const isReduced = useReducedMotion()
  const scale = useSharedValue(1)
  const duration = isReduced ? 0 : MOTION.tile
  const lift = (to: number) => () => scale.set(withTiming(to, { duration }))
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return (
    <Animated.View style={[{ width }, grow]}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="radio"
        accessibilityState={{ checked: isWorn, disabled: isDisabled }}
        disabled={isDisabled}
        onHoverIn={lift(LIFT_SCALE)}
        onHoverOut={lift(1)}
        onPress={onPress}
        onPressIn={lift(LIFT_SCALE)}
        onPressOut={lift(1)}
        style={[
          styles.tile,
          isWorn && styles.worn,
          isDisabled && styles.busy,
          { height: width / TILE_ASPECT },
        ]}
      >
        {children}
        {isWorn && <WornBadge text={ARTIST_COPY.backgroundWorn} />}
      </Pressable>
    </Animated.View>
  )
}

type PickerViewProps = {
  options: readonly ArtistBackgroundOption[]
  chosen: string | null
  artistId: number
  session: WrenSession
  // Whether a choice is being saved.
  isChoosing: boolean
  onChoose: (key: string | null) => void
}

/**
 * Every option, and the default photo first, in a grid; the one worn is marked. With no other
 * picture the default stays, so an owner can always go back to it.
 */
function ReadyView({ options, chosen, artistId, session, isChoosing, onChoose }: PickerViewProps) {
  const styles = useStyles()
  const { grid } = usePickerStyles()
  const { colors } = useWrenTheme()
  const { artistBackgroundOf } = useCovers(session)
  const width = usePickerTileWidth()
  return (
    <>
      <View style={grid}>
        <BackgroundTile
          isDisabled={isChoosing}
          isWorn={chosen === null}
          label={ARTIST_COPY.backgroundDefault}
          onPress={() => onChoose(null)}
          width={width}
        >
          <View style={styles.plain}>
            <WrenIcon color={colors.text2} name={WREN_ICONS.artist} size={SIZE.smallIcon} />
            <Text style={styles.defaultLabel}>{ARTIST_COPY.backgroundDefault}</Text>
          </View>
        </BackgroundTile>
        {options.map(({ key, kind }, at) => {
          const picture = artistBackgroundOf({ artistId, key })
          return (
            <BackgroundTile
              isDisabled={isChoosing}
              isWorn={chosen === key}
              key={key}
              label={ARTIST_COPY.backgroundOption({ kind, position: at + 1 })}
              onPress={() => onChoose(key)}
              width={width}
            >
              {picture !== null && (
                <Image
                  accessibilityIgnoresInvertColors
                  resizeMode="cover"
                  source={picture}
                  style={StyleSheet.absoluteFill}
                />
              )}
            </BackgroundTile>
          )
        })}
      </View>
      {options.length === 0 && <PickerMessage text={ARTIST_COPY.backgroundEmpty} />}
    </>
  )
}

// The options are on their way.
function LoadingView() {
  return <PickerLoading text={ARTIST_COPY.backgroundLoading} />
}

// The server did not answer; opening the sheet again asks again.
function FailedView() {
  return <PickerMessage text={ARTIST_COPY.backgroundFailed} />
}

const PICKER_VIEWS = {
  [PICKER_STATES.loading]: LoadingView,
  [PICKER_STATES.failed]: FailedView,
  [PICKER_STATES.ready]: ReadyView,
} as const satisfies Record<PickerState, ComponentType<PickerViewProps>>

type BackgroundPickerProps = { session: WrenSession; artistId: number; onDone: () => void }

// The options, asked for only while the sheet is up, and the choice sent when one is pressed.
function BackgroundPicker({ session, artistId, onDone }: BackgroundPickerProps) {
  const backgrounds = useQuery(session.queries.artistBackgroundsQuery(artistId))
  const choose = useChooseArtistBackground({
    api: session.api,
    artistId,
    onChosen: onDone,
    onFailure: toastFailure,
  })
  const PickerView = PICKER_VIEWS[backgrounds.status]
  return (
    <PickerBody note={ARTIST_COPY.backgroundNote}>
      <PickerView
        artistId={artistId}
        chosen={backgrounds.data?.chosen ?? null}
        isChoosing={choose.isPending}
        onChoose={(key) => choose.mutate(key)}
        options={backgrounds.data?.options ?? []}
        session={session}
      />
    </PickerBody>
  )
}

type EditBackgroundSheetProps = {
  session: WrenSession
  artistId: number
  // Whose background it is, under the sheet's title.
  artistName: string
  isOpen: boolean
  onClose: () => void
}

// The owner's sheet of pictures to put behind an artist's name; choosing one sets it and closes the sheet.
export function EditBackgroundSheet({
  session,
  artistId,
  artistName,
  isOpen,
  onClose,
}: EditBackgroundSheetProps) {
  return (
    <BottomSheet
      head={{ title: ARTIST_COPY.backgroundTitle, subtitle: artistName }}
      isOpen={isOpen}
      onClose={onClose}
    >
      <BackgroundPicker artistId={artistId} onDone={onClose} session={session} />
    </BottomSheet>
  )
}

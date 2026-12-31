import { useEffect, useRef, useState } from 'react'
import { Animated, Image, StyleSheet, View, useWindowDimensions } from 'react-native'

import { useEased } from '@/layouts/useEased'
import type { Picture } from '@/queries/cards'
import { useGridFocus } from '@/stores/gridFocus'
import { themedStyles } from '@/theme/useTheme'

// How long the remote rests on a card before the page takes its colours, so moving along a row reads no pictures.
const REST_MS = 300

const FADE_MS = 700

/**
 * The picture is decoded and blurred at a fraction of the screen's size and drawn back up to it:
 * blurred past any detail, it looks the same and costs a TV box a small part of the work.
 */
const SHRINK = 10

const BLUR = 8

type Layer = { count: number; picture: Picture }

type FadingPictureProps = { picture: Picture }

const FadingPicture = ({ picture }: FadingPictureProps) => {
  const screen = useWindowDimensions()
  const styles = useStyles()
  const [opacity] = useState(() => new Animated.Value(0))
  useEased({ value: opacity, toValue: 1, duration: FADE_MS })
  const size = { width: screen.width / SHRINK, height: screen.height / SHRINK }
  return (
    <Animated.View style={[styles.layer, { opacity }]}>
      <Image
        blurRadius={BLUR}
        resizeMethod="resize"
        resizeMode="cover"
        source={picture}
        style={[size, { transform: [{ scale: SHRINK }] }]}
      />
    </Animated.View>
  )
}

// The picture of the card the remote rests on, and the one before it, which it fades in over.
const useRestingPictures = (): readonly Layer[] => {
  const picture = useGridFocus((state) => state.card?.picture ?? null)
  const [layers, setLayers] = useState<readonly Layer[]>([])
  const latest = useRef(picture)
  useEffect(() => {
    latest.current = picture
  })
  const uri = picture?.uri ?? null
  useEffect(() => {
    if (uri === null) return undefined
    const resting = setTimeout(() => {
      const next = latest.current
      if (next === null) return
      setLayers((was) => {
        const top = was.at(-1)
        if ((top?.picture.uri ?? null) === next.uri) return was
        return [...was.slice(-1), { count: (top?.count ?? 0) + 1, picture: next }]
      })
    }, REST_MS)
    return () => clearTimeout(resting)
  }, [uri])
  return layers
}

/**
 * Behind a TV's grid, the picture of the card the remote is on, blurred to its colours and dimmed
 * so the words over it read as they do on the plain ground.
 */
export const GridBackdrop = () => {
  const styles = useStyles()
  const layers = useRestingPictures()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.backdrop}
    >
      {layers.map(({ count, picture }) => (
        <FadingPicture key={count} picture={picture} />
      ))}
      <View style={styles.shade} />
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
    layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    shade: { ...StyleSheet.absoluteFill, backgroundColor: colours.ground, opacity: 0.8 },
  }),
)

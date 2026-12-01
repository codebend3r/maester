import type { ComponentType } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import { Image, StyleSheet, View } from 'react-native'

import type { ItemHero, PersonCard } from '@/queries/itemPage'
import { PICTURE_STATES, type PictureState, pictureStateOf } from '@/layouts/Card'
import { TITLE_LOOKS, type TitleLook, titleLookOf } from '@/layouts/itemKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TitleArt } from '@/layouts/TitleArt'

/** The styles the shared parts of an item's page wear, at each layout's own scale. */
export type ItemPartStyles = {
  heading: StyleProp<TextStyle>
  title: StyleProp<TextStyle>
  initials: StyleProp<TextStyle>
  progress: StyleProp<ViewStyle>
  track: StyleProp<ViewStyle>
  fill: StyleProp<ViewStyle>
  progressLabel: StyleProp<TextStyle>
}

type HeadingProps = { title: string }

type HeroTitleProps = { hero: ItemHero; maxWidth: number }

type HeroTitleWordsProps = HeroTitleProps

type HeroTitleArtProps = HeroTitleProps

type ProgressLineProps = { progress: NonNullable<ItemHero['progress']> }

type PersonProps = { person: PersonCard }

/** A person's photo, filling its circle; none where they have none. */
const PersonPicture = ({ person }: PersonProps) =>
  person.picture !== null && (
    <Image resizeMode="cover" source={person.picture} style={StyleSheet.absoluteFill} />
  )

type ItemPartsForProps = {
  /** The layout's styles for the parts, in the theme worn now. */
  useStyles: () => ItemPartStyles
  /** How tall the item's own title art stands in the title's place. */
  logoHeight: number
}

/**
 * The parts an item's page draws the same on a TV and under the thumb: a row's heading, the
 * title as the item's art or in type, the line of where playback stopped, and a person's photo
 * or initials. Each layout hands its own styles, as `lockKitFor`'s callers do.
 */
export const itemPartsFor = ({ useStyles, logoHeight }: ItemPartsForProps) => {
  const Heading = ({ title }: HeadingProps) => {
    const styles = useStyles()
    return (
      <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
    )
  }

  const HeroTitleWords = ({ hero }: HeroTitleWordsProps) => {
    const styles = useStyles()
    return (
      <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
        {hero.title}
      </Text>
    )
  }

  /** The title as the item's own title art, said as a header. */
  const HeroTitleArt = ({ hero, maxWidth }: HeroTitleArtProps) => {
    const styles = useStyles()
    return (
      <View accessibilityLabel={hero.title} accessibilityRole="header" accessible>
        <TitleArt
          height={logoHeight}
          logo={hero.logo?.picture ?? null}
          maxWidth={maxWidth}
          name={hero.title}
          textStyle={styles.title}
        />
      </View>
    )
  }

  const HERO_TITLES = {
    [TITLE_LOOKS.art]: HeroTitleArt,
    [TITLE_LOOKS.words]: HeroTitleWords,
  } as const satisfies Record<TitleLook, ComponentType<HeroTitleProps>>

  /** The title as the item's own art where it has one, else in type. */
  const HeroTitle = ({ hero, maxWidth }: HeroTitleProps) => {
    const Title = HERO_TITLES[titleLookOf(hero.logo)]
    return <Title hero={hero} maxWidth={maxWidth} />
  }

  /** Where playback stopped, or how much is watched, as a line with its words. */
  const ProgressLine = ({ progress }: ProgressLineProps) => {
    const styles = useStyles()
    return (
      <View style={styles.progress}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress.fraction * 100}%` }]} />
        </View>
        <Text style={styles.progressLabel}>{progress.label}</Text>
      </View>
    )
  }

  const PersonInitials = ({ person }: PersonProps) => {
    const styles = useStyles()
    return (
      <Text variant={TEXT_VARIANTS.display} style={styles.initials}>
        {person.initials}
      </Text>
    )
  }

  const PERSON_PHOTOS = {
    [PICTURE_STATES.shown]: PersonPicture,
    [PICTURE_STATES.missing]: PersonInitials,
  } as const satisfies Record<PictureState, ComponentType<PersonProps>>

  /** A person's photo, else their initials. */
  const PersonPhoto = ({ person }: PersonProps) => {
    const Photo = PERSON_PHOTOS[pictureStateOf(person.picture)]
    return <Photo person={person} />
  }

  return { Heading, HeroTitle, ProgressLine, PersonPhoto }
}

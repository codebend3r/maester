import {
  ITEM_IMAGE_KINDS,
  STUDIO_ART_KINDS,
  type StudioArt as Art,
  type StudioTitles,
  studioArt,
} from '@raven/core'
import type { ComponentProps, ComponentType } from 'react'
import { itemPicture } from '@/lib/itemPicture'
import styles from '@/pages/StudioPage/StudioArt.module.scss'

type PicturesProps = Pick<Art, 'pictures'>

type ArtPictureProps = {
  picture: Art['pictures'][number]
  kind: Parameters<typeof itemPicture>[0]['kind']
  sizes: string
  className?: string
  fetchPriority?: ComponentProps<'img'>['fetchPriority']
}

// One title's picture of `kind`, at every width it comes in.
const ArtPicture = ({ picture: { id, version }, kind, ...image }: ArtPictureProps) => {
  const { url, srcSet } = itemPicture({ id, kind, version })
  return (
    <img {...image} src={url ?? undefined} srcSet={srcSet ?? undefined} alt="" decoding="async" />
  )
}

// The backdrop covers the hero, which is as wide as the screen and 44rem tall at the most.
const BACKDROP_SIZES = 'max(100vw, 78.3rem)'

const BackdropArt = ({ pictures }: PicturesProps) =>
  pictures.map((picture) => (
    <ArtPicture
      key={picture.id}
      className={styles.backdrop}
      picture={picture}
      kind={ITEM_IMAGE_KINDS.backdrop}
      sizes={BACKDROP_SIZES}
      fetchPriority="high"
    />
  ))

/**
 * How wide each of `count` posters is drawn, at the most: it covers its panel, an even share of the
 * screen as tall as the hero (44rem), so in a narrow panel its height sets its width.
 */
const panelSizes = (count: number): string => `max(${Math.ceil(100 / count)}vw, 29.4rem)`

const PostersArt = ({ pictures }: PicturesProps) => (
  <span className={styles.posters}>
    {pictures.map((picture) => (
      <ArtPicture
        key={picture.id}
        className={styles.poster}
        picture={picture}
        kind={ITEM_IMAGE_KINDS.poster}
        sizes={panelSizes(pictures.length)}
      />
    ))}
  </span>
)

const ART_VIEWS = {
  [STUDIO_ART_KINDS.backdrop]: BackdropArt,
  [STUDIO_ART_KINDS.posters]: PostersArt,
} as const satisfies Record<Art['kind'], ComponentType<PicturesProps>>

type StudioArtProps = { titles: StudioTitles }

// What stands behind a studio's logo, fading into its ground: a title's backdrop, or a few posters side by side.
export const StudioArt = ({ titles }: StudioArtProps) => {
  const { kind, pictures } = studioArt(titles)
  const Pictures = ART_VIEWS[kind]
  return (
    <div className={styles.art} aria-hidden="true">
      <Pictures pictures={pictures} />
    </div>
  )
}

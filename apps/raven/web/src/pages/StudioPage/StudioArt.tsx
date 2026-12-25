import {
  ITEM_IMAGE_KINDS,
  STUDIO_ART_KINDS,
  type StudioArt as Art,
  type StudioTitles,
  studioArt,
} from '@raven/core'
import type { ComponentType } from 'react'
import { api } from '@/lib/api'
import { itemPicture } from '@/lib/itemPicture'
import styles from '@/pages/StudioPage/StudioArt.module.scss'

type PicturesProps = Pick<Art, 'pictures'>

const BackdropArt = ({ pictures }: PicturesProps) =>
  pictures.map(({ id, version }) => {
    const { url, srcSet } = itemPicture({ id, kind: ITEM_IMAGE_KINDS.backdrop, version })
    return (
      <img
        key={id}
        className={styles.backdrop}
        src={url ?? undefined}
        srcSet={srcSet ?? undefined}
        sizes="100vw"
        alt=""
        decoding="async"
        fetchPriority="high"
      />
    )
  })

const PostersArt = ({ pictures }: PicturesProps) => (
  <span className={styles.posters}>
    {pictures.map(({ id, version }) => (
      <img
        key={id}
        className={styles.poster}
        src={api.itemImageUrl({ id, kind: ITEM_IMAGE_KINDS.poster, version }) ?? undefined}
        alt=""
        decoding="async"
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

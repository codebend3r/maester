import {
  type HeaderCredit,
  type Rating,
  type SlideshowMotion,
  type watchLink,
  ITEM_IMAGE_KINDS,
  personWorkPath,
} from '@raven/core'
import { type ComponentType, Fragment, type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, FactText, classNames } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { type BackFallback, BackButton } from '@/components/BackButton/BackButton'
import { PictureEditButton } from '@/components/PictureEditButton/PictureEditButton'
import { LogoImage } from '@/components/LogoImage/LogoImage'
import { RatingPanel } from '@/components/RatingPanel/RatingPanel'
import { Bone } from '@/components/Skeleton/Skeleton'
import { type StatusMark, StatusPanel } from '@/components/StatusPanel/StatusPanel'
import { type Slide, Slideshow } from '@/components/Slideshow/Slideshow'
import { type ItemPicture, itemPicture } from '@/lib/itemPicture'
import { percentOf } from '@/lib/percent'
import { useStudioBehind } from '@/lib/studioVisit'
import { ITEM_HEADER_COPY } from '@/components/ItemHeader/copy'
import styles from '@/components/ItemHeader/ItemHeader.module.scss'

// What sits beside the title: a poster, an episode's still, or no picture at all.
export const PICTURE_SHAPES = { poster: 'poster', still: 'still', none: 'none' } as const

type PictureShape = (typeof PICTURE_SHAPES)[keyof typeof PICTURE_SHAPES]

/**
 * The picture beside the title: a poster, or an episode's still, and the video it plays if it
 * plays one. With no `url` yet, the title's first letter stands in.
 */
type HeaderPicture = ItemPicture & {
  shape: Exclude<PictureShape, typeof PICTURE_SHAPES.none>
  play?: ReturnType<typeof watchLink> & { label: string }
  // Opens Edit images from an edit mark over the picture, shown on hover; left out where the viewer cannot manage.
  onEdit?: () => void
  // How far through its video the viewer is, 0 to 1, as a line along the picture's foot; left out for none.
  progress?: number
  // A check in the picture's top corner, once its video is watched.
  isWatched?: boolean
}

export const HEADER_BACKDROP_TYPES = { picture: 'picture', slideshow: 'slideshow' } as const

// What fades into the page behind the header: one picture, or several in turn.
export type HeaderBackdrop =
  | { type: typeof HEADER_BACKDROP_TYPES.picture; url: string; srcSet: string | null }
  | {
      type: typeof HEADER_BACKDROP_TYPES.slideshow
      slides: readonly Slide[]
      motion: SlideshowMotion
    }

// How far through the item the viewer is, 0 to 1, and the words for it: "2 of 3 watched", "23m left".
type HeaderProgress = { fraction: number; label: string }

// A page's one picture behind its header, or none while it has none.
export const pictureBackdrop = ({ url, srcSet }: ItemPicture): HeaderBackdrop | null =>
  url == null ? null : { type: HEADER_BACKDROP_TYPES.picture, url, srcSet }

type ItemBackdropProps = Omit<Parameters<typeof itemPicture>[0], 'kind'>

/**
 * An item's own backdrop behind its header, at each width it comes in so a
 * phone fetches one no wider than its screen and a large screen one that
 * fills it; none while it has none.
 */
export const itemBackdrop = ({ id, version }: ItemBackdropProps): HeaderBackdrop | null =>
  pictureBackdrop(itemPicture({ id, kind: ITEM_IMAGE_KINDS.backdrop, version }))

type BackdropType = HeaderBackdrop['type']

type BackdropOf<Type extends BackdropType> = Extract<HeaderBackdrop, { type: Type }>

type BackdropViewProps<Type extends BackdropType> = { backdrop: BackdropOf<Type> }

type PictureBackdropProps = BackdropViewProps<typeof HEADER_BACKDROP_TYPES.picture>

/**
 * The backdrop covers a box as wide as the screen and `--backdrop-height` tall. Where the screen is
 * narrower than 16:9 at that height, as a phone's is, the height sets how wide the picture is drawn.
 */
export const ITEM_BACKDROP_SIZES =
  '(max-width: 48rem) max(100vw, 57.8rem), (max-width: 64rem) max(100vw, 68.9rem), max(100vw, 80rem)'

// The page's largest picture, so it is fetched ahead of what lazy lists ask for.
const PictureBackdrop = ({ backdrop }: PictureBackdropProps) => (
  <img
    className={styles.backdropPicture}
    src={backdrop.url}
    srcSet={backdrop.srcSet ?? undefined}
    sizes={backdrop.srcSet == null ? undefined : ITEM_BACKDROP_SIZES}
    alt=""
    decoding="async"
    fetchPriority="high"
  />
)

type SlideshowBackdropProps = BackdropViewProps<typeof HEADER_BACKDROP_TYPES.slideshow>

const SlideshowBackdrop = ({ backdrop }: SlideshowBackdropProps) => (
  <Slideshow
    className={styles.backdropPicture}
    slides={backdrop.slides}
    motion={backdrop.motion}
    sizes={ITEM_BACKDROP_SIZES}
  />
)

// Each backdrop type's view props, or only `Types`' for a builder generic over the type.
type BackdropViewsProps<Types extends BackdropType = BackdropType> = {
  [Type in Types]: BackdropViewProps<Type>
}

const BACKDROP_VIEWS = {
  [HEADER_BACKDROP_TYPES.picture]: PictureBackdrop,
  [HEADER_BACKDROP_TYPES.slideshow]: SlideshowBackdrop,
} as const satisfies ViewsOf<BackdropViewsProps>

type BackdropViewOfProps<Type extends BackdropType> = {
  backdrop: BackdropOf<Type> & { type: Type }
}

// The view for the backdrop's type, so each view is handed its own type of backdrop.
const backdropViewOf = <Type extends BackdropType>({
  backdrop,
}: BackdropViewOfProps<Type>): ViewOf<BackdropViewsProps<Type>, Type> => ({
  key: backdrop.type,
  props: { backdrop },
})

// The glow is blurred past any detail, so a narrow copy of the picture serves.
const GLOW_SIZES = '25vw'

// The picture's own colours, blurred, past the page's column on a wide screen.
const PictureGlow = ({ backdrop }: PictureBackdropProps) => (
  <img
    className={styles.glowPicture}
    src={backdrop.url}
    srcSet={backdrop.srcSet ?? undefined}
    sizes={backdrop.srcSet == null ? undefined : GLOW_SIZES}
    alt=""
    decoding="async"
  />
)

// A slideshow changes its picture on a timer of its own, which a second copy would not keep to.
const NoGlow = () => null

const GLOW_VIEWS = {
  [HEADER_BACKDROP_TYPES.picture]: PictureGlow,
  [HEADER_BACKDROP_TYPES.slideshow]: NoGlow,
} as const satisfies ViewsOf<BackdropViewsProps>

type BackdropProps = { backdrop: HeaderBackdrop }

/**
 * The picture behind the top of the page, as wide as the page's column and
 * faded into the night at its foot and its left, where the title reads.
 * On a screen wider than the column its colours, blurred, glow on to the
 * page's edges. Decorative, and it takes no clicks.
 */
const Backdrop = ({ backdrop }: BackdropProps) => (
  <>
    <div className={styles.glow} aria-hidden="true">
      <KeyedView<BackdropViewsProps> views={GLOW_VIEWS} view={backdropViewOf({ backdrop })} />
    </div>
    <div className={styles.backdrop} aria-hidden="true">
      <KeyedView<BackdropViewsProps> views={BACKDROP_VIEWS} view={backdropViewOf({ backdrop })} />
    </div>
  </>
)

// The content's columns for each kind of picture, or for none.
const LAYOUTS = {
  [PICTURE_SHAPES.poster]: classNames([styles.content, styles.withPicture]),
  [PICTURE_SHAPES.still]: classNames([styles.content, styles.withPicture, styles.withStill]),
  [PICTURE_SHAPES.none]: classNames([styles.content, styles.noPicture]),
} as const satisfies Record<PictureShape, string | undefined>

// Each picture's frame: a poster's, or the wider one of a still.
const PICTURES = {
  [PICTURE_SHAPES.poster]: styles.picture,
  [PICTURE_SHAPES.still]: classNames([styles.picture, styles.still]),
} as const satisfies Record<HeaderPicture['shape'], string | undefined>

// What fills a picture's frame: the picture itself, or the title's first letter while it has none.
const PICTURE_FILLS = { image: 'image', letter: 'letter' } as const

type PictureFill = (typeof PICTURE_FILLS)[keyof typeof PICTURE_FILLS]

// How wide each picture is laid out (`--poster-width`, `--still-width`).
export const PICTURE_SIZES = {
  [PICTURE_SHAPES.poster]:
    '(max-width: 40rem) 7rem, (max-width: 48rem) 9.375rem, (max-width: 64rem) 13.75rem, 17.5rem',
  [PICTURE_SHAPES.still]:
    '(max-width: 40rem) 11rem, (max-width: 48rem) 15rem, (max-width: 64rem) 20rem, 26.25rem',
} as const satisfies Record<HeaderPicture['shape'], string>

type FillProps = ItemPicture & { title: string; sizes: string }

type ImageFillProps = FillProps

const ImageFill = ({ url, srcSet, sizes }: ImageFillProps) => (
  <img
    src={url ?? undefined}
    srcSet={srcSet ?? undefined}
    sizes={srcSet === null ? undefined : sizes}
    alt=""
    decoding="async"
    fetchPriority="high"
  />
)

type LetterFillProps = FillProps

const LetterFill = ({ title }: LetterFillProps) => (
  <span className={styles.letter} aria-hidden="true">
    {title.slice(0, 1)}
  </span>
)

const FILL_VIEWS = {
  [PICTURE_FILLS.image]: ImageFill,
  [PICTURE_FILLS.letter]: LetterFill,
} as const satisfies Record<PictureFill, ComponentType<FillProps>>

// A fraction, 0 to 1, as a CSS width.
const widthOf = (fraction: number): string => `${percentOf(fraction)}%`

type PictureProps = { picture: HeaderPicture; title: string }

const Picture = ({ picture, title }: PictureProps) => {
  const className = PICTURES[picture.shape]
  const Fill = FILL_VIEWS[picture.url ? PICTURE_FILLS.image : PICTURE_FILLS.letter]
  const { play, onEdit, progress = 0, isWatched = false } = picture
  const content = (
    <>
      <Fill
        url={picture.url}
        srcSet={picture.srcSet}
        sizes={PICTURE_SIZES[picture.shape]}
        title={title}
      />
      {progress > 0 && (
        <span className={styles.pictureTrack} aria-hidden="true">
          <span className={styles.fill} style={{ width: widthOf(progress) }} />
        </span>
      )}
      {isWatched && (
        <span className={styles.watchedCorner} aria-hidden="true">
          <span className={styles.watchedMark}>
            <Icon name="check" size={14} />
          </span>
        </span>
      )}
    </>
  )
  const frame = (
    <>
      {!play && <div className={className}>{content}</div>}
      {play && <PlayablePicture play={play} className={className} content={content} />}
    </>
  )
  return (
    <>
      {!onEdit && frame}
      {onEdit && (
        <div className={styles.editablePicture}>
          {frame}
          <PictureEditButton title={title} onEdit={onEdit} className={styles.editPicture} />
        </div>
      )}
    </>
  )
}

type PlayablePictureProps = {
  play: NonNullable<HeaderPicture['play']>
  className: string | undefined
  content: ReactNode
}

// A picture that plays its video, a play mark in its corner.
const PlayablePicture = ({
  play: { label, ...link },
  className,
  content,
}: PlayablePictureProps) => (
  <Link {...link} className={`${className} ${styles.playable}`} aria-label={label} title={label}>
    {content}
    <span className={styles.playCorner} aria-hidden="true">
      <span className={styles.playMark}>
        <Icon name="play" size={22} />
      </span>
    </span>
  </Link>
)

type TitleArtProps = { title: string; logo: string | null }

/**
 * The title as its logo, else in display type. A logo that fails to load
 * falls back to the words. The shadow falls from a wrapper, so it follows
 * the logo as drawn, recoloured or not.
 */
const TitleArt = ({ title, logo }: TitleArtProps) => {
  const [hasFailed, setFailed] = useState(false)
  const art = hasFailed ? null : logo
  return (
    <>
      {!art && title}
      {art && (
        <span className={styles.logo}>
          <LogoImage
            className={styles.logoImage}
            src={art}
            alt={title}
            onError={() => setFailed(true)}
          />
        </span>
      )}
    </>
  )
}

type ProgressProps = { progress: HeaderProgress }

// A thin line of how far through it is, its words beside it.
const Progress = ({ progress }: ProgressProps) => (
  <p className={styles.progress}>
    <span className={styles.track} aria-hidden="true">
      <span className={styles.fill} style={{ width: widthOf(progress.fraction) }} />
    </span>
    <span className={styles.progressLabel}>{progress.label}</span>
  </p>
)

type DottedProps = { parts: readonly ReactNode[] }

/**
 * Parts of a line, a quiet dot between each, for a line of facts. A part
 * never breaks, and a line that wraps does so after a dot, so the next
 * starts flush. The line's own element sets its colour and size. The parts
 * are a fixed list in a fixed order, so their place keys them.
 */
export const Dotted = ({ parts }: DottedProps) =>
  parts.map((part, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- the parts are a fixed list, as above
    <Fragment key={index}>
      <span className={styles.part}>
        {part}
        {index < parts.length - 1 && (
          <span className={styles.dot} aria-hidden="true">
            {ITEM_HEADER_COPY.dot}
          </span>
        )}
      </span>
      <wbr />
    </Fragment>
  ))

const NO_EYEBROW: readonly ReactNode[] = []

const NO_CREDITS: readonly HeaderCredit[] = []

// How a header sits under the way back: as it falls, or pulled up close to it.
export const ITEM_HEADER_VARIANTS = { standard: 'standard', pulledUp: 'pulledUp' } as const

type ItemHeaderVariant = (typeof ITEM_HEADER_VARIANTS)[keyof typeof ITEM_HEADER_VARIANTS]

const VARIANTS = {
  [ITEM_HEADER_VARIANTS.standard]: undefined,
  [ITEM_HEADER_VARIANTS.pulledUp]: styles.pullUp,
} as const satisfies Record<ItemHeaderVariant, string | undefined>

const NO_STATUS: readonly StatusMark[] = []

type ItemHeaderProps = {
  titleId: string
  title: string
  // What the item is, above its title: "Show", a season's show, "Saga · 3 movies".
  eyebrow?: readonly ReactNode[]
  // "Directed by ...", "Created by ...".
  byline: string | null
  // A movie's director and writer, each a row of names that open the person's page.
  credits?: readonly HeaderCredit[]
  contentRating: string | null
  facts: readonly string[]
  ratings: readonly Rating[]
  // Left out for a page with no picture beside its title.
  picture?: HeaderPicture
  backdrop: HeaderBackdrop | null
  // The title as art, shown in its place: a movie's or show's logo.
  logo?: string | null
  // Where the page goes back to, over the backdrop's top corner.
  back: BackFallback
  // The library the item lives in, linked above its title; left out where the page has none.
  library?: BackFallback
  // A line of how far through the item the viewer is, where the page has one.
  progress?: HeaderProgress
  // How the header sits under the way back; a movie's or show's pulls its poster and title closer.
  variant?: ItemHeaderVariant
  /**
   * The page's own actions: Play, favourite, Watched, Select, and a movie's or
   * an episode's menu at the end. The more of them carry words, the sooner the
   * row breaks into cells.
   */
  children?: ReactNode
  // The viewer's own marks, beside the scores: their rating, Watched, Binge, favourite.
  status?: readonly StatusMark[]
  // The actions that change the item: the editors, Fix match, In hero, as quiet links under the rest.
  manage?: ReactNode
}

/**
 * The top of a movie, show, season, episode or saga page: the way back in
 * a glass pill, the backdrop running behind it to the page's edges and
 * fading into the night, then the picture (a poster, or an episode's still,
 * with a play button on it when it plays) beside what the item is (a small
 * line over the title), the title in display type or as its logo, who made
 * it, the content rating and facts, the scores, how far through it the
 * viewer is, and the page's actions: `children` first (Play, favourite,
 * Watched), then `manage` (the editors and the menu) on a row of their own.
 * On a narrow screen and on a phone, as in the phone app, a smaller picture
 * sits beside the title, who made it and the facts, with the scores, the
 * marks and the actions across the page under them. A picture whose video is
 * under way wears a line of how far along its foot, and a watched one a check.
 */
export const ItemHeader = ({
  titleId,
  title,
  eyebrow = NO_EYEBROW,
  byline,
  credits = NO_CREDITS,
  contentRating,
  facts,
  ratings,
  picture,
  backdrop,
  logo = null,
  back,
  library,
  progress,
  variant = ITEM_HEADER_VARIANTS.standard,
  children,
  status = NO_STATUS,
  manage,
}: ItemHeaderProps) => {
  const isFromStudio = useStudioBehind() !== null
  return (
    <header
      className={classNames([
        styles.hero,
        !!backdrop && styles.withBackdrop,
        !!library && !isFromStudio && styles.ledByLibrary,
        VARIANTS[variant],
      ])}
    >
      {backdrop && <Backdrop backdrop={backdrop} />}
      <div className={styles.top}>
        <BackButton fallback={back} />
      </div>
      <div className={LAYOUTS[picture?.shape ?? PICTURE_SHAPES.none]}>
        {picture && <Picture picture={picture} title={title} />}
        <div className={styles.details}>
          {(!!library || eyebrow.length > 0) && (
            <div className={styles.lead}>
              {library && (
                <Link to={library.to} className={styles.library}>
                  <Icon name="back" size={14} />
                  {library.label}
                </Link>
              )}
              {eyebrow.length > 0 && (
                <p className={styles.eyebrow}>
                  <Dotted parts={eyebrow} />
                </p>
              )}
            </div>
          )}
          <div className={styles.body}>
            <div className={styles.words}>
              <h1 id={titleId} className={styles.title}>
                <TitleArt key={logo ?? 'none'} title={title} logo={logo} />
              </h1>
              {byline && <p className={styles.byline}>{byline}</p>}
              {credits.length > 0 && (
                <dl className={styles.credits}>
                  {credits.map(({ job, people }) => (
                    <Fragment key={job}>
                      <dt className={styles.creditJob}>{ITEM_HEADER_COPY.credits[job]}</dt>
                      <dd className={styles.creditPeople}>
                        {people.map((person) => (
                          <Link
                            key={person.personId}
                            to={personWorkPath(person)}
                            className={styles.credit}
                          >
                            {person.name}
                          </Link>
                        ))}
                      </dd>
                    </Fragment>
                  ))}
                </dl>
              )}
              {(contentRating != null || facts.length > 0) && (
                // Words that wrap as text does, so long genres take a second line on a phone.
                <p className={styles.facts}>
                  {contentRating != null && (
                    <>
                      <span className={`${styles.part} ${styles.ratedPart}`}>
                        <span className={styles.rated}>
                          <span className="visually-hidden">{ITEM_HEADER_COPY.rated}</span>
                          {contentRating}
                        </span>
                      </span>
                      <wbr />
                    </>
                  )}
                  <Dotted
                    parts={facts.map((fact) => (
                      <FactText key={fact} fact={fact} />
                    ))}
                  />
                </p>
              )}
            </div>
            <div className={styles.more}>
              <div className={styles.panels}>
                <RatingPanel ratings={ratings} />
                <StatusPanel status={status} className={styles.marks} />
              </div>
              {progress && <Progress progress={progress} />}
              {(!!children || !!manage) && (
                <div className={styles.actions}>
                  {!!children && <div className={styles.group}>{children}</div>}
                  {!!manage && (
                    <div
                      className={`${styles.group} ${styles.manage}`}
                      data-label={ITEM_HEADER_COPY.admin}
                    >
                      {manage}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}

type ItemHeaderSkeletonProps = { picture: PictureShape }

/**
 * The header while its item is on its way, laid out as the header itself:
 * the way back, its picture's place, then lines for the title, the byline
 * and facts, and the buttons.
 */
export const ItemHeaderSkeleton = ({ picture }: ItemHeaderSkeletonProps) => (
  <div className={styles.hero}>
    <div className={styles.top}>
      <Bone shape="button" />
    </div>
    <div className={LAYOUTS[picture]}>
      {picture !== PICTURE_SHAPES.none && (
        <span className={PICTURES[picture]}>
          <Bone shape="fill" />
        </span>
      )}
      <div className={styles.details}>
        <div className={styles.body}>
          <Bone shape="hero" width="most" />
          <Bone shape="text" width="half" />
          <Bone shape="small" width="short" />
          <span className={styles.group}>
            <Bone shape="button" />
            <Bone shape="button" />
          </span>
        </div>
      </div>
    </div>
  </div>
)

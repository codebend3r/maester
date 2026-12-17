import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type ChoosableImageKind,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  type ImageChoice,
  type ImageOption,
  type ItemDetails,
  LANGUAGE_FALLBACKS,
  type Library,
  type MediaItem,
  type PictureItemType,
  CHOOSABLE_KINDS_OF,
  cardTitle,
  languageName,
  versionFacts,
} from '@raven/core'
import { type ComponentType, type PointerEvent, type ReactNode, useId, useState } from 'react'
import { WordFact } from '@raven/ui'
import { LogoImage } from '@/components/LogoImage/LogoImage'
import { RavenLoader } from '@/components/RavenLoader/RavenLoader'
import { Tabs } from '@/components/Tabs/Tabs'
import { api } from '@/lib/api'
import { EDITED_PARTS, afterItemEdited } from '@raven/ui/headless'
import { itemImagesQuery, ravenQueries } from '@/lib/queries'
import { IMAGE_EDITOR_COPY } from '@/components/ImageEditor/copy'
import styles from '@/components/ImageEditor/ImageEditor.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

const KIND_LABELS: Record<ChoosableImageKind, string> = IMAGE_EDITOR_COPY.kinds

// What a picture is, for its label: where it comes from, its size and its language.
const describe = (option: ImageOption): string =>
  [
    option.source === IMAGE_SOURCES.local ? IMAGE_EDITOR_COPY.besideFiles : COMMON_COPY.tmdb,
    option.width != null && option.height != null
      ? IMAGE_EDITOR_COPY.size({ width: option.width, height: option.height })
      : null,
    option.source === IMAGE_SOURCES.local
      ? null
      : (languageName({ tag: option.language, fallback: LANGUAGE_FALLBACKS.original }) ??
        IMAGE_EDITOR_COPY.noText),
  ]
    .filter((part): part is string => part != null)
    .join(COMMON_COPY.listSeparator)

const choiceOf = (option: ImageOption): ImageChoice =>
  option.source === IMAGE_SOURCES.local
    ? { source: IMAGE_SOURCES.local }
    : { source: IMAGE_SOURCES.tmdb, ref: option.ref }

const GRIDS: Record<ChoosableImageKind, string | undefined> = {
  [ITEM_IMAGE_KINDS.poster]: styles.posters,
  [ITEM_IMAGE_KINDS.backdrop]: styles.backdrops,
  [ITEM_IMAGE_KINDS.logo]: styles.logos,
}

// A logo is drawn by its own component, so it can be recoloured; the rest are plain pictures.
const OPTION_PICTURES = { logo: 'logo', plain: 'plain' } as const

type OptionPicture = (typeof OPTION_PICTURES)[keyof typeof OPTION_PICTURES]

type OptionImageProps = { src: string }

type LogoOptionProps = OptionImageProps

const LogoOption = ({ src }: LogoOptionProps) => <LogoImage src={src} alt="" loading="lazy" />

type PlainOptionProps = OptionImageProps

const PlainOption = ({ src }: PlainOptionProps) => (
  <img src={src} alt="" loading="lazy" decoding="async" />
)

const OPTION_PICTURE_VIEWS = {
  [OPTION_PICTURES.logo]: LogoOption,
  [OPTION_PICTURES.plain]: PlainOption,
} as const satisfies Record<OptionPicture, ComponentType<OptionImageProps>>

type OptionsProps = {
  itemId: number
  // A file on the split card whose poster is being chosen; undefined for the title's pictures.
  file: number | undefined
  kind: ChoosableImageKind
  options: readonly ImageOption[]
  busy: boolean
  onChoose: (option: ImageOption) => void
}

// A tab with no pictures to pick from, or the pictures to pick from.
const OPTION_LISTS = { empty: 'empty', listed: 'listed' } as const

type OptionList = (typeof OPTION_LISTS)[keyof typeof OPTION_LISTS]

type NoOptionsProps = OptionsProps

const NoOptions = ({ kind }: NoOptionsProps) => (
  <p className={styles.hint}>{IMAGE_EDITOR_COPY.noOptions(kind)}</p>
)

// Which side of the grid a picture sits against, along one axis: where it grows from.
const ZOOM_EDGES = { start: 'start', center: 'center', end: 'end' } as const

type ZoomEdge = (typeof ZOOM_EDGES)[keyof typeof ZOOM_EDGES]

// Where a hovered picture grows from, so at twice its size it stays inside its grid.
type ZoomOrigin = { x: ZoomEdge; y: ZoomEdge }

// A pixel or two of rounding still counts as touching the grid's edge.
const EDGE_SLACK = 2

type EdgeOfProps = { start: number; end: number; gridStart: number; gridEnd: number }

/**
 * A picture against the grid's start grows away from it, one against its end
 * grows back from it, and one with neighbours on both sides grows from its
 * middle, half its size into each, which the gap and a neighbour make room for.
 */
const edgeOf = ({ start, end, gridStart, gridEnd }: EdgeOfProps): ZoomEdge => {
  if (start - gridStart <= EDGE_SLACK) return ZOOM_EDGES.start
  if (gridEnd - end <= EDGE_SLACK) return ZOOM_EDGES.end
  return ZOOM_EDGES.center
}

// Where `item` grows from in `grid`, read off where each sits on the screen.
const zoomOriginOf = (item: Element): ZoomOrigin | null => {
  const grid = item.parentElement?.getBoundingClientRect() ?? null
  if (grid === null) return null
  const own = item.getBoundingClientRect()
  return {
    x: edgeOf({ start: own.left, end: own.right, gridStart: grid.left, gridEnd: grid.right }),
    y: edgeOf({ start: own.top, end: own.bottom, gridStart: grid.top, gridEnd: grid.bottom }),
  }
}

type ZoomableOptionProps = {
  option: ImageOption
  // What kind of picture it is, as its label names it.
  kindLabel: string
  isDisabled: boolean
  onChoose: () => void
  children: ReactNode
}

/**
 * One picture of the grid. It keeps where it grew from, so it shrinks back
 * the same way after the pointer leaves.
 */
const ZoomableOption = ({
  option,
  kindLabel,
  isDisabled,
  onChoose,
  children,
}: ZoomableOptionProps) => {
  const [origin, setOrigin] = useState<ZoomOrigin | null>(null)
  const description = describe(option)
  const aim = (event: PointerEvent<HTMLLIElement>) =>
    setOrigin(zoomOriginOf(event.currentTarget) ?? origin)
  return (
    <li
      className={styles.zoomable}
      data-zoom-x={origin?.x ?? ZOOM_EDGES.center}
      data-zoom-y={origin?.y ?? ZOOM_EDGES.center}
      onPointerEnter={aim}
    >
      <button
        type="button"
        className={styles.option}
        aria-pressed={option.current}
        aria-label={IMAGE_EDITOR_COPY.optionLabel({ kind: kindLabel, description })}
        disabled={isDisabled}
        onClick={onChoose}
      >
        {children}
        <span className={styles.caption}>{description}</span>
      </button>
    </li>
  )
}

type OptionGridProps = OptionsProps

const OptionGrid = ({ itemId, file, kind, options, busy, onChoose }: OptionGridProps) => {
  const Picture =
    OPTION_PICTURE_VIEWS[
      kind === ITEM_IMAGE_KINDS.logo ? OPTION_PICTURES.logo : OPTION_PICTURES.plain
    ]
  return (
    <ul className={GRIDS[kind]}>
      {options.map((option) => (
        <ZoomableOption
          key={`${option.source}:${option.ref}`}
          option={option}
          kindLabel={KIND_LABELS[kind]}
          isDisabled={busy || option.current}
          onChoose={() => onChoose(option)}
        >
          <Picture src={api.imageOptionUrl({ id: itemId, kind, option, file })} />
        </ZoomableOption>
      ))}
    </ul>
  )
}

const OPTION_LIST_VIEWS = {
  [OPTION_LISTS.empty]: NoOptions,
  [OPTION_LISTS.listed]: OptionGrid,
} as const satisfies Record<OptionList, ComponentType<OptionsProps>>

// One tab's pictures to pick from.
const Options = (props: OptionsProps) => {
  const List =
    OPTION_LIST_VIEWS[props.options.length === 0 ? OPTION_LISTS.empty : OPTION_LISTS.listed]
  return <List {...props} />
}

type ImageEditorProps = {
  details: ItemDetails
  libraries: readonly Library[]
  // The library the editor was opened from, whose pictures it starts on; null for none.
  libraryId: number | null
  // A show's or season's pictures are its own; there are no linked files to list.
  itemKind?: PictureItemType
  // The file the editor was opened from; on a split card, it edits that card's cover.
  card?: MediaItem
}

// The split card whose cover is chosen: a file on it, which names it to the server, the card its files share, and its title.
type CardFocus = { file: number; card: string; title: string }

type CardFocusOfProps = { card: MediaItem | undefined; libraryId: number }

// The card a cover is chosen for: the split card the editor was opened from while its library is the one shown, else none, for the title's pictures.
const cardFocusOf = ({ card, libraryId }: CardFocusOfProps): CardFocus | null => {
  if (card === undefined || card.card === null || card.libraryId !== libraryId) return null
  return { file: card.id, card: card.card, title: cardTitle(card).title }
}

type LibraryImagesProps = {
  details: ItemDetails
  itemKind: PictureItemType
  // The split card whose cover is being chosen, in this library; null for the title's pictures.
  focus: CardFocus | null
  // The library whose cards' pictures are being chosen.
  libraryId: number
  // Every library holding the title that the viewer sees, to pick among.
  holders: readonly number[]
  onPick: (libraryId: number) => void
  libraryName: (libraryId: number) => string | null
}

// Edit images for one library: which library, its files of this movie, and the pictures to choose from.
const LibraryImages = ({
  details,
  itemKind,
  focus,
  libraryId,
  holders,
  onPick,
  libraryName,
}: LibraryImagesProps) => {
  const ids = { versions: useId(), library: useId() }
  const [tab, setTab] = useState<ChoosableImageKind>(ITEM_IMAGE_KINDS.poster)
  const queryClient = useQueryClient()
  const file = focus === null ? undefined : focus.file
  const options = useQuery(itemImagesQuery({ id: details.id, libraryId, file }))
  type ChooseMutationFnProps = { kind: ChoosableImageKind; option: ImageOption }

  const choose = useMutation({
    mutationFn: ({ kind, option }: ChooseMutationFnProps) =>
      api.chooseItemImage({ id: details.id, kind, libraryId, file, choice: choiceOf(option) }),
    onSuccess: (updated) =>
      afterItemEdited({ queryClient, queries: ravenQueries, updated, part: EDITED_PARTS.images }),
  })
  // A split card's cover is shared by the files on that card alone.
  const shownVersions = details.versions.filter(
    (version) => version.libraryId === libraryId && (focus === null || version.card === focus.card),
  )

  return (
    <>
      {holders.length > 1 && (
        <div className={styles.library}>
          <label htmlFor={ids.library}>{IMAGE_EDITOR_COPY.picturesFor}</label>
          <select
            id={ids.library}
            value={libraryId}
            onChange={(event) => {
              const chosen = holders.find((holder) => String(holder) === event.target.value)
              if (chosen != null) onPick(chosen)
            }}
          >
            {holders.map((holder) => (
              <option key={holder} value={holder}>
                {libraryName(holder) ?? IMAGE_EDITOR_COPY.library(holder)}
              </option>
            ))}
          </select>
          <p className={styles.hint}>{IMAGE_EDITOR_COPY.ownPictures}</p>
        </div>
      )}

      {focus !== null && <p className={styles.hint}>{IMAGE_EDITOR_COPY.cardCover(focus.title)}</p>}

      {itemKind === ITEM_TYPES.movie && shownVersions.length > 0 && (
        <section className={styles.group} aria-labelledby={ids.versions}>
          <h3 id={ids.versions} className={styles.groupHeading}>
            {shownVersions.length === 1
              ? IMAGE_EDITOR_COPY.thisFile
              : IMAGE_EDITOR_COPY.linkedFiles}
          </h3>
          <p className={styles.hint}>
            {shownVersions.length === 1
              ? IMAGE_EDITOR_COPY.thisFileHint
              : IMAGE_EDITOR_COPY.linkedFilesHint}
          </p>
          <ul className={styles.versions}>
            {shownVersions.map((version) => {
              const edition = version.edition ?? IMAGE_EDITOR_COPY.standardEdition
              const library = libraryName(version.libraryId)
              return (
                <li key={version.id} className={styles.version}>
                  <span className={styles.facts}>
                    {edition !== '' && <span>{edition}</span>}
                    {versionFacts(version).map((fact) => (
                      <span key={fact}>
                        <WordFact fact={fact} />
                      </span>
                    ))}
                    {library != null && <span>{library}</span>}
                  </span>
                  <span className={styles.file}>{version.fileName}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {options.isError && <Alert tone={ALERT_TONES.icon}>{options.error.message}</Alert>}
      {choose.isError && (
        <Alert tone={ALERT_TONES.icon}>
          <span>{IMAGE_EDITOR_COPY.couldNotChange(choose.error.message)}</span>
        </Alert>
      )}
      {options.isPending && !options.isError && (
        <div className={styles.loading}>
          <RavenLoader label={IMAGE_EDITOR_COPY.asking} />
        </div>
      )}
      {options.data && (
        <section className={styles.group}>
          <Tabs
            label={IMAGE_EDITOR_COPY.pictures}
            tabs={CHOOSABLE_KINDS_OF[itemKind].map((kind) => ({
              value: kind,
              label: KIND_LABELS[kind],
              count: options.data[kind].length,
            }))}
            chosen={tab}
            onChoose={setTab}
          >
            <Options
              itemId={details.id}
              file={file}
              kind={tab}
              options={options.data[tab]}
              busy={choose.isPending}
              onChoose={(option) => choose.mutate({ kind: tab, option })}
            />
          </Tabs>
        </section>
      )}
    </>
  )
}

/**
 * Edit images, the body of its modal: every poster, backdrop and logo a movie
 * or show could show, the one its library shows marked, and that library's
 * files of this movie, since they share them. Each library holding the title
 * chooses its own, so a title held by several asks which one, starting on the
 * one it was opened from. Opened from a split movie's card, it chooses that
 * card's cover while its library is the one shown: the poster is the
 * card's alone, the backdrop and logo stay the title's. A choice takes at
 * once, so it has no Save; the modal's X closes it.
 */
export const ImageEditor = ({
  details,
  libraries,
  libraryId,
  itemKind = ITEM_TYPES.movie,
  card,
}: ImageEditorProps) => {
  const holders = details.libraryPictures.map((pictures) => pictures.libraryId)
  const [picked, setPicked] = useState<number | null>(null)
  const opened = libraryId != null && holders.includes(libraryId) ? libraryId : null
  const shownIn = picked ?? opened ?? holders[0] ?? null
  const libraryName = (id: number) => libraries.find((library) => library.id === id)?.name ?? null

  return (
    <>
      {shownIn == null && <p className={styles.hint}>{IMAGE_EDITOR_COPY.noLibrary}</p>}
      {shownIn != null && (
        <LibraryImages
          details={details}
          itemKind={itemKind}
          focus={cardFocusOf({ card, libraryId: shownIn })}
          libraryId={shownIn}
          holders={holders}
          onPick={setPicked}
          libraryName={libraryName}
        />
      )}
    </>
  )
}

import {
  type ChoosableImageKind,
  ITEM_IMAGE_KINDS,
  type ItemDetails,
  routeIdOf,
  routeState,
} from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf, useChooseItemImage } from '@raven/ui/headless'
import { messageOf } from '@shared/http'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { EditImagesLayout, Picker } from '@/layouts'
import { EDIT_IMAGES_COPY } from '@/layouts/imagesKit'
import { useGoBack } from '@/layouts/useGoBack'
import type { Pictures } from '@/queries/cards'
import { usePictures } from '@/queries/usePictures'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { APP_ROUTE_PARAMS } from '@/routes'
import { ITEM_COPY } from '@/screens/copy'
import {
  cardFocusOf,
  choosableKindsOf,
  holdersOf,
  kindRowsOf,
  type OptionPick,
  startingLibraryOf,
} from '@/screens/editImagesModel'
import { type RouteViewProps, routeViewOf, routeViewsOf } from '@/screens/routeView'
import { APP_ICONS } from '@/theme/icons'

type EditImagesFrame = Pick<Pictures, 'headersFor'> & {
  details: ItemDetails
  session: AppQueries
  // The file the page was opened on; null for the title's own pictures.
  fileId: number | null
  onDone: () => void
}

// "Kestrel Point · 2024", the heading's second line.
const subtitleOf = (details: ItemDetails) =>
  EDIT_IMAGES_COPY.heading({ title: details.title, year: details.year })

type LibraryPickerProps = {
  session: AppQueries
  holders: readonly number[]
  libraryId: number
  onPick: (libraryId: number) => void
}

// Which library's pictures are chosen, among those holding the title, by the platform's picker.
const LibraryPicker = ({ session, holders, libraryId, onPick }: LibraryPickerProps) => {
  const libraries = useQuery(session.queries.librariesQuery)
  const nameOf = (id: number) =>
    libraries.data?.find((library) => library.id === id)?.name ?? EDIT_IMAGES_COPY.library(id)
  return (
    <Picker
      icon={APP_ICONS.libraries}
      label={EDIT_IMAGES_COPY.picturesFor}
      onChoose={(key) => {
        const picked = holders.find((holder) => String(holder) === key)
        if (picked !== undefined) onPick(picked)
      }}
      options={holders.map((holder) => ({ key: String(holder), label: nameOf(holder) }))}
      value={String(libraryId)}
    />
  )
}

type LibraryImagesProps = EditImagesFrame & {
  // The library whose cards' pictures are chosen.
  libraryId: number
  holders: readonly number[]
  onPick: (libraryId: number) => void
}

/**
 * Edit images for one library: its options of each kind the title offers, read from TMDB through
 * the server, and a choice that takes at once. Opened on a split card, its poster is that card's.
 */
const LibraryImages = ({
  details,
  session,
  fileId,
  headersFor,
  onDone,
  libraryId,
  holders,
  onPick,
}: LibraryImagesProps) => {
  const { api, queries } = session
  const kinds = choosableKindsOf(details)
  const [chosen, setChosen] = useState<ChoosableImageKind>(kinds.at(0) ?? ITEM_IMAGE_KINDS.poster)
  const [error, setError] = useState<string | null>(null)
  const focus = cardFocusOf({ details, fileId, libraryId })
  const file = focus?.file ?? undefined
  const options = useQuery(queries.itemImagesQuery({ id: details.id, libraryId, file }))
  const choose = useChooseItemImage({
    api,
    itemId: details.id,
    libraryId,
    file,
    onFailure: (failure) => setError(EDIT_IMAGES_COPY.couldNotChange(messageOf(failure))),
  })
  const onChoose = (pick: OptionPick) => {
    setError(null)
    choose.mutate(pick)
  }
  const rows =
    options.data === undefined
      ? []
      : kindRowsOf({
          kinds,
          options: options.data,
          pictureOf: ({ kind, option }) => {
            const uri = api.imageOptionUrl({ id: details.id, kind, option, file })
            return { uri, headers: headersFor(uri) }
          },
          onChoose,
        })
  const notes = [
    ...(focus === null ? [] : [EDIT_IMAGES_COPY.cardCover(focus.title)]),
    ...(options.isError ? [options.error.message] : []),
  ]
  return (
    <EditImagesLayout
      backdrop={rows.find((row) => row.kind === ITEM_IMAGE_KINDS.backdrop)?.inUse?.picture ?? null}
      chosen={chosen}
      error={error}
      isBusy={choose.isPending}
      isLoading={options.isPending && !options.isError}
      libraryPicker={
        holders.length > 1 && (
          <LibraryPicker
            holders={holders}
            libraryId={libraryId}
            onPick={onPick}
            session={session}
          />
        )
      }
      notes={notes}
      onChoose={setChosen}
      onDone={onDone}
      rows={rows}
      subtitle={subtitleOf(details)}
    />
  )
}

type NoLibraryProps = Pick<EditImagesFrame, 'details' | 'onDone'>

// No library the viewer sees holds the title, so there is nothing to choose for.
const NoLibrary = ({ details, onDone }: NoLibraryProps) => (
  <EditImagesLayout
    backdrop={null}
    chosen={ITEM_IMAGE_KINDS.poster}
    error={null}
    isBusy={false}
    isLoading={false}
    libraryPicker={null}
    notes={[EDIT_IMAGES_COPY.noLibrary]}
    onChoose={() => undefined}
    onDone={onDone}
    rows={[]}
    subtitle={subtitleOf(details)}
  />
)

// A library to choose for, or none.
const IMAGES_VIEW_KEYS = { none: 'none', library: 'library' } as const

type ImagesViewProps = {
  [IMAGES_VIEW_KEYS.none]: NoLibraryProps
  [IMAGES_VIEW_KEYS.library]: LibraryImagesProps
}

const IMAGES_VIEWS = {
  [IMAGES_VIEW_KEYS.none]: NoLibrary,
  [IMAGES_VIEW_KEYS.library]: LibraryImages,
} as const satisfies ViewsOf<ImagesViewProps>

type ReadyImagesProps = EditImagesFrame & {
  // The library the page was opened in; null when the address named none.
  opened: number | null
}

// Edit images once the item is read: on the library it was opened in, or another the owner picks.
const ReadyImages = ({ opened, ...frame }: ReadyImagesProps) => {
  const holders = holdersOf(frame.details)
  const [picked, setPicked] = useState<number | null>(null)
  const libraryId = picked ?? startingLibraryOf({ holders, opened })
  const view: ViewOf<ImagesViewProps> =
    libraryId === null
      ? { key: IMAGES_VIEW_KEYS.none, props: frame }
      : {
          key: IMAGES_VIEW_KEYS.library,
          props: { ...frame, holders, libraryId, onPick: setPicked },
        }
  // Each library's choices are its own, so a pick draws its options afresh.
  return <KeyedView<ImagesViewProps> key={libraryId} view={view} views={IMAGES_VIEWS} />
}

const SERVER_IMAGES_VIEWS = routeViewsOf(ReadyImages)

type ServerEditImagesProps = {
  session: AppQueries
  id: number | null
  library: number | null
  file: number | null
}

const ServerEditImages = ({ session, id, library, file }: ServerEditImagesProps) => {
  const onDone = useGoBack()
  const item = useQuery(session.queries.itemQuery(id))
  const pictures = usePictures(session)
  const view = routeViewOf({
    page: routeState({ id, query: item }),
    pictures,
    copy: ITEM_COPY,
    onBack: onDone,
    ready: ({ data, pictures: shown }) => ({
      details: data,
      session,
      opened: library,
      fileId: file,
      headersFor: shown.headersFor,
      onDone,
    }),
  })
  return <KeyedView<RouteViewProps<ReadyImagesProps>> view={view} views={SERVER_IMAGES_VIEWS} />
}

/**
 * `/item/[id]/images`: Edit images, the owner's, as the web's item pages offer it: every poster,
 * backdrop and logo a movie or show could show (a season's poster), the one its library shows
 * marked, a tap using another at once. `?library=` starts it on the library the page was opened
 * in and `?file=` on a split card's own cover, as the web's `?library=` and `?file=` do.
 */
export const EditImages = () => {
  const params = useLocalSearchParams()
  const id = routeIdOf(params[APP_ROUTE_PARAMS.id])
  const library = routeIdOf(params[APP_ROUTE_PARAMS.library])
  const file = routeIdOf(params[APP_ROUTE_PARAMS.file])
  const session = useAppQueries()
  return (
    session !== null && (
      <ServerEditImages
        key={session.server.id}
        file={file}
        id={id}
        library={library}
        session={session}
      />
    )
  )
}

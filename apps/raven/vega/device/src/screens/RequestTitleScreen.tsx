import {
  type AccountNames,
  type MemberRequest,
  REQUEST_STATES,
  REQUESTS_COPY,
  type RequestState,
  type TitleRequestAsk,
  type UpcomingDetails,
  accountNamesOf,
  requestControlOf,
  requestsLineOf,
  titleNotesOf,
  upcomingRatingsOf,
  withMadeRequest,
} from '@raven/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { Directors } from '@/components/Directors'
import { QueryBody } from '@/components/QueryBody'
import { ReleaseDate } from '@/components/ReleaseDate'
import { ScoresPanel } from '@/components/ScoresPanel'
import { ServerImage } from '@/components/ServerImage'
import { scoreCellsOf } from '@/item/scoreCells'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { useOpeningDirector } from '@/navigation/useOpeningDirector'
import {
  REQUESTS_REFETCH_MS,
  queries,
  requestHoldingQuery,
  upcomingDetailsQuery,
  useEveryonesRequests,
  useIsOwner,
  useMe,
  useMembers,
  useRequests,
} from '@/queries/queries'
import { api } from '@/server/server'
import { COLOURS, FONT_SIZES, PAGE_PICTURES, RADII, SPACE } from '@/theme/tokens'

type RequestButtonProps = {
  isRequesting: boolean
  onRequest: () => void
  // Opens the title's own page, in the library that holds it.
  onOpenInLibrary: () => void
  // Whether the page opens with the remote on it.
  isOpening: boolean
}

const nothing = (): void => undefined

// Request download while the title is free to ask for; Requesting while the ask is on its way.
const OpenButton = ({ isRequesting, onRequest, isOpening }: RequestButtonProps) => (
  <ActionButton
    label={isRequesting ? REQUESTS_COPY.request.requesting : REQUESTS_COPY.request.request}
    onPress={onRequest}
    isDisabled={isRequesting}
    hasTVPreferredFocus={isOpening}
  />
)

// Requested already: the button stays on, its press doing nothing, as the web's checked button.
const RequestedButton = ({ isOpening }: RequestButtonProps) => (
  <ActionButton
    label={REQUESTS_COPY.request.requested}
    onPress={nothing}
    isOn
    hasTVPreferredFocus={isOpening}
  />
)

// The way to the title's own page, in the button's place, once a library holds it.
const InLibraryButton = ({ onOpenInLibrary, isOpening }: RequestButtonProps) => (
  <ActionButton
    label={REQUESTS_COPY.request.inLibrary}
    onPress={onOpenInLibrary}
    hasTVPreferredFocus={isOpening}
  />
)

/**
 * While it is read, with requests of its kind off or with the day's spent: the button greyed out,
 * as the web's is once the day is spent, so the remote always has somewhere to land and scroll
 * from; the notes under it say why.
 */
const GreyedButton = ({ isOpening }: RequestButtonProps) => (
  <ActionButton
    label={REQUESTS_COPY.request.request}
    onPress={nothing}
    isDisabled
    hasTVPreferredFocus={isOpening}
  />
)

const REQUEST_BUTTONS = {
  [REQUEST_STATES.loading]: GreyedButton,
  [REQUEST_STATES.inLibrary]: InLibraryButton,
  [REQUEST_STATES.off]: GreyedButton,
  [REQUEST_STATES.spent]: GreyedButton,
  [REQUEST_STATES.requested]: RequestedButton,
  [REQUEST_STATES.open]: OpenButton,
} as const satisfies Record<RequestState, ComponentType<RequestButtonProps>>

type RequestPanelProps = {
  ask: TitleRequestAsk
  // Every account's requests and the members' emails, read for the owner alone to name another account's request.
  everyone: readonly MemberRequest[] | undefined
  names: AccountNames
  isOpening: boolean
}

// The title's request: the button, where it stands, who asked and when, what is left today, or why it cannot ask.
const RequestPanel = ({ ask, everyone, names, isOpening }: RequestPanelProps) => {
  const queryClient = useQueryClient()
  const open = useNavigation((state) => state.open)
  const list = useRequests()
  const holding = useQuery({ ...requestHoldingQuery(ask), refetchInterval: REQUESTS_REFETCH_MS })
  const me = useMe()
  const request = useMutation({
    mutationFn: () => api.requestDownload(ask),
    // The request goes into the list at once, so the page says where it stands before it is read again.
    onSuccess: (made) =>
      queryClient.setQueryData(queries.requestsQuery.queryKey, (cached) =>
        withMadeRequest({ list: cached, made }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.requestsQuery.queryKey }),
  })
  const control = requestControlOf({
    ask,
    list: list.data,
    holding: holding.data,
    isReading: holding.isPending,
    failure: request.error?.message ?? null,
    ownEmail: me.data?.email ?? null,
    everyone,
    names,
  })
  const Button = REQUEST_BUTTONS[control.state]
  return (
    <View style={styles.request}>
      <Button
        isOpening={isOpening}
        isRequesting={request.isPending}
        onRequest={() => request.mutate()}
        onOpenInLibrary={() => {
          if (control.libraryItemId === null) return
          open({ kind: SCREEN_KINDS.item, itemId: control.libraryItemId })
        }}
      />
      {control.notes.map((note) => (
        <Text key={note} style={styles.note}>
          {note}
        </Text>
      ))}
    </View>
  )
}

type ViewerRequestProps = Pick<RequestPanelProps, 'ask' | 'isOpening'>

const NO_NAMES: AccountNames = new Map()

// A member's view of the request: another account's is "someone", since only the owner may read whose it was.
const MemberRequestPanel = ({ ask, isOpening }: ViewerRequestProps) => (
  <RequestPanel ask={ask} everyone={undefined} names={NO_NAMES} isOpening={isOpening} />
)

// The owner's view of the request, which names the member who asked by their email.
const OwnerRequestPanel = ({ ask, isOpening }: ViewerRequestProps) => {
  const everyone = useEveryonesRequests()
  const members = useMembers()
  return (
    <RequestPanel
      ask={ask}
      everyone={everyone.data}
      names={accountNamesOf(members.data)}
      isOpening={isOpening}
    />
  )
}

// Whose view of the request the page shows: the owner reads every account's requests, a member only their own.
const VIEWERS = { owner: 'owner', member: 'member' } as const

type Viewer = (typeof VIEWERS)[keyof typeof VIEWERS]

const REQUEST_PANELS = {
  [VIEWERS.owner]: OwnerRequestPanel,
  [VIEWERS.member]: MemberRequestPanel,
} as const satisfies Record<Viewer, ComponentType<ViewerRequestProps>>

type RequestTitleScreenProps = { screen: Screen<typeof SCREEN_KINDS.requestTitle> }

type TitlePageProps = RequestTitleScreenProps & {
  details: UpcomingDetails
  // The director the remote opens on, back from their page.
  opening: number | null
}

/**
 * A movie or show as TMDB describes it, as the web's title page: its poster, its name and
 * tagline, the day it comes out, its kind, length and genres, its scores in the panel a library's
 * title has, its directors, and its request: the button, where it stands, who asked and what is
 * left today, or the way to it in its library once one holds it. Its summary comes last.
 */
const TitlePage = ({ screen, details, opening }: TitlePageProps) => {
  const Panel = REQUEST_PANELS[useIsOwner() ? VIEWERS.owner : VIEWERS.member]
  const facts = requestsLineOf(titleNotesOf(details))
  const scores = scoreCellsOf({ type: details.type, ratings: upcomingRatingsOf(details) })
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.hero}>
        {details.poster !== null && (
          <ServerImage
            drawnWidth={PAGE_PICTURES.poster.width}
            uri={api.tmdbPosterSources(details.poster).src}
            style={styles.poster}
          />
        )}
        <View style={styles.words}>
          <Text style={styles.eyebrow}>{REQUESTS_COPY.title}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {details.title}
          </Text>
          {details.tagline !== null && <Text style={styles.tagline}>{details.tagline}</Text>}
          <ReleaseDate released={details.released} isLarge />
          {facts !== null && <Text style={styles.facts}>{facts}</Text>}
          <ScoresPanel scores={scores} />
          <Directors credits={details.credits} screen={screen} opening={opening} />
          <Panel ask={screen.ask} isOpening={opening === null} />
        </View>
      </View>
      {details.summary !== null && <Text style={styles.summary}>{details.summary}</Text>}
    </ScrollView>
  )
}

// A title's own Requests page, read from TMDB through the server.
export const RequestTitleScreen = ({ screen }: RequestTitleScreenProps) => {
  const details = useQuery(upcomingDetailsQuery(screen.ask))
  const opening = useOpeningDirector(screen)
  return (
    <QueryBody query={details}>
      {details.data !== undefined && (
        <TitlePage screen={screen} details={details.data} opening={opening} />
      )}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, padding: SPACE.edge },
  hero: { flexDirection: 'row', gap: SPACE.large, alignItems: 'flex-start' },
  poster: { ...PAGE_PICTURES.poster, borderRadius: RADII.card },
  words: { flex: 1, gap: SPACE.medium, alignItems: 'flex-start' },
  eyebrow: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  tagline: { color: COLOURS.bark, fontSize: FONT_SIZES.body, fontStyle: 'italic' },
  facts: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  request: { gap: SPACE.small, alignItems: 'flex-start' },
  note: { color: COLOURS.lichen, fontSize: FONT_SIZES.small, maxWidth: 1100 },
  summary: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 1100 },
})

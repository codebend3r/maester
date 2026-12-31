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
import { QueryBody } from '@/components/QueryBody'
import { ReleaseDate } from '@/components/ReleaseDate'
import { ScoresPanel } from '@/components/ScoresPanel'
import { ServerImage } from '@/components/ServerImage'
import { scoreCellsOf } from '@/item/scoreCells'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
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

type RequestButtonProps = { isRequesting: boolean; onRequest: () => void }

const nothing = (): void => undefined

// Request download while the title is free to ask for; Requesting while the ask is on its way.
const OpenButton = ({ isRequesting, onRequest }: RequestButtonProps) => (
  <ActionButton
    label={isRequesting ? REQUESTS_COPY.request.requesting : REQUESTS_COPY.request.request}
    onPress={onRequest}
    isDisabled={isRequesting}
    hasTVPreferredFocus
  />
)

// Requested already: the button stays on, its press doing nothing, as the web's checked button.
const RequestedButton = () => (
  <ActionButton
    label={REQUESTS_COPY.request.requested}
    onPress={nothing}
    isOn
    hasTVPreferredFocus
  />
)

/**
 * While it is read, with requests of its kind off or with the day's spent: the button greyed out,
 * as the web's is once the day is spent, so the remote always has somewhere to land and scroll
 * from; the notes under it say why.
 */
const GreyedButton = () => (
  <ActionButton
    label={REQUESTS_COPY.request.request}
    onPress={nothing}
    isDisabled
    hasTVPreferredFocus
  />
)

const REQUEST_BUTTONS = {
  [REQUEST_STATES.loading]: GreyedButton,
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
}

// The title's request: the button, where it stands, who asked and when, what is left today, or why it cannot ask.
const RequestPanel = ({ ask, everyone, names }: RequestPanelProps) => {
  const queryClient = useQueryClient()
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
      <Button isRequesting={request.isPending} onRequest={() => request.mutate()} />
      {control.notes.map((note) => (
        <Text key={note} style={styles.note}>
          {note}
        </Text>
      ))}
    </View>
  )
}

type ViewerRequestProps = { ask: TitleRequestAsk }

const NO_NAMES: AccountNames = new Map()

// A member's view of the request: another account's is "someone", since only the owner may read whose it was.
const MemberRequestPanel = ({ ask }: ViewerRequestProps) => (
  <RequestPanel ask={ask} everyone={undefined} names={NO_NAMES} />
)

// The owner's view of the request, which names the member who asked by their email.
const OwnerRequestPanel = ({ ask }: ViewerRequestProps) => {
  const everyone = useEveryonesRequests()
  const members = useMembers()
  return <RequestPanel ask={ask} everyone={everyone.data} names={accountNamesOf(members.data)} />
}

// Whose view of the request the page shows: the owner reads every account's requests, a member only their own.
const VIEWERS = { owner: 'owner', member: 'member' } as const

type Viewer = (typeof VIEWERS)[keyof typeof VIEWERS]

const REQUEST_PANELS = {
  [VIEWERS.owner]: OwnerRequestPanel,
  [VIEWERS.member]: MemberRequestPanel,
} as const satisfies Record<Viewer, ComponentType<ViewerRequestProps>>

type TitlePageProps = { ask: TitleRequestAsk; details: UpcomingDetails }

/**
 * A movie or show no library holds yet, as the web's title page: its poster, its name and
 * tagline, the day it comes out, its kind, length and genres, its scores in the panel a library's
 * title has, and its request: the button, where it stands, who asked and what is left today. Its
 * summary comes last.
 */
const TitlePage = ({ ask, details }: TitlePageProps) => {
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
          <Panel ask={ask} />
        </View>
      </View>
      {details.summary !== null && <Text style={styles.summary}>{details.summary}</Text>}
    </ScrollView>
  )
}

type RequestTitleScreenProps = { screen: Screen<typeof SCREEN_KINDS.requestTitle> }

// A title's own Requests page, read from TMDB through the server.
export const RequestTitleScreen = ({ screen }: RequestTitleScreenProps) => {
  const details = useQuery(upcomingDetailsQuery(screen.ask))
  return (
    <QueryBody query={details}>
      {details.data !== undefined && <TitlePage ask={screen.ask} details={details.data} />}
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

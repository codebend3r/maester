import {
  type MediaItem,
  WATCHED_STATES,
  type WatchedState,
  SHOW_SESSION,
  STUDIOS_COPY,
  type StudioMark,
  episodeCode,
} from '@raven/core'

import type { DownloadButton } from '@/downloads/downloadControl'
import type { Pictures } from '@/queries/cards'
import { type ItemLink, LINK_ICONS } from '@/queries/itemLinks'
import { studioFaceOf } from '@/queries/studioCards'
import { canDownload } from '@/layouts'
import { EDIT_IMAGES_COPY } from '@/layouts/imagesKit'
import { ITEM_ACTIONS, type ItemAction } from '@/layouts/itemKit'
import { ROUTE_TARGETS, type RouteTarget } from '@/routes'
import { ITEM_COPY } from '@/screens/copy'
import { APP_ICONS } from '@/theme/icons'

/**
 * The actions an item's page offers, built from what the page knows: Play or Resume, from the
 * start, the next episode, Download, Play all, Shuffle, the owner's Edit images and the item's links. Each is a plain
 * `ItemAction` the layouts draw their own way; the viewer's marks are `itemMarks.ts`'s.
 */

const ACTION_KEYS = {
  play: 'play',
  fromStart: 'fromStart',
  next: 'next',
  playAll: 'playAll',
  shuffle: 'shuffle',
  download: 'download',
  editImages: 'editImages',
  studio: 'studio',
} as const

// What a page's item is shown with: its pictures' headers, and where it leads.
export type ItemContext = Pick<Pictures, 'headersFor'> & {
  onOpen: (target: RouteTarget) => void
  onBack: () => void
  // The studio whose page the item was opened from, right under it; null for anywhere else.
  behind: StudioMark['key'] | null
}

type PlayOfProps = {
  media: MediaItem
  label: string
  // The words beside the icon: null for Play alone, the spot for Resume, the episode's code for a show's Play.
  text: string | null
  context: ItemContext
}

export const playOf = ({ media, label, text, context }: PlayOfProps): ItemAction => ({
  kind: ITEM_ACTIONS.play,
  key: ACTION_KEYS.play,
  icon: APP_ICONS.play,
  label,
  text,
  onPress: () =>
    context.onOpen({ kind: ROUTE_TARGETS.play, mediaId: media.id, at: media.position }),
})

type RewatchOfProps = { media: MediaItem; context: ItemContext }

// Rewatch, in Play's place once all of a show or season is watched: its first episode, from the start.
const rewatchOf = ({ media, context }: RewatchOfProps): ItemAction => ({
  ...playOf({ media, label: ITEM_COPY.rewatch, text: ITEM_COPY.rewatch, context }),
  onPress: () =>
    context.onOpen({ kind: ROUTE_TARGETS.play, mediaId: media.id, at: 0, isFromStart: true }),
})

type FromStartOfProps = { media: MediaItem; context: ItemContext }

/**
 * Play from the beginning, an icon beside Resume, for a video part watched; none for one not
 * started, whose Play starts at the beginning anyway.
 */
export const fromStartOf = ({ media, context }: FromStartOfProps): ItemAction[] =>
  media.position > 0
    ? [
        {
          kind: ITEM_ACTIONS.option,
          key: ACTION_KEYS.fromStart,
          icon: APP_ICONS.reset,
          label: ITEM_COPY.fromStart,
          text: null,
          onPress: () =>
            context.onOpen({
              kind: ROUTE_TARGETS.play,
              mediaId: media.id,
              at: 0,
              isFromStart: true,
            }),
        },
      ]
    : []

/**
 * Download, a mark of its own: on once all of it is on the device, how far it has come while it
 * downloads, and faint where this device can take none of it. Only where the layouts download.
 */
export const downloadOf = ({ control, onPress }: DownloadButton): ItemAction[] =>
  canDownload
    ? [
        {
          kind: ITEM_ACTIONS.toggle,
          key: ACTION_KEYS.download,
          icon: control.icon,
          label: control.label,
          text: control.text,
          isOn: control.isOn,
          isDisabled: control.isDisabled,
          onPress,
        },
      ]
    : []

type NextOfProps = { media: MediaItem; context: ItemContext }

// "Next S01E03": the episode after this one in its show, played from where the server saved.
export const nextOf = ({ media, context }: NextOfProps): ItemAction => {
  const code = media.item === null ? null : episodeCode(media.item)
  return {
    kind: ITEM_ACTIONS.play,
    key: ACTION_KEYS.next,
    icon: APP_ICONS.skipNext,
    label: code === null ? ITEM_COPY.nextEpisode : ITEM_COPY.nextCode(code),
    text: code,
    onPress: () => context.onOpen({ kind: ROUTE_TARGETS.play, mediaId: media.id, at: 0 }),
  }
}

type LinkActionOfProps = { link: ItemLink; context: ItemContext }

/**
 * A way up as a button: "Go to Severance", "Go to Season 1" from an episode, "View saga The
 * Lord of the Rings Collection" from a movie, each its icon with the name beside it.
 */
export const linkActionOf = ({ link, context }: LinkActionOfProps): ItemAction => ({
  kind: ITEM_ACTIONS.link,
  key: link.kind,
  icon: LINK_ICONS[link.kind],
  label: link.label,
  text: link.text,
  onPress: () => context.onOpen(link.target),
})

type StudioActionOfProps = Pick<Pictures, 'api'> & {
  // The studio behind the title; null where none is known, which draws no way to it.
  studio: StudioMark | null
  context: ItemContext
}

/**
 * The way to a title's studio, "More from Netflix" by its logo, with its titles in every library;
 * on a title opened from that studio's page, the way back to it instead.
 */
export const studioActionOf = ({ studio, api, context }: StudioActionOfProps): ItemAction[] => {
  if (studio === null) return []
  const { key, name } = studio
  const isBack = key === context.behind
  const way = isBack
    ? {
        icon: APP_ICONS.back,
        label: STUDIOS_COPY.backToStudio(name),
        text: STUDIOS_COPY.backTo,
        onPress: context.onBack,
      }
    : {
        icon: APP_ICONS.next,
        label: STUDIOS_COPY.moreFromStudio(name),
        text: STUDIOS_COPY.moreFrom,
        onPress: () =>
          context.onOpen({ kind: ROUTE_TARGETS.studio, studioKey: key, libraryId: null }),
      }
  return [
    {
      ...way,
      kind: ITEM_ACTIONS.studio,
      key: ACTION_KEYS.studio,
      studio: studioFaceOf({ studio, api, headersFor: context.headersFor }),
      isBack,
    },
  ]
}

type PlayNextActionsOfProps = {
  next: MediaItem | null
  code: string | null
  first: MediaItem | null
  state: WatchedState
  context: ItemContext
}

/**
 * What a show or season plays: the episode that comes next, from where it was left, or, once
 * all of it is watched, Rewatch from its first episode.
 */
export const playNextActionsOf = ({
  next,
  code,
  first,
  state,
  context,
}: PlayNextActionsOfProps): ItemAction[] => {
  if (next !== null)
    return [
      // "Play S01E02" for the episode it plays next, or plain Play without a number.
      playOf({
        media: next,
        label: code === null ? ITEM_COPY.play : ITEM_COPY.playEpisode(code),
        text: code,
        context,
      }),
      ...fromStartOf({ media: next, context }),
    ]
  if (state === WATCHED_STATES.watched && first !== null)
    return [rewatchOf({ media: first, context })]
  return []
}

type WordedOptionOfProps = Pick<ItemAction, 'key' | 'icon' | 'label'> & {
  // What the press does; null while there is nothing to press, which draws no option.
  onPress: (() => void) | null
}

// Another way to play that says its words beside its icon: Play all, Shuffle.
const wordedOptionOf = ({ key, icon, label, onPress }: WordedOptionOfProps): ItemAction[] =>
  onPress === null ? [] : [{ kind: ITEM_ACTIONS.option, key, icon, label, text: label, onPress }]

type PlayAllOfProps = { first: MediaItem | null; context: ItemContext }

/**
 * Play all: the first episode, from the very beginning, in the show's session, so it carries on
 * across the seasons, specials last; none until the first episode is known.
 */
export const playAllOf = ({ first, context }: PlayAllOfProps): ItemAction[] =>
  wordedOptionOf({
    key: ACTION_KEYS.playAll,
    icon: APP_ICONS.play,
    label: ITEM_COPY.playAll,
    onPress:
      first === null
        ? null
        : () =>
            context.onOpen({
              kind: ROUTE_TARGETS.play,
              mediaId: first.id,
              at: 0,
              isFromStart: true,
              session: SHOW_SESSION,
            }),
  })

type ShuffleOfProps = { onShuffle: (() => void) | null }

// Shuffle: a random episode of the whole show, each next random too; none without a show.
export const shuffleOf = ({ onShuffle }: ShuffleOfProps): ItemAction[] =>
  wordedOptionOf({
    key: ACTION_KEYS.shuffle,
    icon: APP_ICONS.shuffle,
    label: ITEM_COPY.shuffle,
    onPress: onShuffle,
  })

type EditImagesOfProps = {
  itemId: number
  // The owner's account id; null for anyone else, who is offered nothing.
  ownerId: string | null
  // The library the page shows the item as, whose pictures Edit images starts on; null for none.
  libraryId: number | null
  // A file on the split card the page was opened on, whose cover it chooses; null for the title's pictures.
  fileId: number | null
  context: ItemContext
}

// Edit images, the owner's alone, as the web's item pages offer it: a title's poster, backdrop and logo.
export const editImagesOf = ({
  itemId,
  ownerId,
  libraryId,
  fileId,
  context,
}: EditImagesOfProps): ItemAction[] =>
  wordedOptionOf({
    key: ACTION_KEYS.editImages,
    icon: APP_ICONS.image,
    label: EDIT_IMAGES_COPY.title,
    onPress:
      ownerId === null
        ? null
        : () => context.onOpen({ kind: ROUTE_TARGETS.images, itemId, libraryId, fileId }),
  })

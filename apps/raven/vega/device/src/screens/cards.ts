import { type ItemSummary, ITEM_IMAGE_KINDS, type MediaItem } from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { api } from '@/server/server'

// The poster a title's card shows, or null for a title the server has none for.
export const posterOf = (item: ItemSummary | null): string | null =>
  item === null
    ? null
    : api.itemImageUrl({ id: item.id, kind: ITEM_IMAGE_KINDS.poster, version: item.posterVersion })

// Where a video's card leads: its title's page, or straight to the player for a file matched to none.
export const screenForMedia = (media: MediaItem): Screen =>
  media.item === null
    ? { kind: SCREEN_KINDS.player, media }
    : { kind: SCREEN_KINDS.item, itemId: media.item.id }

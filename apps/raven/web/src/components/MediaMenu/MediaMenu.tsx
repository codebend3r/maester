import { useQuery } from '@tanstack/react-query'
import {
  type AiMatch,
  ITEM_TYPES,
  type ItemSummary,
  MATCH_STATES,
  type MatchItemType,
  type MediaItem,
  mediaLabel,
  MATCH_SUBJECT_KINDS,
} from '@raven/core'
import { Fragment, type RefObject, useId, useRef, useState } from 'react'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { ConfirmDelete } from '@/components/ConfirmDelete/ConfirmDelete'
import { Icon, classNames } from '@raven/ui'
import { FixMatchDialog } from '@/components/FixMatchDialog/FixMatchDialog'
import { ImageEditorDialog } from '@/components/ImageEditor/ImageEditorDialog'
import { api } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { itemQuery, mediaLocationQuery } from '@/lib/queries'
import { useMediaMutations } from '@/lib/useMediaMutations'
import { useMenuList } from '@/lib/useMenu'
import { MEDIA_MENU_COPY } from '@/components/MediaMenu/copy'
import { DownloadItem } from '@/components/MediaMenu/DownloadItem'
import { MenuItem } from '@/components/MediaMenu/MenuItem'
import styles from '@/components/MediaMenu/MediaMenu.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { Alert } from '@/components/Alert/Alert'

/**
 * The class for a card, row or tile holding a menu: there the menu's button
 * stays out of sight until the pointer or focus comes in. Elsewhere, as on a
 * movie's page, it is always there.
 */
export const MENU_HOST = styles.host

/**
 * Where the menu's button sits: over a card's thumbnail, in a row of its own (list, tiles), or
 * in a row whose list opens to the left of its button, over whatever is beside it.
 */
export const MENU_PLACEMENTS = { card: 'card', inline: 'inline', beside: 'beside' } as const

export type MenuPlacement = (typeof MENU_PLACEMENTS)[keyof typeof MENU_PLACEMENTS]

const PLACEMENT_CLASSES = {
  [MENU_PLACEMENTS.card]: undefined,
  [MENU_PLACEMENTS.inline]: styles.inline,
  [MENU_PLACEMENTS.beside]: styles.beside,
} as const satisfies Record<MenuPlacement, string | undefined>

/**
 * What the menu holds: everything, or only what needs the admin lock off, where the page has its
 * own Download, favourite and Watched buttons beside it.
 */
export const MENU_SCOPES = { full: 'full', manage: 'manage' } as const

type MenuScope = (typeof MENU_SCOPES)[keyof typeof MENU_SCOPES]

/**
 * Whose pictures Edit images changes: a movie's own, or an episode's show's;
 * none for a file matched to nothing.
 */
const artworkOf = (item: ItemSummary | null): { id: number; kind: MatchItemType } | null => {
  if (item != null && item.type === ITEM_TYPES.movie) return { id: item.id, kind: ITEM_TYPES.movie }
  if (item != null && item.type === ITEM_TYPES.episode && item.show)
    return { id: item.show.id, kind: ITEM_TYPES.show }
  return null
}

type WrappingPathProps = { path: string }

// A path that wraps after a slash rather than in the middle of a name.
const WrappingPath = ({ path }: WrappingPathProps) =>
  path.split('/').map((part, index, parts) => (
    <Fragment key={parts.slice(0, index + 1).join('/')}>
      {index > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ))

// The wait for the path: the words pulse through the palette and the dots tick on after them.
const FindingFile = () => (
  <span className={styles.finding}>
    {MEDIA_MENU_COPY.findingFile}
    <span className={styles.dots} aria-hidden="true">
      {MEDIA_MENU_COPY.ellipsis}
    </span>
  </span>
)

type LocationItemProps = { media: MediaItem }

/**
 * Where the file lives, read each time the menu opens, since a rename moves
 * it; choosing it copies the path.
 */
const LocationItem = ({ media }: LocationItemProps) => {
  const [copied, setCopied] = useState(false)
  const location = useQuery(mediaLocationQuery(media.id))
  const path = location.data?.path ?? null
  return (
    <li role="none" className={styles.location}>
      <button
        type="button"
        role="menuitem"
        className={`${styles.item} ${styles.locationItem}`}
        aria-disabled={path == null}
        onClick={async () => setCopied(path != null && (await copyText(path)))}
      >
        <Icon name="copy" size={16} />
        <span className={styles.locationLabel}>
          {copied ? MEDIA_MENU_COPY.copied : MEDIA_MENU_COPY.copyPath}
        </span>
        <span className={styles.path}>
          {path && <WrappingPath path={path} />}
          {!path && location.isError && location.error.message}
          {!path && !location.isError && <FindingFile />}
        </span>
      </button>
    </li>
  )
}

type MenuProps = {
  media: MediaItem
  open: boolean
  onOpenChange: (open: boolean) => void
  placement?: MenuPlacement
  // What the library matches its files to; null leaves Fix match and Refresh details out.
  matchType?: MatchItemType | null
  // Why the AI lookup matched the file's movie, shown in Fix match; null or left out when it did not.
  aiMatch?: AiMatch | null
  scope?: MenuScope
  onMatched?: (updated: MediaItem) => void
  onDeleted?: () => void
}

type MenuBodyProps = MenuProps & {
  id: string
  label: string
  root: RefObject<HTMLDivElement | null>
  trigger: RefObject<HTMLButtonElement | null>
}

/**
 * The menu's list and what it opens: the delete confirmation, Fix match,
 * and a failed refresh's message. It holds the video's mutations, so a grid
 * of cards whose menus were never opened holds none.
 */
const MenuBody = ({
  media,
  open,
  onOpenChange,
  matchType = null,
  aiMatch = null,
  scope = MENU_SCOPES.full,
  onMatched,
  onDeleted,
  id,
  label,
  root,
  trigger,
}: MenuBodyProps) => {
  const [confirming, setConfirming] = useState(false)
  const [fixing, setFixing] = useState(false)
  const [editingImages, setEditingImages] = useState(false)
  const { favourite, watched, refresh } = useMediaMutations({ media })
  const matchable = matchType != null && media.match !== MATCH_STATES.off
  const item = media.item
  // Only a movie's details carry an AI note: an episode's never do.
  const itemDetails = useQuery(
    itemQuery(fixing && matchType === ITEM_TYPES.movie ? (item?.id ?? null) : null),
  )
  const artwork = artworkOf(item)
  const isFull = scope === MENU_SCOPES.full

  const { list, close, onKeyDown } = useMenuList({
    isOpen: open,
    setOpen: onOpenChange,
    root,
    trigger,
  })

  return (
    <>
      {open && (
        <ul
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          className={styles.list}
          onKeyDown={onKeyDown}
        >
          {isFull && <DownloadItem media={media} onChosen={() => close({ refocus: true })} />}
          {isFull && (
            <MenuItem
              icon="heart"
              label={media.favourite ? MEDIA_MENU_COPY.removeFavourite : COMMON_COPY.favourite}
              onClick={() => {
                favourite.mutate(!media.favourite)
                close({ refocus: true })
              }}
            />
          )}
          {isFull && (
            <MenuItem
              icon="check"
              label={media.watched ? MEDIA_MENU_COPY.markUnwatched : MEDIA_MENU_COPY.markWatched}
              onClick={() => {
                watched.mutate(!media.watched)
                close({ refocus: true })
              }}
            />
          )}
          <AdminOnly>
            {matchable && (
              <MenuItem
                icon="search"
                label={COMMON_COPY.fixMatch}
                onClick={() => {
                  close({ refocus: false })
                  setFixing(true)
                }}
              />
            )}
            {matchable && item != null && (
              <MenuItem
                icon="rescan"
                label={MEDIA_MENU_COPY.refreshDetails}
                onClick={() => {
                  refresh.mutate(item.id)
                  close({ refocus: true })
                }}
              />
            )}
            {artwork && (
              <MenuItem
                icon="image"
                label={COMMON_COPY.editImages}
                onClick={() => {
                  close({ refocus: false })
                  setEditingImages(true)
                }}
              />
            )}
            <MenuItem
              icon="trash"
              label={COMMON_COPY.delete}
              onClick={() => {
                close({ refocus: false })
                setConfirming(true)
              }}
            />
            <LocationItem media={media} />
          </AdminOnly>
        </ul>
      )}

      {refresh.isError && (
        <Alert className={styles.failure}>
          {MEDIA_MENU_COPY.couldNotRefresh(refresh.error.message)}
        </Alert>
      )}

      {confirming && (
        <ConfirmDelete
          media={media}
          onDeleted={onDeleted}
          onClose={() => {
            setConfirming(false)
            trigger.current?.focus()
          }}
        />
      )}

      {editingImages && artwork && (
        <ImageEditorDialog
          itemId={artwork.id}
          itemKind={artwork.kind}
          libraryId={media.libraryId}
          card={media}
          onClose={() => {
            setEditingImages(false)
            trigger.current?.focus()
          }}
        />
      )}

      {fixing && matchType != null && (
        <FixMatchDialog
          type={matchType}
          title={media.title}
          year={media.year}
          fileName={media.fileName}
          aiMatch={aiMatch ?? itemDetails.data?.aiMatch ?? null}
          libraryId={media.libraryId}
          subject={{ kind: MATCH_SUBJECT_KINDS.media, id: media.id }}
          match={(tmdbId) => api.setMatch({ mediaId: media.id, tmdbId })}
          onMatched={onMatched}
          onClose={() => {
            setFixing(false)
            trigger.current?.focus()
          }}
        />
      )}
    </>
  )
}

type MediaMenuProps = MenuProps

/**
 * A card's context menu: download its file, mark or unmark a favourite, mark it watched or
 * unwatched and, with the admin lock
 * off, fix the match or fetch the details again where the library matches
 * its files, change the pictures of its movie or show, delete the video, or
 * see and copy where its file lives. The card owns `open`, so a right
 * click anywhere on it opens this same menu; the button here is the
 * discoverable way in for touch and keyboard. Until it first opens it is
 * only that button.
 */
export const MediaMenu = (props: MediaMenuProps) => {
  const { media, open, onOpenChange, placement = MENU_PLACEMENTS.card } = props
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [woken, setWoken] = useState(open)
  if (open && !woken) setWoken(true)
  const label = MEDIA_MENU_COPY.options(mediaLabel(media))

  return (
    <div ref={root} className={classNames([styles.root, PLACEMENT_CLASSES[placement]])}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <Icon name="more" size={18} />
      </button>
      {woken && <MenuBody {...props} id={id} label={label} root={root} trigger={trigger} />}
    </div>
  )
}

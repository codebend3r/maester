import { focusCodeCamera } from '@/layouts/CodeCamera.focus'
import { touchCodeCamera } from '@/layouts/CodeCamera.touch'
import { focusImages } from '@/layouts/EditImages.focus'
import { touchImages } from '@/layouts/EditImages.touch'
import { focusDownloads } from '@/layouts/Downloads.focus'
import { touchDownloads } from '@/layouts/Downloads.touch'
import { focusForm } from '@/layouts/Form.focus'
import { focusGrid } from '@/layouts/Grid.focus'
import { focusItem } from '@/layouts/ItemLayout.focus'
import { touchItem } from '@/layouts/ItemLayout.touch'
import { focusLibraries } from '@/layouts/Libraries.focus'
import { touchLibraries } from '@/layouts/Libraries.touch'
import { touchGrid } from '@/layouts/Grid.touch'
import { focusPicker } from '@/layouts/Picker.focus'
import { dpadPlayerChrome, tvosPlayerChrome } from '@/layouts/PlayerChrome.dpad'
import { focusSearch } from '@/layouts/Search.focus'
import { focusSettings } from '@/layouts/Settings.focus'
import { touchSettings } from '@/layouts/Settings.touch'
import { touchSearch } from '@/layouts/Search.touch'
import { touchPicker } from '@/layouts/Picker.touch'
import { focusShelf } from '@/layouts/Shelf.focus'
import { touchShelf } from '@/layouts/Shelf.touch'
import { focusStreams } from '@/layouts/Streams.focus'
import { touchStreams } from '@/layouts/Streams.touch'
import { focusHero } from '@/layouts/HomeHero.focus'
import { touchHero } from '@/layouts/HomeHero.touch'
import { focusStudio } from '@/layouts/Studio.focus'
import { touchStudio } from '@/layouts/Studio.touch'
import { touchForm } from '@/layouts/Form.touch'
import { focusLoading } from '@/layouts/Loading.focus'
import { focusLock, touchLock } from '@/layouts/Lock'
import { focusMusic } from '@/layouts/Music.focus'
import { touchMusic } from '@/layouts/Music.touch'
import { touchLoading } from '@/layouts/Loading.touch'
import { touchPlayerChrome } from '@/layouts/PlayerChrome.touch'
import type { PlayerChromeKit } from '@/layouts/playerKit'
import { DEVICE_INPUT, DEVICE_PLATFORM } from '@/platform/devicePlatform'
import { APP_PLATFORMS, type AppPlatform, INPUT_KINDS, type InputKind } from '@/platform/platform'

export { BUTTON_TONES } from '@raven/native/headless'

// This device's kit of a pair: the one the remote's focus drives on a TV, the touch one elsewhere.
const byInput = <K>(kits: Record<InputKind, K>): K => kits[DEVICE_INPUT]

// What a page shows while it loads: the mark and a spinner, with the way back under the thumb.
export const { Loading } = byInput({
  [INPUT_KINDS.focus]: focusLoading,
  [INPUT_KINDS.touch]: touchLoading,
})

// The form a screen asks for: driven by focus on a TV, by touch everywhere else.
export const { Form, Field, FormButton, ScanPanel, useFormStyles } = byInput({
  [INPUT_KINDS.focus]: focusForm,
  [INPUT_KINDS.touch]: touchForm,
})

/**
 * The PIN lock: what stands in place of a locked library's videos, and the pad of digits the
 * owner unlocks with, keys the remote moves through on a TV and a finger presses elsewhere.
 */
export const { LockedNotice, PinPad } = byInput({
  [INPUT_KINDS.focus]: focusLock,
  [INPUT_KINDS.touch]: touchLock,
})

/**
 * Downloads, under the thumb only: the page of what is on the device and on its way, the cards
 * of a library's own page of them, and whether the item pages offer Download. A TV downloads nothing.
 */
export const { DownloadsLayout, LibraryDownloadsList, canDownload } = byInput({
  [INPUT_KINDS.focus]: focusDownloads,
  [INPUT_KINDS.touch]: touchDownloads,
})

/**
 * Who is streaming now, the owner's page: cards the remote moves between their Stops on a TV,
 * cards under the thumb everywhere else.
 */
export const { StreamsLayout } = byInput({
  [INPUT_KINDS.focus]: focusStreams,
  [INPUT_KINDS.touch]: touchStreams,
})

// Home's shelves: rows the remote moves along on a TV, rows under the thumb everywhere else.
export const { Shelves, Shelf, BingeShelf, BingeRows, ShelfPage } = byInput({
  [INPUT_KINDS.focus]: focusShelf,
  [INPUT_KINDS.touch]: touchShelf,
})

/**
 * Home's hero over its shelves: the featured titles in turn on a TV, a swiped carousel under the
 * thumb, and whether it draws their title art, as the TV's does.
 */
export const { HomeHero, hasTitleArt } = byInput({
  [INPUT_KINDS.focus]: focusHero,
  [INPUT_KINDS.touch]: touchHero,
})

/**
 * The Libraries page, the web's: every library a card stacked full width, its buttons a band the
 * remote moves along on a TV, chips under the thumb.
 */
export const { LibrariesPage, LibraryCard } = byInput({
  [INPUT_KINDS.focus]: focusLibraries,
  [INPUT_KINDS.touch]: touchLibraries,
})

/**
 * Edit images, the owner's: a row a kind of picture the remote moves along on a TV, tabs over a
 * grid under the thumb, an iPad's down its left.
 */
export const { EditImagesLayout } = byInput({
  [INPUT_KINDS.focus]: focusImages,
  [INPUT_KINDS.touch]: touchImages,
})

/**
 * A library's grid: rows the remote moves through on a TV, columns under the thumb elsewhere,
 * and whether a page that searches does it in a row under the grid's name, as a TV's does.
 */
export const { Grid, hasFinder } = byInput({
  [INPUT_KINDS.focus]: focusGrid,
  [INPUT_KINDS.touch]: touchGrid,
})

/**
 * The toolbar's pickers: a list the remote moves through on a TV, where tvOS has no action
 * sheet, and the platform's own sheet under the thumb; and a library's filters, a TV's alone.
 */
export const { Picker, ToolButton, ToolFold, FilterFold, canFilter } = byInput({
  [INPUT_KINDS.focus]: focusPicker,
  [INPUT_KINDS.touch]: touchPicker,
})

/**
 * An item's page: a heading over the backdrop the remote opens on, with rows to move along,
 * on a TV; one page scrolled under the thumb everywhere else.
 */
export const { ItemLayout, ItemNotice } = byInput({
  [INPUT_KINDS.focus]: focusItem,
  [INPUT_KINDS.touch]: touchItem,
})

/**
 * A studio's page: one the remote opens on Play something, on a TV; one a finger swipes from
 * studio to studio everywhere else.
 */
export const { StudioLayout } = byInput({
  [INPUT_KINDS.focus]: focusStudio,
  [INPUT_KINDS.touch]: touchStudio,
})

/**
 * A search box and the search screen: the platform's own keyboard, opened from a field the
 * remote selects, on a TV; a field over results under the thumb everywhere else.
 */
export const { SearchField, SearchLayout } = byInput({
  [INPUT_KINDS.focus]: focusSearch,
  [INPUT_KINDS.touch]: touchSearch,
})

/**
 * Settings: the sections down a list beside the one the remote is on, on a TV, each choice in a
 * panel; a list that opens each as a page on a phone and stands beside it on a tablet, each
 * choice in a sheet.
 */
export const {
  SettingsLayout,
  SettingsGroup,
  SettingsToggle,
  SettingsChoice,
  SettingsSlider,
  SettingsFact,
  SettingsAction,
  SettingsItem,
  SettingsLink,
  SettingsField,
  SettingsNotice,
  SettingsProfile,
  SettingsPins,
  SettingsUsage,
  SettingsCaption,
  canEditSettings,
} = byInput({ [INPUT_KINDS.focus]: focusSettings, [INPUT_KINDS.touch]: touchSettings })

/**
 * The camera that reads a TV's QR code, to approve its sign-in, under the thumb; a TV, which is
 * what signs in, has none and never opens it.
 */
export const { CodeCamera } = byInput({
  [INPUT_KINDS.focus]: focusCodeCamera,
  [INPUT_KINDS.touch]: touchCodeCamera,
})

/**
 * The music pages: an album's, a playlist's and Now Playing, rows and plates the remote moves
 * through on a TV, one page scrolled under the thumb everywhere else; the strip beside the
 * screens while a track plays, under them by the thumb and across the top of a TV, where the
 * remote reaches it going up or left, and the edge it keeps to; New playlist, which only the
 * touch screens offer, and the favourite mark a toolbar wears.
 */
export const {
  AlbumLayout,
  NowPlayingLayout,
  NowPlayingStrip,
  stripEdge,
  PlaylistLayout,
  NewPlaylistButton,
  FavouriteButton,
} = byInput({ [INPUT_KINDS.focus]: focusMusic, [INPUT_KINDS.touch]: touchMusic })

/**
 * Each platform's player controls: raven's own on every one, under the thumb on iPhones, iPads
 * and Android phones and under the remote on the two TVs (the Siri Remote and the d-pad), all
 * with the subtitle cues raven draws itself.
 */
const PLAYER_CHROMES = {
  [APP_PLATFORMS.ios]: touchPlayerChrome,
  [APP_PLATFORMS.tvos]: tvosPlayerChrome,
  [APP_PLATFORMS.androidTv]: dpadPlayerChrome,
  [APP_PLATFORMS.androidPhone]: touchPlayerChrome,
} as const satisfies Record<AppPlatform, PlayerChromeKit>

/**
 * The player's controls, whether raven draws the subtitles under them, whether the player draws a
 * file's picture subtitles itself, and whether a held key shows a film strip, for this device.
 */
export const { PlayerChrome, shouldDrawCaptions, canDrawPictureSubtitles, hasFilmStrip } =
  PLAYER_CHROMES[DEVICE_PLATFORM]

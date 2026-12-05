import type { DownloadTarget } from '@raven/core'
import { Button } from '@raven/ui'
import type { ComponentType } from 'react'
import { DOWNLOAD_BUTTON_COPY } from '@/components/DownloadButton/copy'
import { UnsupportedDownloadButton } from '@/components/DownloadButton/DolbyVisionNote'
import {
  DOWNLOAD_WAYS,
  type DownloadWay,
  type UseDownloadWayProps,
  openInRaven,
  useAskDownload,
  useDownloadWay,
} from '@/components/DownloadButton/downloadWay'
import { handled } from '@/lib/handled'
import { COMMON_COPY } from '@/lib/copy'

type DownloadWayProps = { target: DownloadTarget }

type HostDownloadButtonProps = DownloadWayProps

// Where the page keeps downloads: the host reads the title and asks before it downloads.
const HostDownloadButton = ({ target }: HostDownloadButtonProps) => {
  const { ask, isAsking } = useAskDownload({ target })
  return (
    // aria-disabled, not disabled: disabling the focused button would drop focus to the page.
    <Button
      icon="download"
      aria-label={COMMON_COPY.download}
      aria-disabled={isAsking}
      onClick={() => handled(ask())}
    />
  )
}

type LinkDownloadButtonProps = DownloadWayProps

// In a browser that keeps none of its own: the installed Raven downloads it.
const LinkDownloadButton = ({ target }: LinkDownloadButtonProps) => (
  <Button
    icon="download"
    aria-label={DOWNLOAD_BUTTON_COPY.downloadToRaven}
    onClick={() => openInRaven({ target })}
  />
)

const NoDownload = () => null

const DOWNLOAD_VIEWS = {
  [DOWNLOAD_WAYS.host]: HostDownloadButton,
  [DOWNLOAD_WAYS.link]: LinkDownloadButton,
  [DOWNLOAD_WAYS.unsupported]: UnsupportedDownloadButton,
  [DOWNLOAD_WAYS.none]: NoDownload,
} as const satisfies Record<DownloadWay, ComponentType<DownloadWayProps>>

type DownloadButtonProps = UseDownloadWayProps

/**
 * Keeps a title to play with no server. Where the page keeps downloads, inside Raven or in a
 * browser that can, it asks that host itself; a browser keeps videos only, so an album or a
 * playlist falls to the link, and a Dolby Vision only video in a browser that does not play it
 * is greyed out, with a note saying DV5 downloads are unsupported. Elsewhere it is shown only where this browser says Raven is
 * installed, as Settings' toggle does, and opens a `raven://download` link. It is the
 * download arrow alone, a round button like its neighbours, its name in its aria-label and
 * hover title, on a phone as everywhere else.
 */
export const DownloadButton = ({ target, isDolbyVisionOnly }: DownloadButtonProps) => {
  const View: ComponentType<DownloadWayProps> =
    DOWNLOAD_VIEWS[useDownloadWay({ target, isDolbyVisionOnly })]
  return <View target={target} />
}

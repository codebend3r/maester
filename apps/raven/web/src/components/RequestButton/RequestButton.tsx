import { BUTTON_TONES, Button, type ButtonSize, type ButtonTone } from '@raven/ui'
import { Spinner } from '@/components/Spinner/Spinner'
import type { RequestDownload } from '@/lib/useRequestDownload'

type RequestButtonProps = {
  download: RequestDownload
  label: string
  // What it says while the request is on its way.
  busyLabel: string
  tone?: ButtonTone
  size?: ButtonSize
  // Names the title where the label alone does not, as in a row of many.
  ariaLabel?: string
}

/**
 * Asks for a title's download. A press turns its icon into a turning ring at
 * once and holds it, still focusable, so nothing is sent twice; the request's
 * standing takes its place as soon as the server has it.
 */
export const RequestButton = ({
  download,
  label,
  busyLabel,
  tone = BUTTON_TONES.primary,
  size,
  ariaLabel,
}: RequestButtonProps) => (
  <Button
    tone={tone}
    size={size}
    icon={download.isPending ? undefined : 'download'}
    aria-disabled={download.isPending || undefined}
    aria-busy={download.isPending || undefined}
    aria-label={ariaLabel}
    onClick={download.request}
  >
    {download.isPending && <Spinner />}
    {download.isPending ? busyLabel : label}
  </Button>
)

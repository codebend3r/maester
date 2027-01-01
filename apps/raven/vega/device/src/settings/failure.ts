import { ApiError } from '@raven/core'

import { VEGA_COPY } from '@/copy'

// Why a read or a save failed: the server's own words where it answered, else that it did not.
export const failureWordsOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : VEGA_COPY.failed

type RefusalOfProps = {
  // What the last change came to; null while none failed.
  error: unknown
  // How the line opens; what was not saved, where nothing else is said.
  say?: (why: string) => string
}

// The line under a setting whose change was refused; null while none was.
export const refusalOf = ({
  error,
  say = VEGA_COPY.settings.notSaved,
}: RefusalOfProps): string | null => (error === null ? null : say(failureWordsOf(error)))

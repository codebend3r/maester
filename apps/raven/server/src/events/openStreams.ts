import { Injectable } from '@nestjs/common'
import { type Observable, Subject, defer, finalize, takeUntil } from 'rxjs'
import type { AccountKey } from '@/media/viewingAccountKeys'

// How many event streams one account keeps open at once: more screens than a household has.
export const STREAMS_PER_ACCOUNT = 64

type OpenStreamsHeldProps<T> = { account: AccountKey; stream: Observable<T> }

/**
 * Keeps each account to `STREAMS_PER_ACCOUNT` open event streams, each of which holds a socket and
 * is written to at every event. One too many ends the account's oldest rather than being refused:
 * that is most likely a device that went away without hanging up, and one still there reconnects.
 */
@Injectable()
export class OpenStreams {
  private readonly open = new Map<AccountKey, Set<Subject<void>>>()

  held<T>({ account, stream }: OpenStreamsHeldProps<T>): Observable<T> {
    return defer(() => {
      const superseded = new Subject<void>()
      const streams = this.open.get(account) ?? new Set()
      this.open.set(account, streams.add(superseded))
      const [oldest] = streams
      if (streams.size > STREAMS_PER_ACCOUNT) oldest?.next()
      return stream.pipe(
        takeUntil(superseded),
        finalize(() => {
          streams.delete(superseded)
          if (streams.size === 0) this.open.delete(account)
        }),
      )
    })
  }
}

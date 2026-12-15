type OutboundFetchProps = {
  url: string
  init: {
    headers: Record<string, string>
    signal: AbortSignal
    // GET when left out; the scrobblers POST.
    method?: string
    body?: string
  }
}

/**
 * The slice of `fetch` the server's calls to other services use: TMDB, OMDb
 * and MDBList, MusicBrainz and the music services, the scrobblers and the arr
 * apps. Injected so tests answer for them and never touch the network.
 */
export type OutboundFetch = (request: OutboundFetchProps) => Promise<Response>

// The DI token the fetch is provided under.
export const OUTBOUND_FETCH = Symbol('OUTBOUND_FETCH')

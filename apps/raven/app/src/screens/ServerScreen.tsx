import { Fragment, type ReactNode } from 'react'

import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'

type ServerSessionProps = { session: AppQueries }

type ServerScreenProps = {
  // The screen for the server in use.
  children: (props: ServerSessionProps) => ReactNode
}

/**
 * A screen that reads the server in use: nothing until a server is active, then the screen,
 * drawn afresh for each server, so nothing one showed, its scroll or its focus, carries over
 * to the next.
 */
export const ServerScreen = ({ children }: ServerScreenProps) => {
  const session = useAppQueries()
  return session !== null && <Fragment key={session.server.id}>{children({ session })}</Fragment>
}

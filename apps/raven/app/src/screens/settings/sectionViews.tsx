import type { ComponentType } from 'react'

import { useOwnerId } from '@/account/useOwnerId'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'

export type SessionProps = { session: AppQueries }

export type OwnerProps = SessionProps & { ownerId: string }

type SessionViewProps = { View: ComponentType<SessionProps> }

const SessionView = ({ View }: SessionViewProps) => {
  const session = useAppQueries()
  return session !== null && <View session={session} />
}

// `View` with the active server's queries, and nothing while there is no server to ask.
export const forSession =
  (View: ComponentType<SessionProps>): ComponentType =>
  () => <SessionView View={View} />

type OwnerViewProps = SessionProps & { View: ComponentType<OwnerProps> }

const OwnerView = ({ session, View }: OwnerViewProps) => {
  const ownerId = useOwnerId(session)
  return ownerId !== null && <View ownerId={ownerId} session={session} />
}

// `View` for the server's approved owner, and nothing for anyone else.
export const forOwner = (View: ComponentType<OwnerProps>): ComponentType =>
  forSession(({ session }) => <OwnerView View={View} session={session} />)

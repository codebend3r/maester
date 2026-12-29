import { type AccountSessionStore, accountSessionStoreFor } from '@/account/accountSessionStore'
import { secretStore } from '@/servers/deviceSecretStore'
import { RAVEN_SERVER } from '@/servers/ravenServer'
import { secretStateStorage } from '@/servers/secretStore'

type CreateAccountSessionProps = {
  // The secure-store key the signed-in account is kept under, one per app.
  storageKey: string
}

// Who is signed in to `RAVEN_SERVER` on this device, kept in the secure store.
export const createAccountSession = ({
  storageKey,
}: CreateAccountSessionProps): AccountSessionStore =>
  accountSessionStoreFor({
    storageKey,
    storage: secretStateStorage({ store: secretStore }),
    origin: RAVEN_SERVER.origin,
  })

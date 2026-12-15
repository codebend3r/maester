import { IGNORED } from '@raven/native/headless'
import { createQueryClient } from '@raven/ui/headless'

import { forgetWrenAccount } from '@raven/wren-native'

// Wren on TV's one cache: it talks to one server.
export const queryClient = createQueryClient()

// Forgets the last account's answers, queue and song progress; a TV keeps no downloads besides.
export const forgetAccount = (): (() => void) =>
  forgetWrenAccount({ cache: queryClient, alsoForget: IGNORED })

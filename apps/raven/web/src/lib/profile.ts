import { profileQuery } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useAccountData } from '@/lib/accountData'

/** The signed-in account's username and picture, from its own database; it waits while there is none to ask. */
export const useProfile = () => useQuery(profileQuery(useAccountData()))

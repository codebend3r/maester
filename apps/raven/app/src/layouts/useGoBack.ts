import { useRouter } from 'expo-router'

import { APP_ROUTES } from '@/routes'

/**
 * Back to the screen under this one, or to Home when there is none: a screen opened first, by a
 * link or a reload, is the stack's only route, and a bare `back` there goes nowhere.
 */
export const useGoBack = (): (() => void) => {
  const router = useRouter()
  return () => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace(APP_ROUTES.home)
  }
}

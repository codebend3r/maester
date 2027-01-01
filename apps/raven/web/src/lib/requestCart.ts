import { type CartTitle, type RequestCart, type TitleRequestAsk, askOf } from '@raven/core'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

// Every change to the cart waits its turn, so a checkout asks for what the order just before it put on top.
const CART_SCOPE = { id: 'request-cart' } as const

// Names the cart's reorderings, so one can tell whether another waits behind it.
const ORDER_KEY = [...KEY_PREFIXES.requestCart, 'order'] as const

// Keeps the cart as the server answered a change, which every reader of it then shows.
const useKeepCart = () => {
  const queryClient = useQueryClient()
  return (cart: RequestCart) => queryClient.setQueryData(KEY_PREFIXES.requestCart, cart)
}

// Puts a title at the foot of the cart.
export const useAddToCart = () => {
  const keep = useKeepCart()
  return useMutation({
    scope: CART_SCOPE,
    mutationFn: (title: CartTitle) => api.addToRequestCart(title),
    onSuccess: keep,
  })
}

// Takes a title out of the cart.
export const useRemoveFromCart = () => {
  const keep = useKeepCart()
  return useMutation({
    scope: CART_SCOPE,
    mutationFn: (ask: TitleRequestAsk) => api.removeFromRequestCart(askOf(ask)),
    onSuccess: keep,
  })
}

/**
 * Puts the cart in a new order, shown at once and put back if the server
 * refuses. An answer with another reordering behind it is not shown, so quick
 * moves never jump back to an earlier one.
 */
export const useOrderCart = () => {
  const queryClient = useQueryClient()
  const keep = useKeepCart()
  const isLast = () => queryClient.isMutating({ mutationKey: ORDER_KEY }) === 1
  return useMutation({
    scope: CART_SCOPE,
    mutationKey: ORDER_KEY,
    mutationFn: (titles: readonly CartTitle[]) =>
      api.orderRequestCart({ titles: titles.map(askOf) }),
    onMutate: (titles) => {
      const before = queryClient.getQueryData<RequestCart>(KEY_PREFIXES.requestCart)
      if (before !== undefined) keep({ ...before, titles: [...titles] })
      return { before }
    },
    onError: (_error, _titles, context) => {
      const before = context?.before ?? null
      if (before !== null && isLast()) keep(before)
    },
    onSuccess: (cart) => {
      if (isLast()) keep(cart)
    },
  })
}

// Requests everything above the budget's line; what it did is the mutation's `data`.
export const useCheckOutCart = () => {
  const queryClient = useQueryClient()
  const keep = useKeepCart()
  return useMutation({
    scope: CART_SCOPE,
    mutationFn: () => api.checkOutRequestCart(),
    onSuccess: (done) => keep(done.cart),
    // A request changes every list of requests, and where each title stands.
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.requests }),
  })
}

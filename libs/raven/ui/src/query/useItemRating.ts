import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ApiClient, ItemDetails } from '@raven/core'
import { queryKeys } from '@/query/queryClient'

type UseServerItemRatingProps = { api: ApiClient; item: Pick<ItemDetails, 'id'> }

// Giving a title the account's own mark from 0 to 100, or taking it back with null: its page shows the answer.
export const useServerItemRating = ({ api, item }: UseServerItemRatingProps) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rating: number | null) => api.setItemRating({ id: item.id, rating }),
    onSuccess: (details: ItemDetails) =>
      queryClient.setQueryData(queryKeys.item(details.id), details),
  })
}

type ItemRatingForProps = { api: ApiClient }

// The title rating hook over one server's `api`, for a host with one server.
export const itemRatingFor = ({ api }: ItemRatingForProps) => ({
  useItemRating: ({ item }: Pick<UseServerItemRatingProps, 'item'>) =>
    useServerItemRating({ api, item }),
})

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, useToasts } from '@raven/ui'
import { afterItemRefreshed } from '@raven/ui/headless'
import { REFRESH_BUTTON_COPY } from '@/components/RefreshButton/copy'
import { api } from '@/lib/api'
import { ravenQueries } from '@/lib/queries'

type RefreshButtonProps = { itemId: number }

/**
 * The admin's button for one movie or show: fetches it from TMDB again and
 * redraws every page that shows it. Mount it inside `AdminOnly`.
 */
export const RefreshButton = ({ itemId }: RefreshButtonProps) => {
  const queryClient = useQueryClient()
  const showNotice = useToasts((state) => state.show)
  const refresh = useMutation({
    mutationFn: () => api.refreshItem(itemId),
    onSuccess: (refreshed) => afterItemRefreshed({ queryClient, queries: ravenQueries, refreshed }),
    onError: (error) => showNotice(REFRESH_BUTTON_COPY.couldNotRefresh(error.message)),
  })
  return (
    <Button
      icon="rescan"
      disabled={refresh.isPending}
      title={REFRESH_BUTTON_COPY.title}
      onClick={() => refresh.mutate()}
    >
      {refresh.isPending ? REFRESH_BUTTON_COPY.refreshing : REFRESH_BUTTON_COPY.refresh}
    </Button>
  )
}

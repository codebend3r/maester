import { type TitleRequestAsk, type TitleRequests, withMadeRequest } from '@raven/core'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type RequestDownload = {
  // Asks for the title; a press while one is under way sends nothing.
  request: () => void
  isPending: boolean
  error: Error | null
}

// Asks the server to download a title for everyone, as a title's page and a filmography's row do.
export const useRequestDownload = (ask: TitleRequestAsk): RequestDownload => {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.requestDownload(ask),
    onSuccess: (made) =>
      queryClient.setQueryData<TitleRequests>(KEY_PREFIXES.requests, (list) =>
        withMadeRequest({ list, made }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.requests }),
  })
  const request = () => {
    if (mutation.isPending) return
    mutation.mutate()
  }
  return { request, isPending: mutation.isPending, error: mutation.error }
}

import { useQuery } from '@tanstack/react-query'

import { QUERY_KEYS } from '@/queries/queryKeys'
import { api } from '@/server/server'

export const useHome = () => useQuery({ queryKey: QUERY_KEYS.home, queryFn: () => api.getHome() })

export const useLibraries = () =>
  useQuery({ queryKey: QUERY_KEYS.libraries, queryFn: () => api.listLibraries() })

export const useItem = (id: number) =>
  useQuery({ queryKey: QUERY_KEYS.item(id), queryFn: () => api.getItem(id) })

export const usePlaybackSettings = () =>
  useQuery({ queryKey: QUERY_KEYS.playbackSettings, queryFn: () => api.getPlaybackSettings() })

import { isMediaList, isShowEntry } from '@/contract/items'
import { isStudio } from '@/contract/studios'
import { type Infer, listOf, object } from '@/schema'

// `GET /api/studios/:key`, and the same under a library: a studio's titles, the newest first.
export const isStudioTitles = object({
  studio: isStudio,
  shows: listOf(isShowEntry),
  movies: isMediaList,
})

export type StudioTitles = Infer<typeof isStudioTitles>

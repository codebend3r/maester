import { itemRatingFor } from '@raven/ui/headless'
import { api } from '@/lib/api'

export const { useItemRating } = itemRatingFor({ api })

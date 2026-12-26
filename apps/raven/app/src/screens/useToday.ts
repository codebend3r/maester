import { localDayOf } from '@raven/core'
import { useState } from 'react'

// The viewer's own day as `YYYY-MM-DD`, read once as the page opens, so a render never reads the clock.
export const useToday = (): string => useState(() => localDayOf(new Date()))[0]

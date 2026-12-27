import { createHash } from 'node:crypto'
import { webPagePolicy } from '@shared/http'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('base64')

// `webPagePolicy` of a page, its inline blocks hashed by Node.
export const pagePolicyOf = (html: string): string => webPagePolicy({ html, sha256 })

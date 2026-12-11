import { CONTENT_TYPES, HEADERS, HTTP_METHODS, isRecord, isSuccessStatus } from '@shared/http'
import type { Fetcher } from '@/client'
import { ANTHROPIC } from '@/constants'
import { isRecordArray, readString } from '@/guards'

type AskArgs = { system: string; prompt: string; maxTokens: number }

export type AskClaude = (args: AskArgs) => Promise<string>

type CreateAskArgs = { apiKey: string; model: string; fetcher?: Fetcher }

export const createAskClaude = ({ apiKey, model, fetcher = fetch }: CreateAskArgs): AskClaude => {
  return async ({ system, prompt, maxTokens }) => {
    const response = await fetcher(ANTHROPIC.url, {
      method: HTTP_METHODS.post,
      headers: {
        [HEADERS.contentType]: CONTENT_TYPES.json,
        [ANTHROPIC.keyHeader]: apiKey,
        [ANTHROPIC.versionHeader]: ANTHROPIC.version,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: ANTHROPIC.userRole, content: prompt }],
      }),
    })
    const body: unknown = await response.json()
    if (!isSuccessStatus(response.status) || !isRecord(body)) {
      throw new Error(`Claude answered ${response.status}`)
    }
    const content = isRecordArray(body.content) ? body.content : []
    return content
      .map((block) => readString({ record: block, key: 'text' }))
      .join('')
      .trim()
  }
}

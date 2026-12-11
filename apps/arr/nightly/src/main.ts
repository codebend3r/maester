import { createAskClaude } from '@/claude'
import { createClient } from '@/client'
import { ANTHROPIC, CLI_FLAGS, ENV_KEYS } from '@/constants'
import { messageOf } from '@/guards'
import { readHealth } from '@/health'
import { instanceLabel, readInstances } from '@/instances'
import { readItems } from '@/items'
import { createDecide, organizeRequests, type Decide } from '@/organize'
import { repairInvalidPaths } from '@/paths'
import { needsAttention, writeSummary } from '@/report'
import { inSequence } from '@/sequence'
import type { Instance, InstanceReport } from '@/types'
import { untrackDownloaded } from '@/untrack'

type RunArgs = { instance: Instance; isDryRun: boolean; decide: Decide }

const run = async ({ instance, isDryRun, decide }: RunArgs): Promise<InstanceReport> => {
  const client = createClient({ instance })
  const base: InstanceReport = {
    label: instanceLabel({ instance }),
    untracked: 0,
    healthErrors: [],
    invalidPaths: [],
    moved: [],
    held: [],
    skipped: [],
    failure: undefined,
  }
  try {
    const health = await readHealth({ client })
    const items = await readItems({ client })
    const invalidPaths = await repairInvalidPaths({
      client,
      items,
      missingRoots: health.missingRoots,
      isDryRun,
    })
    const organized = await organizeRequests({ client, items, isDryRun, decide })
    const untracked = await untrackDownloaded({ client, items, isDryRun })
    return {
      ...base,
      untracked: untracked.count,
      skipped: untracked.skipped,
      healthErrors: health.errors,
      invalidPaths,
      ...organized,
    }
  } catch (error) {
    return { ...base, failure: messageOf(error) }
  }
}

const main = async (): Promise<void> => {
  const isDryRun = process.argv.includes(CLI_FLAGS.dryRun)
  const apiKey = process.env[ENV_KEYS.anthropicApiKey]
  const askClaude = apiKey
    ? createAskClaude({
        apiKey,
        model: process.env[ENV_KEYS.model] ?? ANTHROPIC.defaultModel,
      })
    : undefined
  const instances = readInstances({ env: process.env })
  if (instances.length === 0) throw new Error('No SONARR_*, RADARR_* or LIDARR_* instance is set')
  const decide = createDecide({ askClaude })
  const reports = await inSequence({
    items: instances,
    run: (instance) => run({ instance, isDryRun, decide }),
  })
  const summary = await writeSummary({
    reports,
    isDryRun,
    askClaude,
    summaryFile: process.env[ENV_KEYS.stepSummary],
  })
  process.stdout.write(`${summary}\n`)
  process.exitCode = needsAttention(reports) ? 1 : 0
}

await main()

import { appendFile } from 'node:fs/promises'
import type { AskClaude } from '@/claude'
import { isUnresolved } from '@/paths'
import type { InstanceReport, InvalidPath } from '@/types'

const SUMMARY_SYSTEM =
  'You write the nightly report for a home media server (Sonarr, Radarr, Lidarr). Given each instance\'s results as JSON, write short markdown: one line per instance of what changed, then a "Needs a human" list of anything unresolved (invalid paths with no fix, held moves, skipped titles, failures, health errors). Say plainly when everything is fine. No preamble.'

const SUMMARY_TOKENS = 1_000

const describePath = (entry: InvalidPath): string =>
  isUnresolved(entry) ? entry.outcome : `${entry.outcome} ${entry.target}`

type SummaryArgs = { reports: readonly InstanceReport[]; isDryRun: boolean }

const plainSummary = ({ reports, isDryRun }: SummaryArgs): string => {
  const heading = isDryRun ? '## Arr nightly (dry run)' : '## Arr nightly'
  const lines = reports.flatMap((report) => [
    `### ${report.label}`,
    ...(report.failure ? [`- Failed: ${report.failure}`] : []),
    `- Unmonitored ${report.untracked} downloaded titles`,
    ...report.moved.map((entry) => `- Moved ${entry}`),
    ...report.held.map((entry) => `- Held ${entry}`),
    ...report.invalidPaths.map(
      (entry) => `- Path ${entry.title} (${entry.path}): ${describePath(entry)}`,
    ),
    ...report.skipped.map((entry) => `- Skipped ${entry}`),
    ...report.healthErrors.map((entry) => `- Health: ${entry}`),
  ])
  return [heading, ...lines].join('\n')
}

export const needsAttention = (reports: readonly InstanceReport[]): boolean =>
  reports.some(
    (report) =>
      !!report.failure || report.held.length > 0 || report.invalidPaths.some(isUnresolved),
  )

type WriteArgs = SummaryArgs & { askClaude: AskClaude | undefined; summaryFile: string | undefined }

// Claude writes the report when a key is set; a plain one stands in when it is not, or when the call fails.
export const writeSummary = async ({
  reports,
  isDryRun,
  askClaude,
  summaryFile,
}: WriteArgs): Promise<string> => {
  const fallback = plainSummary({ reports, isDryRun })
  const written = askClaude
    ? await askClaude({
        system: SUMMARY_SYSTEM,
        prompt: JSON.stringify({ isDryRun, reports }),
        maxTokens: SUMMARY_TOKENS,
      }).catch(() => '')
    : ''
  const summary = written || fallback
  if (summaryFile) await appendFile(summaryFile, `${summary}\n`)
  return summary
}

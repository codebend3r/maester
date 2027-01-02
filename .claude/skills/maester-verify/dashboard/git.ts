import type { Where } from '@/model'

// Reads from git which code the checks run on.

// The checks' own git commands may want the index's lock, so this one never takes it.
export const STATUS_COMMAND = [
  'git',
  '--no-optional-locks',
  'status',
  '--porcelain=v2',
  '--branch',
] as const

type Status = { status: string; worktree: string }
// Reads what `STATUS_COMMAND` prints: its `# branch.` headers, then a line a change.
export const whereOf = ({ status, worktree }: Status): Where => {
  const lines = status.split('\n').filter(Boolean)
  const header = (name: string) =>
    lines.find((line) => line.startsWith(`# ${name} `))?.slice(name.length + 3) ?? ''
  return {
    worktree,
    branch: header('branch.head'),
    commit: header('branch.oid').slice(0, 9),
    isChanged: lines.some((line) => !line.startsWith('#')),
  }
}

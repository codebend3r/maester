import { LIBRARY_DIALOG_COPY } from '@/components/LibraryDialog/copy'
import { COMMON_COPY } from '@/lib/copy'

// Whether a service has what it needs, which decides what a hint says first.
export const SERVICE_STATES = {
  on: 'on',
  off: 'off',
} as const

export type ServiceState = (typeof SERVICE_STATES)[keyof typeof SERVICE_STATES]

type EnvNoteProps = { name: string; children: string }

// A line asking for a variable in Raven's `.env`: Set NAME in Raven's .env, then what it does.
export const EnvNote = ({ name, children }: EnvNoteProps) => (
  <>
    {LIBRARY_DIALOG_COPY.set} <code>{name}</code> {LIBRARY_DIALOG_COPY.inRavensEnv}{' '}
    <code>{COMMON_COPY.envFile}</code> {children}
  </>
)

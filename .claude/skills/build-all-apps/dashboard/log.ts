import { homedir } from 'node:os'
import { join } from 'node:path'

// A fixed place rather than a session's scratchpad, so any session's dashboard reads any session's run.
export const LOG_DIR = join(homedir(), 'Library', 'Logs', 'build-all-apps')
export const LOG_FILE = join(LOG_DIR, 'run.log')
export const ARCHIVE_PREFIX = 'run-'
export const ARCHIVES_KEPT = 5
export const DASHBOARD_PORT = 4791

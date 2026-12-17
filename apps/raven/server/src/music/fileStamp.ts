import { stat } from 'node:fs/promises'

// The version an album's row keeps of a local cover's file: its modification time and size; empty when it cannot be read.
export const fileStampOf = async (path: string): Promise<string> => {
  const info = await stat(path).catch(() => null)
  return info === null ? '' : `${info.mtimeMs}:${info.size}`
}

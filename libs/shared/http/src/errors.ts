// The text of whatever was thrown: an error's message, or the thrown value as a string.
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

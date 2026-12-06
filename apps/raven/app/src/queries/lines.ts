// The parts that say something: neither missing nor empty.
export const present = (parts: readonly (string | null)[]): string[] =>
  parts.filter((part): part is string => part !== null && part !== '')

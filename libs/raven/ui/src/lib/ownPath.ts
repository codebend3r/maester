const DELETE_CHARACTER = 0x7f
const FIRST_PRINTABLE = 0x20

const hasControlCharacter = (value: string): boolean =>
  Array.from(value).some((character) => {
    const code = character.charCodeAt(0)
    return code < FIRST_PRINTABLE || code === DELETE_CHARACTER
  })

// A path on the page's own origin: as it was asked for, and its pathname alone.
type OwnPath = { path: string; pathname: string }

/**
 * A path a link asks to open, such as the page to return to after signing in, or null when it
 * could leave the page's own origin: anything but a single-slash path, a backslash or a control
 * character a browser might read as another host.
 */
export const ownPathOf = (value: string | null): OwnPath | null => {
  if (!value?.startsWith('/') || value.startsWith('//')) return null
  if (value.includes('\\') || hasControlCharacter(value)) return null
  const { origin } = window.location
  // A single-slash path on the page's own origin always parses, so this never throws.
  const url = new URL(value, origin)
  return url.origin === origin ? { path: value, pathname: url.pathname } : null
}

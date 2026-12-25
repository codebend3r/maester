import { plainStudioName } from '@raven/core'
import { WELL_KNOWN_STUDIOS, type WellKnownStudio } from '@/studios/wellKnownStudios'

// What a studio is told by: the well-known one it is, or just its name.
export type StudioIdentity = { key: string; name: string; wellKnown: WellKnownStudio | null }

const BY_NAME: ReadonlyMap<string, WellKnownStudio> = new Map(
  WELL_KNOWN_STUDIOS.flatMap((studio) =>
    [studio.name, ...studio.aliases].map((name): [string, WellKnownStudio] => [
      plainStudioName(name),
      studio,
    ]),
  ),
)

const BY_KEY: ReadonlyMap<string, WellKnownStudio> = new Map(
  WELL_KNOWN_STUDIOS.map((studio): [string, WellKnownStudio] => [studio.key, studio]),
)

// Every logo's path on TMDB, which the picture cache keeps whatever the library holds.
export const STUDIO_LOGO_PATHS: readonly string[] = WELL_KNOWN_STUDIOS.flatMap(
  ({ logo }) => logo?.path ?? [],
)

// What sets another studio's key apart from a well-known one's.
const NAMED = '~'

// The well-known studio `key` names, or null.
export const wellKnownStudio = (key: string): WellKnownStudio | null => BY_KEY.get(key) ?? null

// The studio `name` is, or null for a name with no letter or digit to tell it by.
const identityOf = (name: string): StudioIdentity | null => {
  const plain = plainStudioName(name)
  if (plain === '') return null
  const wellKnown = BY_NAME.get(plain) ?? null
  return wellKnown === null
    ? { key: `${NAMED}${plain}`, name, wellKnown }
    : { key: wellKnown.key, name: wellKnown.name, wellKnown }
}

/**
 * The studios a title belongs to, from every network or company TMDB names on it: each well-known
 * one, once, or its first alone when none is. A movie names half a dozen companies, most of them
 * there for the money, so the rest would fill the wall with studios nobody looks for.
 */
export const studiosOf = (names: readonly string[]): StudioIdentity[] => {
  const all = names.flatMap((name) => identityOf(name) ?? [])
  const wellKnown = all.filter((studio) => studio.wellKnown !== null)
  const kept = wellKnown.length > 0 ? wellKnown : all.slice(0, 1)
  return [...new Map(kept.map((studio) => [studio.key, studio])).values()]
}

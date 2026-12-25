import { type Infer, isNumber, isString, listOf, nullable, object } from '@/schema'

// A studio's logo: the version that names it, and its width over its height, so it is laid out before it loads.
export const isStudioLogo = object({ version: isString, aspect: isNumber })

export type StudioLogo = Infer<typeof isStudioLogo>

/**
 * A studio as its logo draws it: a network, a streaming service or a film studio. `key` names it in
 * addresses. One Raven has no logo for has null for it and for its tint, and is shown by its name.
 */
export const isStudioMark = object({
  key: isString,
  name: isString,
  // The dark ground its tile and its page wear, as `#rrggbb`.
  tint: nullable(isString),
  logo: nullable(isStudioLogo),
})

export type StudioMark = Infer<typeof isStudioMark>

// A studio on the wall of them, with how many shows and movies of it the caller may see.
export const isStudio = object({ ...isStudioMark.shape, shows: isNumber, movies: isNumber })

export type Studio = Infer<typeof isStudio>

// `GET /api/studios` and `GET /api/libraries/:id/studios`: the studios with a title, by name.
export const isStudioList = listOf(isStudio)

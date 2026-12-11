// What the tab and a shared link's preview call the site; `index.html` and the manifest carry the same words.
export const SITE_TITLE = 'Raven: your movies, shows and music'

// A page that has a name of its own in the title: where it answers, and what it is called.
export type TitledPage = { path: string; name: string }

type IsAtOrUnderProps = { pathname: string; path: string }

// Whether `pathname` is the page at `path` or one under it.
const isAtOrUnder = ({ pathname, path }: IsAtOrUnderProps): boolean =>
  pathname === path || pathname.startsWith(`${path}/`)

type PageNameAtProps = { pathname: string; pages: readonly TitledPage[] }

/**
 * The name of the section of `pages` that `pathname` is in, the deepest that
 * holds it; null on home and outside every section. It goes by its own prefix
 * rule on purpose: each nav place's `patterns` differ for depth.
 */
export const pageNameAt = ({ pathname, pages }: PageNameAtProps): string | null =>
  pages
    .filter(({ path }) => isAtOrUnder({ pathname, path }))
    .toSorted((a, b) => b.path.length - a.path.length)[0]?.name ?? null

// The title of a page: its section first, so a shortened preview still names it, then the site.
export const titleOf = (page: string | null): string =>
  page === null ? SITE_TITLE : `${page} · ${SITE_TITLE}`

// The tags of `index.html` that name the page: the tab's title, and the one a link's preview reads.
const TITLE_TAGS = [
  (title: string): string => `<title>${title}</title>`,
  (title: string): string => `<meta property="og:title" content="${title}" />`,
] as const

type TitledHtmlProps = { html: string; page: string }

/**
 * `index.html` named for one section, for the copy the build writes at the
 * section's own address: a link's preview reads the page as it is served and
 * runs no script, so only a file can name the section being shared.
 */
export const titledHtml = ({ html, page }: TitledHtmlProps): string =>
  TITLE_TAGS.reduce((named, tagOf) => {
    const tag = tagOf(SITE_TITLE)
    if (!named.includes(tag)) throw new Error(`index.html has no ${tag}`)
    return named.replace(tag, tagOf(titleOf(page)))
  }, html)

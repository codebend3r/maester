// The body of each inline script and style a page carries, which its policy must name by hash.
export type InlineBlocks = { scripts: readonly string[]; styles: readonly string[] }

const INLINE_SCRIPT = /<script>([\s\S]*?)<\/script>/gi

const INLINE_STYLE = /<style>([\s\S]*?)<\/style>/gi

type BodiesOfProps = { html: string; pattern: RegExp }

const bodiesOf = ({ html, pattern }: BodiesOfProps): string[] =>
  [...html.matchAll(pattern)].map(([, body = '']) => body)

export const inlineBlocksOf = (html: string): InlineBlocks => ({
  scripts: bodiesOf({ html, pattern: INLINE_SCRIPT }),
  styles: bodiesOf({ html, pattern: INLINE_STYLE }),
})

type WebPagePolicyProps = {
  html: string
  // The SHA-256 of a text in base64: this package has no crypto of its own on every runtime.
  sha256: (text: string) => string
}

/**
 * The Content Security Policy of a web app served as `html`. Its scripts, styles and fonts are
 * files of its own build, and what the page carries inline before first paint (a theme script, a
 * loader's styles) is named by hash, so nothing injected into the page runs. Pictures, media and
 * calls may go to any http or https origin: an account's servers and their media origins are its
 * own, known only once it has signed in. No other site may put the page in a frame.
 */
export const webPagePolicy = ({ html, sha256 }: WebPagePolicyProps): string => {
  const { scripts, styles } = inlineBlocksOf(html)
  const hashed = (blocks: readonly string[]): string[] =>
    blocks.map((block) => `'sha256-${sha256(block)}'`)
  return [
    ['default-src', "'self'"],
    ['script-src', "'self'", ...hashed(scripts)],
    ['style-src', "'self'", ...hashed(styles)],
    ['font-src', "'self'"],
    ['img-src', "'self'", 'data:', 'blob:', 'https:', 'http:'],
    ['media-src', "'self'", 'blob:', 'https:', 'http:'],
    ['connect-src', "'self'", 'https:', 'http:'],
    ['object-src', "'none'"],
    ['base-uri', "'none'"],
    ['form-action', "'self'"],
    ['frame-ancestors', "'none'"],
  ]
    .map((directive) => directive.join(' '))
    .join('; ')
}

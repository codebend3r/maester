/**
 * The stylesheets as text, which Vite hands over through `?raw`: the tokens generated from
 * `@raven/wren` and the web's own. It is a module of its own so the tests, which Bun runs and
 * which cannot load `?raw`, put a small stylesheet in its place and run everything that reads it.
 */
import tokens from '@/styles/_tokens.scss?raw'
import globals from '@/styles/globals.scss?raw'

export const stylesheets: readonly string[] = [tokens, globals]
